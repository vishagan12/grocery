DROP FUNCTION IF EXISTS public.place_order_atomic(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb);
DROP FUNCTION IF EXISTS public.place_order_atomic(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,text,text,boolean);
DROP FUNCTION IF EXISTS public.place_order_atomic(text,text,text,text,double precision,double precision,numeric,text,text,text,jsonb,boolean,text,text);

CREATE OR REPLACE FUNCTION public.place_order_atomic(
  p_idempotency_key text,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_lat numeric,
  p_lng numeric,
  p_distance_km numeric,
  p_payment_method text,
  p_delivery_slot text,
  p_coupon_code text,
  p_items jsonb,
  p_recipient_name text DEFAULT NULL,
  p_recipient_phone text DEFAULT NULL,
  p_is_for_someone_else boolean DEFAULT false,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $order$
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
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) NOT BETWEEN 10 AND 100 THEN
    RAISE EXCEPTION 'Invalid order key' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  SELECT * INTO v_order FROM public.orders WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_order.user_id IS DISTINCT FROM p_user_id OR (p_user_id IS NULL AND v_order.phone IS DISTINCT FROM p_phone) THEN
      RAISE EXCEPTION 'Order key already used' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF p_distance_km IS NULL OR p_distance_km NOT BETWEEN 0 AND 3 THEN
      RAISE EXCEPTION 'Outside the 3 km delivery zone' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.feature_flags WHERE key = 'accepting_orders' AND NOT enabled) THEN
      RAISE EXCEPTION 'The store is not accepting orders' USING ERRCODE = '55000';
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

    FOR v_item IN
      SELECT product_id, variant_label, sum(quantity) AS quantity
      FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer)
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
      p_customer_name, p_phone, p_address, p_lat, p_lng, p_distance_km,
      v_subtotal, greatest(v_mrp - v_subtotal, 0) + v_coupon, v_fee,
      v_subtotal - v_coupon + v_fee, p_payment_method, 'pending', 0, p_delivery_slot,
      p_idempotency_key, gen_random_uuid(),
      coalesce(nullif(trim(p_recipient_name), ''), p_customer_name),
      coalesce(nullif(trim(p_recipient_phone), ''), p_phone), coalesce(p_is_for_someone_else, false)
    ) RETURNING * INTO v_order;

    INSERT INTO public.order_items (order_id, product_id, variant_label, price, quantity)
    SELECT v_order.id, product_id, variant_label, price, quantity
    FROM jsonb_to_recordset(v_lines) AS line(product_id text, variant_label text, price numeric, quantity integer);
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id, 'order_secret', v_order.order_secret, 'subtotal', v_order.subtotal,
    'discount', v_order.discount, 'delivery_fee', v_order.delivery_fee, 'total', v_order.total,
    'status', v_order.status
  );
END;
$order$;

REVOKE ALL ON FUNCTION public.place_order_atomic(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,text,text,boolean,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_atomic(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,text,text,boolean,uuid)
  TO service_role;

DROP POLICY IF EXISTS orders_customer_insert ON public.orders;
DROP POLICY IF EXISTS order_items_customer_insert ON public.order_items;
