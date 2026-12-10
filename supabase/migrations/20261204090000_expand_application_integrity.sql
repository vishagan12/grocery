BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Row policies only protect row operations. App roles need ordinary DML.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE
  public.addresses, public.audit_log, public.audit_logs, public.categories,
  public.dead_letter_queue, public.feature_flags, public.order_items, public.orders,
  public.product_variants, public.products, public.profiles, public.riders,
  public.user_roles, public.webhook_events
FROM PUBLIC, anon, authenticated;

-- Keep the historical profile relationships until the new FKs have been verified.
ALTER TABLE public.orders
  ADD CONSTRAINT orders_auth_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) NOT VALID;
ALTER TABLE public.addresses
  ADD CONSTRAINT addresses_auth_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_price_check
    CHECK (price > 0 AND price < 'Infinity'::numeric AND mrp >= price AND mrp < 'Infinity'::numeric) NOT VALID,
  ADD CONSTRAINT product_variants_stock_check CHECK (stock_qty >= 0) NOT VALID;
ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_quantity_check CHECK (quantity > 0) NOT VALID,
  ADD CONSTRAINT order_items_price_check CHECK (price >= 0 AND price < 'Infinity'::numeric) NOT VALID;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_money_check CHECK (
    subtotal >= 0 AND subtotal < 'Infinity'::numeric
    AND total >= 0 AND total < 'Infinity'::numeric
    AND (discount IS NULL OR (discount >= 0 AND discount < 'Infinity'::numeric))
    AND (delivery_fee IS NULL OR (delivery_fee >= 0 AND delivery_fee < 'Infinity'::numeric))
  ) NOT VALID;

-- Label remains part of the historical checkout contract. Refuse ambiguous
-- legacy variants instead of choosing which row or inventory count to keep.
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_product_id_label_key UNIQUE (product_id, label);

COMMIT;
