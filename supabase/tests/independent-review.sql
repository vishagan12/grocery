BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-000000000901','review-admin@example.invalid'),
  ('00000000-0000-4000-8000-000000000902','review-rider-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000903','review-rider-b@example.invalid');
UPDATE public.user_roles SET role = 'admin' WHERE user_id = '00000000-0000-4000-8000-000000000901';
UPDATE public.user_roles SET role = 'rider' WHERE user_id IN (
  '00000000-0000-4000-8000-000000000902','00000000-0000-4000-8000-000000000903');
INSERT INTO public.riders (id,user_id,username,full_name,phone,vehicle_info) VALUES
  ('00000000-0000-4000-8000-000000000912','00000000-0000-4000-8000-000000000902','review_rider_a','Fixture Rider A','6000000001',NULL),
  ('00000000-0000-4000-8000-000000000913','00000000-0000-4000-8000-000000000903','review_rider_b','Fixture Rider B','6000000002',NULL);

INSERT INTO public.categories (id,name_en,name_ta,image) VALUES ('review-catalog','Fixture category','Fixture category','');
INSERT INTO public.products (id,name_en,name_ta,category_id,image,in_stock)
VALUES ('review-rice','Review fragrant rice','Review rice','review-catalog','',true);
INSERT INTO public.product_variants (id,product_id,label,price,mrp,stock_qty) VALUES
  ('00000000-0000-4000-8000-000000000921','review-rice','1 kg',75,80,12),
  ('00000000-0000-4000-8000-000000000922','review-rice','5 kg',300,350,12);
INSERT INTO public.feature_flags (key,enabled) VALUES ('accepting_orders',true)
  ON CONFLICT (key) DO UPDATE SET enabled = true;

INSERT INTO public.orders (id,address,phone,subtotal,total,payment_method,payment_status,status,assigned_rider_id,created_at) VALUES
  ('review-assignment','Fixture address','6000000000',75,75,'cod','pending',1,'00000000-0000-4000-8000-000000000912','2026-12-04 18:25:00Z'),
  ('review-admin-first','Fixture address','6000000000',75,75,'cod','pending',2,'00000000-0000-4000-8000-000000000912','2026-12-04 18:35:00Z'),
  ('review-rider-first','Fixture address','6000000000',75,75,'cod','pending',2,'00000000-0000-4000-8000-000000000912','2026-12-04 18:35:00Z');
INSERT INTO public.orders (id,address,phone,subtotal,total,payment_method,payment_status,status,created_at)
SELECT 'review-report-' || n,'Fixture address','6000000000',75,75,'cod','paid',3,'2026-12-04 19:00:00Z'
FROM generate_series(1,105) n;

INSERT INTO public.orders (id,address,phone,subtotal,total,payment_method,payment_status,status,idempotency_key,created_at)
VALUES ('review-legacy-upi','Fixture address','6000000000',75,75,'upi','paid',3,'review-existing-upi','2026-12-03 18:30:00Z');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  receipt jsonb;
  retry jsonb;
  cart jsonb := '[{"product_id":"review-rice","variant_id":"00000000-0000-4000-8000-000000000922","variant_label":"5 kg","quantity":2}]';
BEGIN
  BEGIN
    PERFORM public.place_order_atomic('review-disabled-upi','Fixture','6000000000','Fixture',9.9,78.1,1,'upi','express',null,cart);
    RAISE EXCEPTION 'Unavailable tender was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF public.place_order_atomic('review-existing-upi','Fixture','6000000000','Fixture',9.9,78.1,1,'upi','express',null,cart)->>'order_id'
    <> 'review-legacy-upi' THEN
    RAISE EXCEPTION 'Existing UPI checkout replay failed';
  END IF;
  SELECT public.place_order_atomic('review-stable-selection','Fixture','6000000000','Fixture',9.9,78.1,1,'cod','express',null,cart) INTO receipt;
  SELECT public.place_order_atomic('review-stable-selection','Fixture','6000000000','Fixture',9.9,78.1,1,'cod','express',null,cart) INTO retry;
  IF receipt IS DISTINCT FROM retry OR receipt->'items'->0->>'variantLabel' <> '5 kg'
    OR (receipt->'items'->0->>'unitPrice')::numeric <> 300 THEN
    RAISE EXCEPTION 'Stable pack or receipt replay mismatch: %', receipt->'items';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000901',true);
