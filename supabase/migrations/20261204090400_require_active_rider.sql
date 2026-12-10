BEGIN;

-- Both the order policies and the rider status RPC use this predicate.
CREATE OR REPLACE FUNCTION public.is_rider()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS roles
    JOIN public.riders ON riders.user_id = roles.user_id
    WHERE roles.user_id = (SELECT auth.uid())
      AND roles.role = 'rider'
      AND riders.is_active
  );
$function$;

CREATE OR REPLACE FUNCTION public.rider_update_order_status(p_order_id text, p_new_status integer, p_payment_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_rider record;
  v_order record;
  v_new_payment_status text;
BEGIN
  -- 1. Authorization check: must have rider role
  IF NOT public.is_rider() THEN
    RAISE EXCEPTION 'Unauthorized: Rider role required' USING ERRCODE = '42501';
  END IF;

  -- 2. Lookup the authenticated rider profile
  SELECT * INTO v_rider
  FROM public.riders
  WHERE user_id = (SELECT auth.uid());

  IF v_rider IS NULL THEN
    RAISE EXCEPTION 'Rider profile not found for authenticated user' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_rider.is_active THEN
    RAISE EXCEPTION 'Rider account is deactivated' USING ERRCODE = '0A000';
  END IF;

  -- Scope the lock and response to the authenticated rider's assignments.
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND assigned_rider_id = v_rider.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assigned order unavailable' USING ERRCODE = '42501';
  END IF;

  -- 5. Validate status transition lifecycle
  -- Allowed:
  --   0 (Placed) or 1 (Packed/Ready) -> 2 (On Route)
  --   2 (On Route) -> 3 (Delivered)
  IF p_new_status = 2 THEN
    IF v_order.status NOT IN (0, 1) THEN
      RAISE EXCEPTION 'Invalid status transition: Order % is currently status %, cannot move to 2 (On Route)',
        p_order_id, v_order.status USING ERRCODE = '22023';
    END IF;
  ELSIF p_new_status = 3 THEN
    IF v_order.status != 2 THEN
      RAISE EXCEPTION 'Invalid status transition: Order % must be On Route (2) before marking Delivered (3). Current status: %',
        p_order_id, v_order.status USING ERRCODE = '22023';
    END IF;
  ELSE
    RAISE EXCEPTION 'Forbidden status %: Riders may only transition to 2 (On Route) or 3 (Delivered)',
      p_new_status USING ERRCODE = '22023';
  END IF;

  -- Only a delivery-time collection confirmation may settle a COD order.
  IF p_payment_status IS NOT NULL AND (
    p_payment_status <> 'paid' OR p_new_status <> 3 OR v_order.payment_method IS DISTINCT FROM 'cod'
  ) THEN
    RAISE EXCEPTION 'Payment update is not permitted for this delivery' USING ERRCODE = '22023';
  END IF;
  v_new_payment_status := COALESCE(p_payment_status, v_order.payment_status);

  -- 6. Apply state change (never touch prices, items, or assignment)
  UPDATE public.orders
  SET status = p_new_status,
      payment_status = v_new_payment_status,
      updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'assigned_rider_id', v_order.assigned_rider_id,
    'updated_at', v_order.updated_at
  );
END;
$function$;

COMMIT;
