\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000000201', 'customer-a@example.invalid'),
  ('00000000-0000-0000-0000-000000000202', 'customer-b@example.invalid'),
  ('00000000-0000-0000-0000-000000000203', 'rider-a@example.invalid'),
  ('00000000-0000-0000-0000-000000000204', 'rider-b@example.invalid'),
  ('00000000-0000-0000-0000-000000000205', 'admin@example.invalid');
UPDATE public.user_roles SET role = 'rider' WHERE user_id IN (
  '00000000-0000-0000-0000-000000000203', '00000000-0000-0000-0000-000000000204');
UPDATE public.user_roles SET role = 'admin' WHERE user_id = '00000000-0000-0000-0000-000000000205';
INSERT INTO public.riders (id,user_id,username,full_name,phone,is_active) VALUES
  ('00000000-0000-0000-0000-000000000213','00000000-0000-0000-0000-000000000203','security_rider_a','Rider A','6000000003',true),
  ('00000000-0000-0000-0000-000000000214','00000000-0000-0000-0000-000000000204','security_rider_b','Rider B','6000000004',false);
INSERT INTO public.orders (id,user_id,assigned_rider_id,phone,address,subtotal,total,payment_method) VALUES
  ('security-order-a','00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000213','6000000001','Fixture A',50,50,'cod'),
  ('security-order-b','00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000214','6000000002','Fixture B',50,50,'upi');
INSERT INTO public.order_items (order_id,variant_label,price,quantity) VALUES
  ('security-order-a','Fixture A',50,1),('security-order-b','Fixture B',50,1);
INSERT INTO public.addresses (user_id,house_no,street,area,pincode) VALUES
  ('00000000-0000-0000-0000-000000000201','1','Fixture A','Test','625020'),
  ('00000000-0000-0000-0000-000000000202','2','Fixture B','Test','625020');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000201',true);
DO $$ BEGIN
  IF (SELECT array_agg(id) FROM public.orders WHERE id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-a'] OR
     (SELECT array_agg(order_id) FROM public.order_items WHERE order_id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-a'] OR
     (SELECT array_agg(house_no) FROM public.addresses WHERE area = 'Test') IS DISTINCT FROM ARRAY['1'] THEN
    RAISE EXCEPTION 'Customer isolation or own-record access failed';
  END IF;
  UPDATE public.orders SET status = 2 WHERE id IN ('security-order-a','security-order-b');
  IF FOUND THEN RAISE EXCEPTION 'Customer could update order status'; END IF;
  DELETE FROM public.addresses WHERE house_no = '2' AND area = 'Test';
  IF FOUND THEN RAISE EXCEPTION 'Customer could delete a different address'; END IF;
  BEGIN
    INSERT INTO storage.objects (bucket_id,name) VALUES ('product-images','denied-security-fixture.webp');
    RAISE EXCEPTION 'Customer could upload a product image';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000202',true);
DO $$ BEGIN
  IF (SELECT array_agg(id) FROM public.orders WHERE id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-b'] OR
     (SELECT array_agg(order_id) FROM public.order_items WHERE order_id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-b'] OR
     (SELECT array_agg(house_no) FROM public.addresses WHERE area = 'Test') IS DISTINCT FROM ARRAY['2'] THEN
    RAISE EXCEPTION 'Reverse customer isolation or own-record access failed';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000203',true);
DO $$ BEGIN
  IF (SELECT array_agg(id) FROM public.orders WHERE id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-a'] OR
     (SELECT array_agg(order_id) FROM public.order_items WHERE order_id LIKE 'security-order-%') IS DISTINCT FROM ARRAY['security-order-a'] THEN
    RAISE EXCEPTION 'Rider assignment isolation or own-route access failed';
  END IF;
  BEGIN
    PERFORM public.rider_update_order_status('security-order-b',2);
    RAISE EXCEPTION 'Rider could update another assignment';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.rider_update_order_status('security-order-a',2,'paid');
    RAISE EXCEPTION 'Rider could mark an in-transit order paid';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.rider_update_order_status('security-order-a',2);
  IF public.rider_update_order_status('security-order-a',3)->>'payment_status' = 'paid' THEN
    RAISE EXCEPTION 'Delivery without a collection confirmation settled an order';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000204',true);
DO $$ BEGIN
  IF public.is_rider() OR EXISTS (SELECT FROM public.orders WHERE id = 'security-order-b') OR
     EXISTS (SELECT FROM public.order_items WHERE order_id = 'security-order-b') THEN
    RAISE EXCEPTION 'Disabled rider retained assignment access';
  END IF;
  BEGIN
    PERFORM public.rider_update_order_status('security-order-b',2);
    RAISE EXCEPTION 'Disabled rider could update an order';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
UPDATE public.riders SET is_active = true WHERE username = 'security_rider_b';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  PERFORM public.rider_update_order_status('security-order-b',2);
  BEGIN
    PERFORM public.rider_update_order_status('security-order-b',3,'paid');
    RAISE EXCEPTION 'Rider could record provider settlement';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF public.rider_update_order_status('security-order-b',3)->>'payment_status' = 'paid' THEN
    RAISE EXCEPTION 'UPI delivery implicitly settled';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000205',true);
INSERT INTO storage.objects (bucket_id,name) VALUES ('product-images','allowed-security-fixture.webp');
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM storage.objects WHERE name = 'allowed-security-fixture.webp') THEN
    RAISE EXCEPTION 'Public product images became inaccessible';
  END IF;
END $$;

ROLLBACK;