DO $$
DECLARE
  saved jsonb;
BEGIN
  BEGIN
    PERFORM public.admin_assign_rider('review-assignment','00000000-0000-4000-8000-000000000913');
    RAISE EXCEPTION 'Active assignment changed without confirmation';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  PERFORM public.admin_assign_rider_checked('review-assignment','00000000-0000-4000-8000-000000000913','00000000-0000-4000-8000-000000000912');
  PERFORM public.admin_transition_order('review-admin-first',3,2);
  IF (SELECT count(*) FROM jsonb_array_elements(public.admin_report_orders('2026-12-05 18:30:00Z','2026-12-04 18:30:00Z')) AS records(record) WHERE record->>'id' LIKE 'review-%') <> 107 THEN
    RAISE EXCEPTION 'Report omitted rows or ignored the calendar period';
  END IF;
  SELECT public.admin_save_product('review-rice','{"name_en":"Review fragrant rice renamed"}',
    '[{"id":"00000000-0000-4000-8000-000000000922","label":"5 kg","price":325,"mrp":350,"stock_qty":12}]',false,
    ARRAY['00000000-0000-4000-8000-000000000921']::uuid[]) INTO saved;
  IF saved->>'id' <> 'review-rice' OR jsonb_array_length(saved->'variants') <> 1
     OR (saved->'variants'->0->>'stock_qty')::integer <> 10 THEN
    RAISE EXCEPTION 'Metadata save overwrote live inventory or failed to remove a pack';
  END IF;
  IF public.admin_write_inventory('review-rice','00000000-0000-4000-8000-000000000922','{"stock_qty":4}') THEN
    RAISE EXCEPTION 'Availability disagrees with committed stock';
  END IF;
  PERFORM public.admin_record_action('CSV_INVENTORY_SYNC');
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000902',true);
SELECT public.rider_update_order_status('review-admin-first',3,'paid');
SELECT public.rider_update_order_status('review-admin-first',3,'paid');
SELECT public.rider_update_order_status('review-rider-first',3,'paid');

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000901',true);
SELECT public.admin_transition_order('review-rider-first',3,2);
SELECT public.admin_transition_order('review-rider-first',3,3,'paid');
RESET ROLE;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.audit_log WHERE row_id IN ('review-admin-first','review-rider-first')
    AND new_data->>'payment_status' = 'paid' AND old_data->>'payment_status' = 'pending'
    AND actor_id = '00000000-0000-4000-8000-000000000902') <> 2 THEN
    RAISE EXCEPTION 'Each order should record one collection and its actual actor';
  END IF;
  IF EXISTS (SELECT 1 FROM public.audit_log WHERE row_id IN ('review-admin-first','review-rider-first')
    AND (new_data ? 'address' OR new_data ? 'phone' OR old_data ? 'address' OR old_data ? 'phone')) THEN
    RAISE EXCEPTION 'Audit logs contain customer contact data';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_log WHERE action = 'CSV_INVENTORY_SYNC'
    AND actor_id = '00000000-0000-4000-8000-000000000901') THEN
    RAISE EXCEPTION 'Staff action event was not recorded';
  END IF;
END $$;

INSERT INTO public.audit_log (action,table_name,row_id,created_at) VALUES
 ('FIXTURE','orders','review-retention-old',now() - interval '91 days'),
 ('FIXTURE','orders','review-retention-current',now() - interval '89 days');
SELECT public.enforce_data_retention();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.audit_log WHERE row_id = 'review-retention-old') OR
    NOT EXISTS (SELECT 1 FROM public.audit_log WHERE row_id = 'review-retention-current') THEN
    RAISE EXCEPTION 'Operational audit retention window failed';
  END IF;
END $$;

UPDATE public.products SET in_stock = true WHERE id = 'review-rice';
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.search_products_fast('fragrant rce',30) WHERE id = 'review-rice') THEN
    RAISE EXCEPTION 'Fuzzy search in the current extension layout failed';
  END IF;
END $$;

ROLLBACK;
