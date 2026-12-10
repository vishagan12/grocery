\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email)
VALUES ('00000000-0000-0000-0000-000000000101', 'customer-one@example.invalid'),
       ('00000000-0000-0000-0000-000000000102', 'customer-two@example.invalid'),
       ('00000000-0000-0000-0000-000000000103', 'fixture_rider@riders.grocery.invalid');
INSERT INTO public.categories (id, name_en, name_ta, image)
VALUES ('regression-category', 'Test groceries', 'Test groceries', '');
INSERT INTO public.products (id, category_id, name_en, name_ta, image, in_stock)
VALUES ('regression-product', 'regression-category', 'Test rice', 'Rice', '', true);
INSERT INTO public.product_variants (product_id, label, price, mrp, stock_qty)
VALUES ('regression-product', '1 kg', 75, 80, 15);
INSERT INTO public.orders (id, phone, address, subtotal, total, payment_method, idempotency_key)
VALUES ('legacy-profile-free-receipt', '+91-6000000001', 'Old test address', 75, 100, 'cod', 'regression-legacy-001');

DO $checks$
BEGIN
  IF has_table_privilege('authenticated', 'public.orders', 'TRUNCATE') OR
     has_table_privilege('authenticated', 'public.user_roles', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Application-role privileges exceed row DML';
  END IF;
  IF has_function_privilege('anon', 'public.provision_rider_profile(uuid,text,text,text,text)', 'EXECUTE') OR
     has_function_privilege('authenticated', 'public.record_payment_webhook(text,text,text,jsonb)', 'EXECUTE') OR
     NOT has_function_privilege('service_role', 'public.place_order_atomic(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,text,text,boolean,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected RPC privileges';
  END IF;
  IF EXISTS (SELECT FROM pg_constraint WHERE conname IN ('orders_auth_user_id_fkey', 'addresses_auth_user_id_fkey') AND NOT convalidated) THEN
    RAISE EXCEPTION 'Customer identity FKs were not validated';
  END IF;
  BEGIN
    INSERT INTO public.product_variants (product_id,label,price,mrp,stock_qty)
    VALUES ('regression-product','1 kg',75,80,1);
    RAISE EXCEPTION 'Duplicate product variant label was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.product_variants SET stock_qty = -1 WHERE product_id = 'regression-product';
    RAISE EXCEPTION 'Negative stock was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.orders SET total = -1 WHERE id = 'legacy-profile-free-receipt';
    RAISE EXCEPTION 'Negative order amount was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$checks$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
INSERT INTO public.addresses (user_id, house_no, street, area, pincode)
VALUES ('00000000-0000-0000-0000-000000000101', '1', 'Test Street', 'Test Area', '625020');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000102',true);
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.addresses WHERE user_id = '00000000-0000-0000-0000-000000000101') THEN
    RAISE EXCEPTION 'Address ownership policy failed';
  END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);

SET LOCAL ROLE service_role;
DO $service$
DECLARE
  v_order jsonb;
  v_replay jsonb;
  v_rider uuid;
  v_cart jsonb := '[{"product_id":"regression-product","variant_label":"1 kg","quantity":2}]';
BEGIN
  v_order := public.place_order_atomic('regression-request-001','Customer','+91-6000000001',
    '1 Test Street',9.9,78.1,1.0,'cod','express',NULL,v_cart,
    p_user_id => '00000000-0000-0000-0000-000000000101');
  v_replay := public.place_order_atomic('regression-request-001','Customer','+91-6000000001',
    '1 Test Street',9.90,78.10,1,'cod','express',NULL,
    '[{"product_id":"regression-product","variant_label":"1 kg","quantity":1},{"product_id":"regression-product","variant_label":"1 kg","quantity":1}]',
    p_user_id => '00000000-0000-0000-0000-000000000101');
  IF v_order <> v_replay THEN RAISE EXCEPTION 'An equivalent replay changed the receipt'; END IF;

  v_replay := public.place_order_atomic('regression-legacy-001','Customer','+91-6000000001',
    'Old test address',9.9,78.1,1,'cod','express',NULL,v_cart);
  IF v_replay->>'order_id' <> 'legacy-profile-free-receipt' THEN
    RAISE EXCEPTION 'A legacy receipt could not be replayed';
  END IF;

  BEGIN
    PERFORM public.place_order_atomic('regression-request-001','Customer','+91-6000000001',
      'Different address',9.9,78.1,1,'cod','express',NULL,v_cart,
      p_user_id => '00000000-0000-0000-0000-000000000101');
    RAISE EXCEPTION 'A changed request reused a receipt';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  v_rider := public.provision_rider_profile('00000000-0000-0000-0000-000000000103',
    'fixture_rider','Test Rider','+91-6000000003','Test Vehicle');
  IF v_rider <> public.provision_rider_profile('00000000-0000-0000-0000-000000000103',
    'fixture_rider','Test Rider','+91-6000000003','Test Vehicle') THEN
    RAISE EXCEPTION 'Rider provisioning retry returned another rider';
  END IF;
  IF NOT public.record_payment_webhook('regression-event','razorpay','payment.captured','{}') OR
     public.record_payment_webhook('regression-event','razorpay','payment.captured','{}') THEN
    RAISE EXCEPTION 'Webhook receipt deduplication failed';
  END IF;
END;
$service$;
RESET ROLE;

DO $integrity$
BEGIN
  IF (SELECT stock_qty FROM public.product_variants WHERE product_id = 'regression-product') <> 13 THEN
    RAISE EXCEPTION 'Stock was not decremented exactly once';
  END IF;
  IF (SELECT role::text FROM public.user_roles WHERE user_id = '00000000-0000-0000-0000-000000000103') <> 'rider' THEN
    RAISE EXCEPTION 'Provisioned rider role is missing';
  END IF;
  IF (SELECT count(*) FROM public.webhook_events WHERE event_id = 'regression-event') <> 1 THEN
    RAISE EXCEPTION 'Webhook receipt was lost or duplicated';
  END IF;
END;
$integrity$;

SELECT 'database foundation checks passed' AS result;
ROLLBACK;
