BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE FUNCTION public.provision_rider_profile(
  p_user_id uuid, p_username text, p_full_name text, p_phone text, p_vehicle_info text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $body$
DECLARE
  v_role text;
  v_rider public.riders%ROWTYPE;
BEGIN
  IF p_username IS NULL OR p_username !~ '^[a-z0-9_]{3,30}$'
     OR p_full_name IS NULL OR char_length(btrim(p_full_name)) NOT BETWEEN 2 AND 200
     OR p_phone IS NULL OR p_phone !~ '^\+91-[0-9]{10}$' THEN
    RAISE EXCEPTION 'Invalid rider profile' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id
     AND lower(email) = p_username || '@riders.grocery.invalid') THEN
    RAISE EXCEPTION 'Rider identity does not match the account' USING ERRCODE = '22023';
  END IF;

  SELECT role::text INTO v_role FROM public.user_roles WHERE user_id = p_user_id FOR UPDATE;
  IF v_role IS NULL OR v_role NOT IN ('customer', 'rider') THEN
    RAISE EXCEPTION 'Rider account role is incompatible' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_rider FROM public.riders WHERE user_id = p_user_id;
  IF FOUND THEN
    IF v_rider.username <> p_username OR v_role <> 'rider' THEN
      RAISE EXCEPTION 'Rider profile already exists' USING ERRCODE = '23505';
    END IF;
    RETURN v_rider.id;
  END IF;
  IF v_role <> 'customer' THEN
    RAISE EXCEPTION 'Existing rider role requires operator review' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.riders (user_id, username, full_name, phone, vehicle_info, is_active)
  VALUES (p_user_id, p_username, btrim(p_full_name), p_phone, p_vehicle_info, true)
  RETURNING id INTO v_rider.id;
  UPDATE public.user_roles SET role = 'rider' WHERE user_id = p_user_id;
  RETURN v_rider.id;
END;
$body$;

CREATE FUNCTION public.record_payment_webhook(
  p_event_id text, p_provider text, p_event_type text, p_payload jsonb
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $body$
BEGIN
  IF p_event_id IS NULL OR char_length(p_event_id) NOT BETWEEN 1 AND 300
     OR p_provider IS NULL OR char_length(p_provider) NOT BETWEEN 1 AND 40
     OR p_event_type IS NULL OR char_length(p_event_type) NOT BETWEEN 1 AND 100
     OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid webhook event' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.webhook_events (event_id, provider, event_type, payload, processed_at)
  VALUES (p_event_id, p_provider, p_event_type, p_payload, now())
  ON CONFLICT (event_id) DO NOTHING;
  RETURN FOUND;
END;
$body$;

REVOKE ALL ON FUNCTION public.provision_rider_profile(uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_payment_webhook(text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_rider_profile(uuid,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_payment_webhook(text,text,text,jsonb) TO service_role;
COMMIT;
