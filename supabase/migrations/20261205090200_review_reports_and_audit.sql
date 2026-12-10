BEGIN;

CREATE FUNCTION public.admin_report_orders(p_until timestamptz, p_since timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  report jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privilege required' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_agg(to_jsonb(o) ORDER BY o."createdAt" DESC, o.id) INTO report
  FROM (
    SELECT id, created_at AS "createdAt", customer_name AS "customerName", phone,
      subtotal, delivery_fee AS "deliveryFee", total, greatest(subtotal + coalesce(delivery_fee, 0) - total, 0) AS discount,
      payment_method AS "paymentMethod", payment_status AS "paymentStatus", status
    FROM public.orders
    WHERE created_at < p_until AND (p_since IS NULL OR created_at >= p_since)
    ORDER BY created_at DESC, id
    LIMIT 5001
  ) o;
  IF jsonb_array_length(report) > 5000 THEN
    RAISE EXCEPTION 'Report period exceeds row limit' USING ERRCODE = '54000';
  END IF;
  RETURN coalesce(report, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_report_orders(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_report_orders(timestamptz, timestamptz) TO authenticated;

-- State changes use the transactional row triggers. Separate action events are narrow.
CREATE FUNCTION public.admin_record_action(p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privilege required' USING ERRCODE = '42501';
  END IF;
  IF p_action IS DISTINCT FROM 'CSV_INVENTORY_SYNC' THEN
    RAISE EXCEPTION 'Unsupported action' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.audit_log (actor_id, action, table_name, row_id)
  VALUES (auth.uid(), p_action, 'product_variants', 'batch');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_record_action(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_record_action(text) TO authenticated;

-- Preserve existing logs when applying the migration. Only invoking the
-- existing maintenance entry point enforces its configured audit window.
CREATE OR REPLACE FUNCTION public.enforce_data_retention()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $$
  DELETE FROM public.audit_logs WHERE created_at < now() - interval '90 days';
  DELETE FROM public.audit_log WHERE created_at < now() - interval '90 days';
  DELETE FROM public.dead_letter_queue WHERE status = 'resolved' AND created_at < now() - interval '30 days';
$$;

COMMIT;
