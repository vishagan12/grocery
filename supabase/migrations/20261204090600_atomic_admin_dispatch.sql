BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.orders ADD COLUMN cancel_reason text CHECK (char_length(cancel_reason) <= 300);

CREATE FUNCTION public.admin_transition_order(
  p_order_id text,
  p_new_status integer,
  p_expected_status integer DEFAULT NULL,
  p_payment_status text DEFAULT NULL,
  p_cancel_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
DECLARE
  current_order public.orders%ROWTYPE;
  current_status integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privilege required' USING ERRCODE = '42501';
  END IF;
  IF p_new_status IS NULL OR p_new_status NOT IN (1, 2, 3, 4) OR
    (p_payment_status IS NOT NULL AND p_payment_status NOT IN ('pending', 'paid', 'failed', 'cancelled')) THEN
    RAISE EXCEPTION 'Invalid order update' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO current_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order unavailable' USING ERRCODE = 'P0002';
  END IF;
  current_status := COALESCE(current_order.status, 0);

  IF current_status = p_new_status AND (
    p_payment_status IS NULL OR current_order.payment_status = p_payment_status
  ) THEN
    RETURN jsonb_build_object('status', current_status, 'paymentStatus', current_order.payment_status);
  END IF;
  IF (p_expected_status IS NOT NULL AND current_status <> p_expected_status) OR
    (p_new_status = 1 AND current_status <> 0) OR
    (p_new_status = 2 AND current_status <> 1) OR
    (p_new_status = 3 AND current_status <> 2) OR
    (p_new_status = 4 AND (current_status NOT IN (0, 1) OR current_order.payment_status = 'paid')) THEN
    RAISE EXCEPTION 'Order state changed or requires reconciliation' USING ERRCODE = '40001';
  END IF;

  UPDATE public.orders SET
    status = p_new_status,
    payment_status = CASE WHEN p_new_status = 4 THEN 'cancelled' ELSE COALESCE(p_payment_status, payment_status) END,
    cancel_reason = CASE WHEN p_new_status = 4 THEN p_cancel_reason ELSE cancel_reason END,
    updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO current_order;

  RETURN jsonb_build_object('status', current_order.status, 'paymentStatus', current_order.payment_status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_transition_order(text, integer, integer, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_transition_order(text, integer, integer, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_rider(p_order_id text, p_rider_id uuid, p_force_reassign boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_rider record;
  v_current_rider record;
  v_order record;
BEGIN
  -- 1. Authorization check: must have admin role
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin role required' USING ERRCODE = '42501';
  END IF;

  -- 2. Validate target rider
  SELECT * INTO v_rider
  FROM public.riders
  WHERE id = p_rider_id;

  IF v_rider IS NULL THEN
    RAISE EXCEPTION 'Target rider % not found', p_rider_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_rider.is_active THEN
    RAISE EXCEPTION 'Cannot assign rider %: Rider is currently inactive', v_rider.full_name
      USING ERRCODE = '22023';
  END IF;

  -- 3. Lock order row for update
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(v_order.status, 0) NOT IN (0, 1, 2) THEN
    RAISE EXCEPTION 'Order is no longer assignable' USING ERRCODE = '40001';
  END IF;

  -- 4. Check existing assignment if different
  IF v_order.assigned_rider_id IS NOT NULL AND v_order.assigned_rider_id != p_rider_id THEN
    SELECT * INTO v_current_rider
    FROM public.riders
    WHERE id = v_order.assigned_rider_id;

    IF v_current_rider IS NOT NULL AND v_current_rider.is_active AND NOT p_force_reassign THEN
      RAISE EXCEPTION 'Order % is already assigned to active rider % (%). Pass p_force_reassign = true to reassign.',
        p_order_id, v_current_rider.full_name, v_current_rider.id
        USING ERRCODE = '22023';
    END IF;
  END IF;

  -- 5. Apply assignment and advance status to 1 (Packed/Ready) if currently 0 (Placed)
  UPDATE public.orders
  SET assigned_rider_id = p_rider_id,
      status = CASE WHEN status = 0 THEN 1 ELSE status END,
      updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'assigned_rider_id', v_order.assigned_rider_id,
    'rider_name', v_rider.full_name,
    'status', v_order.status,
    'updated_at', v_order.updated_at
  );
END;
$function$;

COMMIT;
