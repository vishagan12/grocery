BEGIN;

DO $$
DECLARE
  extension_schema text;
  definition text;
BEGIN
  SELECT n.nspname INTO STRICT extension_schema FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'pg_trgm';
  SELECT pg_get_functiondef(p.oid) INTO STRICT definition FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'search_products_fast';
  EXECUTE replace(definition, 'public.similarity(', format('%I.similarity(', extension_schema));
END;
$$;

CREATE OR REPLACE FUNCTION public.place_order_atomic(p_idempotency_key text, p_customer_name text, p_phone text, p_address text, p_lat numeric, p_lng numeric, p_distance_km numeric, p_payment_method text, p_delivery_slot text, p_coupon_code text, p_items jsonb, p_recipient_name text DEFAULT NULL::text, p_recipient_phone text DEFAULT NULL::text, p_is_for_someone_else boolean DEFAULT false, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_item record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_mrp numeric := 0;
  v_coupon numeric := 0;
  v_fee numeric;
  v_product_id text;
  v_fingerprint bytea;
  v_previous_fingerprint bytea;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) NOT BETWEEN 10 AND 100 THEN
    RAISE EXCEPTION 'Invalid order key' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid cart' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid cart size' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer)
    WHERE product_id IS NULL OR variant_label IS NULL OR quantity IS NULL OR quantity NOT BETWEEN 1 AND 20
  ) THEN
    RAISE EXCEPTION 'Invalid cart items' USING ERRCODE = '22023';
  END IF;

  SELECT pg_catalog.sha256(pg_catalog.convert_to(jsonb_build_array(
    'v1', p_user_id, nullif(p_customer_name, ''), p_phone, p_address,
    trim_scale(p_lat), trim_scale(p_lng), trim_scale(p_distance_km),
    p_payment_method, p_delivery_slot, nullif(upper(btrim(p_coupon_code)), ''),
    nullif(btrim(p_recipient_name), ''), nullif(btrim(p_recipient_phone), ''),
    coalesce(p_is_for_someone_else, false),
    (SELECT jsonb_agg(jsonb_build_array(product_id, variant_label, quantity)
                      ORDER BY product_id COLLATE "C", variant_label COLLATE "C")
     FROM (
       SELECT product_id, variant_label, sum(quantity) AS quantity
       FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer)
       GROUP BY product_id, variant_label
     ) grouped)
  )::text, 'UTF8')) INTO v_fingerprint;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  SELECT * INTO v_order FROM public.orders WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_order.user_id IS DISTINCT FROM p_user_id OR (p_user_id IS NULL AND v_order.phone IS DISTINCT FROM p_phone) THEN
      RAISE EXCEPTION 'Order key already used' USING ERRCODE = '23505';
    END IF;
    SELECT fingerprint INTO v_previous_fingerprint
      FROM private.order_request_fingerprints WHERE order_id = v_order.id;
    IF v_previous_fingerprint IS NOT NULL AND v_previous_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Order key already used for another request' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF p_distance_km IS NULL OR p_distance_km NOT BETWEEN 0 AND 3 THEN
      RAISE EXCEPTION 'Outside the 3 km delivery zone' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.feature_flags WHERE key = 'accepting_orders' AND NOT enabled) THEN
      RAISE EXCEPTION 'The store is not accepting orders' USING ERRCODE = '55000';
    END IF;

    IF p_payment_method IS DISTINCT FROM 'cod' THEN
      RAISE EXCEPTION 'Only cash on delivery is available' USING ERRCODE = '22023';
    END IF;

    FOR v_item IN
      SELECT product_id, variant_label, sum(quantity) AS quantity,
             min(variant_id) AS variant_id, count(DISTINCT variant_id) AS variant_count
      FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer, variant_id text)
      GROUP BY product_id, variant_label
      ORDER BY product_id, variant_label
    LOOP
      IF v_item.quantity NOT BETWEEN 1 AND 20 THEN
        RAISE EXCEPTION 'Invalid quantity for a cart item' USING ERRCODE = '22023';
      END IF;

      IF v_product_id IS DISTINCT FROM v_item.product_id THEN
        PERFORM 1 FROM public.products WHERE id = v_item.product_id AND in_stock FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'A product is unavailable' USING ERRCODE = '55000';
        END IF;
        v_product_id := v_item.product_id;
      END IF;
      SELECT * INTO STRICT v_variant FROM public.product_variants
      WHERE product_id = v_item.product_id AND label = v_item.variant_label
        AND (v_item.variant_id IS NULL OR id::text = v_item.variant_id) AND v_item.variant_count <= 1
      FOR UPDATE;
      IF v_variant.stock_qty IS NULL OR v_variant.stock_qty < greatest(5, v_item.quantity) THEN
        RAISE EXCEPTION 'Available stock changed for a cart item' USING ERRCODE = '55000';
      END IF;

      UPDATE public.product_variants SET stock_qty = stock_qty - v_item.quantity
      WHERE id = v_variant.id;
      v_subtotal := v_subtotal + v_variant.price * v_item.quantity;
      v_mrp := v_mrp + coalesce(v_variant.mrp, v_variant.price) * v_item.quantity;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
        'product_id', v_variant.product_id, 'variant_label', v_variant.label,
        'price', v_variant.price, 'quantity', v_item.quantity
      ));
    END LOOP;

    UPDATE public.products p SET in_stock = false
    WHERE p.id IN (SELECT product_id FROM jsonb_to_recordset(v_lines) AS line(product_id text))
      AND NOT EXISTS (
        SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id AND v.stock_qty >= 5
      );

    IF upper(trim(p_coupon_code)) = 'MADURAI50' AND v_subtotal >= 499 THEN
      v_coupon := 50;
    ELSIF upper(trim(p_coupon_code)) = 'FIRST10' AND v_subtotal >= 299 THEN
      v_coupon := least(round(v_subtotal * 0.10), 100);
    END IF;
    v_fee := CASE WHEN v_subtotal - v_coupon >= 299 THEN 0 ELSE 25 END;

    INSERT INTO public.orders (
      id, user_id, customer_name, phone, address, lat, lng, distance_km,
      subtotal, discount, delivery_fee, total, payment_method, payment_status,
      status, delivery_slot, idempotency_key, order_secret, recipient_name,
      recipient_phone, is_for_someone_else
    ) VALUES (
      '#SAS-' || left(replace(gen_random_uuid()::text, '-', ''), 16), p_user_id,
      nullif(p_customer_name, ''), p_phone, p_address, p_lat, p_lng, p_distance_km,
      v_subtotal, greatest(v_mrp - v_subtotal, 0) + v_coupon, v_fee,
      v_subtotal - v_coupon + v_fee, p_payment_method, 'pending', 0, p_delivery_slot,
      p_idempotency_key, gen_random_uuid(),
      coalesce(nullif(trim(p_recipient_name), ''), nullif(p_customer_name, '')),
      coalesce(nullif(trim(p_recipient_phone), ''), p_phone), coalesce(p_is_for_someone_else, false)
    ) RETURNING * INTO v_order;

    INSERT INTO public.order_items (order_id, product_id, variant_label, price, quantity)
    SELECT v_order.id, product_id, variant_label, price, quantity
    FROM jsonb_to_recordset(v_lines) AS line(product_id text, variant_label text, price numeric, quantity integer);
    INSERT INTO private.order_request_fingerprints (order_id, fingerprint)
    VALUES (v_order.id, v_fingerprint);

  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id, 'order_secret', v_order.order_secret,
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'productId', product_id, 'variantLabel', variant_label, 'unitPrice', price, 'quantity', quantity
    ) ORDER BY id), '[]'::jsonb) FROM public.order_items WHERE order_id = v_order.id), 'subtotal', v_order.subtotal,
    'discount', v_order.discount, 'delivery_fee', v_order.delivery_fee, 'total', v_order.total,
    'status', v_order.status
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_transition_order(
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
    (p_new_status = 3 AND current_status <> 2 AND NOT (
      current_status = 3 AND current_order.payment_method IS NOT DISTINCT FROM 'cod'
      AND current_order.payment_status IS NOT DISTINCT FROM 'pending'
      AND p_payment_status IS NOT DISTINCT FROM 'paid'
    )) OR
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

  IF NOT FOUND THEN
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
    IF v_order.status IS DISTINCT FROM 2 AND NOT (
      v_order.status = 3 AND p_payment_status IS NOT DISTINCT FROM 'paid'
      AND v_order.payment_method IS NOT DISTINCT FROM 'cod'
      AND v_order.payment_status IN ('pending', 'paid')
    ) THEN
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
  IF p_new_status = 3 AND v_order.status = 3 AND v_order.payment_status = 'paid' THEN
    RETURN jsonb_build_object('success', true, 'order_id', v_order.id, 'status', v_order.status,
      'payment_status', v_order.payment_status, 'assigned_rider_id', v_order.assigned_rider_id,
      'updated_at', v_order.updated_at);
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

CREATE OR REPLACE FUNCTION public.admin_assign_rider_checked(p_order_id text, p_rider_id uuid, p_expected_rider_id uuid DEFAULT NULL)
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

  IF NOT FOUND THEN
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

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(v_order.status, 0) NOT IN (0, 1, 2) THEN
    RAISE EXCEPTION 'Order is no longer assignable' USING ERRCODE = '40001';
  END IF;

  IF p_expected_rider_id IS NOT NULL AND v_order.assigned_rider_id IS DISTINCT FROM p_expected_rider_id
    AND v_order.assigned_rider_id IS DISTINCT FROM p_rider_id THEN
    RAISE EXCEPTION 'Assignment changed; refresh the order' USING ERRCODE = '40001';
  END IF;

  -- An active assignment may only be replaced after confirming its identity.
  IF v_order.assigned_rider_id IS NOT NULL AND v_order.assigned_rider_id != p_rider_id THEN
    SELECT * INTO v_current_rider
    FROM public.riders
    WHERE id = v_order.assigned_rider_id;

    IF FOUND AND v_current_rider.is_active AND p_expected_rider_id IS DISTINCT FROM v_order.assigned_rider_id THEN
      RAISE EXCEPTION 'Active assignment changed or needs confirmation' USING ERRCODE = '40001';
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

REVOKE ALL ON FUNCTION public.admin_assign_rider_checked(text, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_assign_rider_checked(text, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_rider(p_order_id text, p_rider_id uuid, p_force_reassign boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $$
  SELECT public.admin_assign_rider_checked(p_order_id, p_rider_id);
$$;

CREATE OR REPLACE FUNCTION public.audit_log_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid;
  v_row_id text;
  v_old_data jsonb;
  v_new_data jsonb;
BEGIN
  -- Determine current actor if authenticated
  BEGIN
    v_actor_id := (SELECT auth.uid());
  EXCEPTION WHEN OTHERS THEN
    v_actor_id := NULL;
  END;

  IF TG_OP = 'DELETE' THEN
    v_row_id := COALESCE(
      to_jsonb(OLD)->>'id', 
      to_jsonb(OLD)->>'user_id', 
      to_jsonb(OLD)->>'key', 
      'unknown'
    );
    v_old_data := to_jsonb(OLD) - 'order_secret' - 'secret' - 'password';
    v_new_data := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    v_row_id := COALESCE(
      to_jsonb(NEW)->>'id', 
      to_jsonb(NEW)->>'user_id', 
      to_jsonb(NEW)->>'key', 
      'unknown'
    );
    v_old_data := NULL;
    v_new_data := to_jsonb(NEW) - 'order_secret' - 'secret' - 'password';
  ELSIF TG_OP = 'UPDATE' THEN
    v_row_id := COALESCE(
      to_jsonb(NEW)->>'id', 
      to_jsonb(NEW)->>'user_id', 
      to_jsonb(NEW)->>'key', 
      'unknown'
    );
    v_old_data := to_jsonb(OLD) - 'order_secret' - 'secret' - 'password';
    v_new_data := to_jsonb(NEW) - 'order_secret' - 'secret' - 'password';
  END IF;

  -- Keep operational state and the real actor without recording contact data.
  IF TG_TABLE_NAME IN ('orders', 'riders') THEN
    SELECT jsonb_object_agg(key, value) INTO v_old_data
    FROM jsonb_each(v_old_data) WHERE key IN (
      'status', 'payment_method', 'payment_status', 'assigned_rider_id', 'is_active'
    );
    SELECT jsonb_object_agg(key, value) INTO v_new_data
    FROM jsonb_each(v_new_data) WHERE key IN (
      'status', 'payment_method', 'payment_status', 'assigned_rider_id', 'is_active'
    );
  END IF;

  INSERT INTO public.audit_log (
    actor_id,
    action,
    table_name,
    row_id,
    old_data,
    new_data,
    created_at
  ) VALUES (
    v_actor_id,
    TG_OP,
    TG_TABLE_NAME,
    v_row_id,
    v_old_data,
    v_new_data,
    now()
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$function$;

COMMIT;


