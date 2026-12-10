BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE private.storefront_catalog_revision (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  writer xid8
);
INSERT INTO private.storefront_catalog_revision DEFAULT VALUES;
ALTER TABLE private.storefront_catalog_revision ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.storefront_catalog_revision FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.bump_storefront_catalog_revision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  current_writer xid8 := pg_current_xact_id();
BEGIN
  UPDATE private.storefront_catalog_revision
  SET revision = gen_random_uuid(), writer = current_writer
  WHERE singleton AND writer IS DISTINCT FROM current_writer;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.bump_storefront_catalog_revision() FROM PUBLIC, anon, authenticated, service_role;

-- Deferred triggers take the shared revision lock after checkout has finished
-- updating inventory. The writer check bumps the revision once per transaction.
CREATE CONSTRAINT TRIGGER storefront_revision_products
AFTER INSERT OR UPDATE OR DELETE ON public.products
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION private.bump_storefront_catalog_revision();
CREATE CONSTRAINT TRIGGER storefront_revision_variants
AFTER INSERT OR UPDATE OR DELETE ON public.product_variants
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION private.bump_storefront_catalog_revision();
CREATE CONSTRAINT TRIGGER storefront_revision_categories
AFTER INSERT OR UPDATE OR DELETE ON public.categories
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION private.bump_storefront_catalog_revision();
CREATE TRIGGER storefront_revision_truncate_products AFTER TRUNCATE ON public.products
FOR EACH STATEMENT EXECUTE FUNCTION private.bump_storefront_catalog_revision();
CREATE TRIGGER storefront_revision_truncate_variants AFTER TRUNCATE ON public.product_variants
FOR EACH STATEMENT EXECUTE FUNCTION private.bump_storefront_catalog_revision();
CREATE TRIGGER storefront_revision_truncate_categories AFTER TRUNCATE ON public.categories
FOR EACH STATEMENT EXECUTE FUNCTION private.bump_storefront_catalog_revision();

CREATE FUNCTION public.storefront_catalog_state()
RETURNS TABLE (revision uuid, accepting_orders boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT r.revision, COALESCE((SELECT enabled FROM public.feature_flags WHERE key = 'accepting_orders'), true)
  FROM private.storefront_catalog_revision AS r
  WHERE r.singleton;
$$;
REVOKE ALL ON FUNCTION public.storefront_catalog_state() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.storefront_catalog_state() TO anon, authenticated;

-- Project the public columns through invoker RLS using one MVCC snapshot.
CREATE FUNCTION public.storefront_catalog_snapshot()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY INVOKER
SET search_path TO ''
AS $$
  SELECT jsonb_build_object(
    'revision', state.revision,
    'acceptingOrders', state.accepting_orders,
    'categories', COALESCE((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM (
        SELECT id, name_en, name_ta, image FROM public.categories ORDER BY id LIMIT 1000
      ) AS c
    ), '[]'::jsonb),
    'products', COALESCE((
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM (
        SELECT id, name_en, name_ta, category_id, image, in_stock, badge, badge_ta,
          COALESCE((
            SELECT jsonb_agg(to_jsonb(v) ORDER BY v.id) FROM (
              SELECT id, label, price, mrp, stock_qty FROM public.product_variants WHERE product_id = product.id
            ) AS v
          ), '[]'::jsonb) AS product_variants
        FROM public.products AS product ORDER BY id LIMIT 1000
      ) AS p
    ), '[]'::jsonb)
  )
  FROM public.storefront_catalog_state() AS state;
$$;
REVOKE ALL ON FUNCTION public.storefront_catalog_snapshot() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.storefront_catalog_snapshot() TO anon, authenticated;

COMMIT;
