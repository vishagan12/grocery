BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '25s';
SET LOCAL search_path = pg_catalog;

-- Some earlier installations already point these names at auth.users.
-- Our validated replacements preserve the same relationship on those installs.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_user_id_fkey;
ALTER TABLE public.addresses DROP CONSTRAINT IF EXISTS addresses_user_id_fkey;

-- Remove verified duplicates only when both the retained definition and the
-- definition being removed match the staged catalog. Leave divergent indexes.
DO $deduplicate$
BEGIN
  IF pg_get_indexdef(to_regclass('public.idx_orders_status_created'))
       = 'CREATE INDEX idx_orders_status_created ON public.orders USING btree (status, created_at DESC)'
     AND pg_get_indexdef(to_regclass('public.idx_orders_status_created_desc'))
       = 'CREATE INDEX idx_orders_status_created_desc ON public.orders USING btree (status, created_at DESC)' THEN
    DROP INDEX public.idx_orders_status_created;
  END IF;
  IF pg_get_indexdef(to_regclass('public.idx_product_variants_product_id'))
       = 'CREATE INDEX idx_product_variants_product_id ON public.product_variants USING btree (product_id)'
     AND pg_get_indexdef(to_regclass('public.idx_variants_product_id'))
       = 'CREATE INDEX idx_variants_product_id ON public.product_variants USING btree (product_id)' THEN
    DROP INDEX public.idx_variants_product_id;
  END IF;
  IF pg_get_indexdef(to_regclass('public.idx_variants_product_label'))
       = 'CREATE INDEX idx_variants_product_label ON public.product_variants USING btree (product_id, label)' THEN
    DROP INDEX public.idx_variants_product_label;
  END IF;
END;
$deduplicate$;
COMMIT;
