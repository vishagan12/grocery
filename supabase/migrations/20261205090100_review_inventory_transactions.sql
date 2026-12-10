BEGIN;

-- Checkout and inventory writers both lock the parent before touching variants.
CREATE FUNCTION public.admin_write_inventory(p_product_id text, p_variant_id uuid, p_changes jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  available boolean;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privilege required' USING ERRCODE = '42501';
  END IF;

  SELECT in_stock INTO STRICT available FROM public.products WHERE id = p_product_id FOR UPDATE;
  UPDATE public.product_variants
    SET price = coalesce((p_changes->>'price')::numeric, price),
        mrp = coalesce((p_changes->>'mrp')::numeric, mrp),
        stock_qty = coalesce((p_changes->>'stock_qty')::integer, stock_qty)
    WHERE product_id = p_product_id AND id = p_variant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant unavailable' USING ERRCODE = 'P0002';
  END IF;

  IF p_changes->>'stock_qty' IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = p_product_id AND stock_qty >= 5)
      INTO available;
    UPDATE public.products SET in_stock = available WHERE id = p_product_id;
  END IF;
  RETURN coalesce(available, false);
END;
$$;

CREATE FUNCTION public.admin_save_product(
  p_id text, p_changes jsonb, p_variants jsonb, p_create boolean,
  p_remove uuid[] DEFAULT '{}'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  saved public.products%ROWTYPE;
  variant record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privilege required' USING ERRCODE = '42501';
  END IF;

  IF p_create THEN
    INSERT INTO public.products (id, name_en, name_ta, category_id, image, search_aliases, in_stock)
    VALUES (p_id, p_changes->>'name_en', p_changes->>'name_ta', p_changes->>'category_id',
      p_changes->>'image', p_changes->>'search_aliases', coalesce((p_changes->>'in_stock')::boolean, true))
    RETURNING * INTO saved;
  ELSE
    UPDATE public.products
    SET name_en = coalesce(p_changes->>'name_en', name_en),
        name_ta = coalesce(p_changes->>'name_ta', name_ta),
        category_id = coalesce(p_changes->>'category_id', category_id),
        image = coalesce(p_changes->>'image', image),
        search_aliases = coalesce(p_changes->>'search_aliases', search_aliases)
    WHERE id = p_id RETURNING * INTO STRICT saved;
    DELETE FROM public.product_variants WHERE product_id = p_id AND id = ANY(p_remove);
  END IF;

  FOR variant IN SELECT * FROM jsonb_to_recordset(coalesce(p_variants, '[]'::jsonb))
    AS v(id uuid, label text, price numeric, mrp numeric, stock_qty integer)
  LOOP
    IF NOT p_create THEN
      UPDATE public.product_variants
      SET label = variant.label, price = variant.price, mrp = variant.mrp
      WHERE product_id = p_id AND id = variant.id;
      IF FOUND THEN CONTINUE; END IF;
    END IF;
    INSERT INTO public.product_variants (id, product_id, label, price, mrp, stock_qty)
    VALUES (variant.id, p_id, variant.label, variant.price, variant.mrp,
      CASE WHEN p_create THEN coalesce(variant.stock_qty, 0) ELSE 0 END);
  END LOOP;

  IF saved.in_stock AND NOT EXISTS (
    SELECT 1 FROM public.product_variants WHERE product_id = p_id AND stock_qty >= 5
  ) THEN
    UPDATE public.products SET in_stock = false WHERE id = p_id RETURNING * INTO saved;
  END IF;

  RETURN jsonb_build_object(
    'id', saved.id, 'nameEn', saved.name_en, 'nameTa', saved.name_ta,
    'categoryId', saved.category_id, 'image', saved.image, 'inStock', saved.in_stock,
    'searchAliases', saved.search_aliases,
    'variants', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'label', label, 'price', price, 'mrp', mrp, 'stock_qty', stock_qty
    ) ORDER BY id), '[]'::jsonb) FROM public.product_variants WHERE product_id = p_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_write_inventory(text, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_save_product(text, jsonb, jsonb, boolean, uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_write_inventory(text, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_product(text, jsonb, jsonb, boolean, uuid[]) TO authenticated;

COMMIT;
