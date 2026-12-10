-- Read-only preflight. Nonzero invalid/duplicate counts require investigation before rollout.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';

SELECT
  (SELECT count(*) FROM (
    SELECT product_id, label FROM public.product_variants
    WHERE product_id IS NOT NULL GROUP BY product_id, label HAVING count(*) > 1
  ) duplicate_labels) AS duplicate_variant_labels,
  (SELECT count(*) FROM public.product_variants
    WHERE stock_qty < 0 OR price <= 0 OR price >= 'Infinity'::numeric
       OR mrp < price OR mrp >= 'Infinity'::numeric) AS invalid_variants,
  (SELECT count(*) FROM public.order_items
    WHERE quantity <= 0 OR price < 0 OR price >= 'Infinity'::numeric) AS invalid_order_items,
  (SELECT count(*) FROM public.orders
    WHERE least(subtotal, total, discount, delivery_fee) < 0
       OR greatest(subtotal, total, discount, delivery_fee) >= 'Infinity'::numeric) AS invalid_order_amounts,
  (SELECT count(*) FROM public.orders o WHERE o.user_id IS NOT NULL
    AND NOT EXISTS (SELECT FROM auth.users u WHERE u.id = o.user_id)) AS invalid_order_owners,
  (SELECT count(*) FROM public.addresses a WHERE a.user_id IS NOT NULL
    AND NOT EXISTS (SELECT FROM auth.users u WHERE u.id = a.user_id)) AS invalid_address_owners,
  pg_size_pretty(pg_total_relation_size('public.product_variants')) AS variants_size;

ROLLBACK;
