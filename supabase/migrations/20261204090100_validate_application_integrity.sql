-- Validate before contracting. These scans can run alongside ordinary DML.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.orders VALIDATE CONSTRAINT orders_auth_user_id_fkey;
ALTER TABLE public.addresses VALIDATE CONSTRAINT addresses_auth_user_id_fkey;
ALTER TABLE public.product_variants VALIDATE CONSTRAINT product_variants_price_check;
ALTER TABLE public.product_variants VALIDATE CONSTRAINT product_variants_stock_check;
ALTER TABLE public.order_items VALIDATE CONSTRAINT order_items_quantity_check;
ALTER TABLE public.order_items VALIDATE CONSTRAINT order_items_price_check;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_money_check;
COMMIT;
