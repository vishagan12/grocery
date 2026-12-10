-- Application schema checkpoint derived from read-only grocery-staging catalogs.
-- Apply only to a fresh Supabase database, followed by the post-checkpoint migrations.
-- Managed Auth/Storage objects, records, event triggers, and migration ledger are excluded.
BEGIN;

DO $bootstrap$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL OR to_regclass('public.products') IS NOT NULL THEN
    RAISE EXCEPTION 'The application baseline requires an empty application schema';
  END IF;
END;
$bootstrap$;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
-- Existing Supabase installations can have the extensions in either schema.
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE OR REPLACE FUNCTION public.normalize_search(input_text text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
AS $function$
DECLARE
  v_res text;
BEGIN
  IF input_text IS NULL OR trim(input_text) = '' THEN
    RETURN '';
  END IF;

  -- 1. Trim leading and trailing whitespace
  v_res := trim(input_text);

  -- 2. Lowercase (lowercases Latin characters; leaves Tamil characters unchanged)
  v_res := lower(v_res);

  -- 3. Unaccent Latin characters (leaves Tamil script intact)
  BEGIN
    v_res := public.unaccent(v_res);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 4. Map multi-letter Thanglish & phonetic equivalents (ordered: pairs first)
  v_res := replace(v_res, 'zh', 'l');    -- kozhambu -> kolambu, kizhangu -> kilangu
  v_res := replace(v_res, 'th', 't');    -- thakkali -> takkali, thanneer -> taneer
  v_res := replace(v_res, 'dh', 'd');    -- dhal / dhosa -> dal / dosa
  v_res := replace(v_res, 'ee', 'i');    -- seeragam -> siragam, keerai -> kirai
  v_res := replace(v_res, 'oo', 'u');    -- oothappam -> uthappam, poori -> puri
  v_res := replace(v_res, 'aa', 'a');    -- paal -> pal, maavu -> mavu
  v_res := replace(v_res, 'w', 'v');     -- wengayam -> vengayam
  v_res := replace(v_res, 'sh', 's');    -- sakkarai / shakarai -> sakarai
  v_res := replace(v_res, 'ch', 's');    -- chappathi -> sappathi
  v_res := replace(v_res, 'kh', 'k');
  v_res := replace(v_res, 'gh', 'g');
  v_res := replace(v_res, 'bh', 'b');
  v_res := replace(v_res, 'ph', 'p');

  -- 5. Collapse repeated letters (e.g. 'arrisi' -> 'arisi', 'ponnii' -> 'poni')
  -- Operates strictly on Latin [a-z], preserving Tamil script untouched
  v_res := regexp_replace(v_res, '([a-z])\1+', '\1', 'g');

  -- 6. Remove remaining 'h' immediately following any Latin consonant
  v_res := regexp_replace(v_res, '([bcdfghjklmnpqrstvwxyz])h', '\1', 'g');

  -- 7. Normalize all whitespace sequences to a single space
  v_res := trim(regexp_replace(v_res, '\s+', ' ', 'g'));

  RETURN v_res;
END;
$function$;

CREATE TABLE public."addresses" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid,
  "tag" text DEFAULT 'Home'::text,
  "house_no" text NOT NULL,
  "street" text NOT NULL,
  "area" text NOT NULL,
  "city" text DEFAULT 'Madurai'::text,
  "pincode" text NOT NULL,
  "landmark" text,
  "is_default" boolean DEFAULT false,
  "phone" text,
  "custom_label" text,
  "lat" numeric,
  "lng" numeric,
  "distance_km" numeric,
  "recipient_name" text,
  "recipient_phone" text,
  "is_for_someone_else" boolean DEFAULT false
);
REVOKE ALL ON TABLE public."addresses" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."addresses" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."audit_log" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "actor_id" uuid,
  "action" text NOT NULL,
  "table_name" text NOT NULL,
  "row_id" text NOT NULL,
  "old_data" jsonb,
  "new_data" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
REVOKE ALL ON TABLE public."audit_log" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."audit_log" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."audit_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "actor" text NOT NULL,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text,
  "old_data" jsonb,
  "new_data" jsonb,
  "ip_address" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);
REVOKE ALL ON TABLE public."audit_logs" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."audit_logs" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."categories" (
  "id" text NOT NULL,
  "name_en" text NOT NULL,
  "name_ta" text NOT NULL,
  "image" text NOT NULL,
  "display_order" integer DEFAULT 0
);
REVOKE ALL ON TABLE public."categories" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."categories" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."dead_letter_queue" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "job_type" text NOT NULL,
  "payload" jsonb NOT NULL,
  "error_message" text NOT NULL,
  "retry_count" integer DEFAULT 0,
  "status" text DEFAULT 'failed'::text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);
REVOKE ALL ON TABLE public."dead_letter_queue" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."dead_letter_queue" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."feature_flags" (
  "key" text NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "description" text,
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);
REVOKE ALL ON TABLE public."feature_flags" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."feature_flags" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."order_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" text,
  "product_id" text,
  "variant_label" text NOT NULL,
  "price" numeric NOT NULL,
  "quantity" integer NOT NULL
);
REVOKE ALL ON TABLE public."order_items" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."order_items" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."orders" (
  "id" text NOT NULL,
  "user_id" uuid,
  "phone" text NOT NULL,
  "address" text NOT NULL,
  "subtotal" numeric NOT NULL,
  "discount" numeric DEFAULT 0,
  "delivery_fee" numeric DEFAULT 0,
  "total" numeric NOT NULL,
  "payment_method" text NOT NULL,
  "payment_status" text DEFAULT 'pending'::text,
  "status" integer DEFAULT 0,
  "delivery_slot" text DEFAULT 'express'::text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "customer_name" text,
  "lat" numeric,
  "lng" numeric,
  "distance_km" numeric,
  "idempotency_key" text,
  "order_secret" uuid DEFAULT gen_random_uuid() NOT NULL,
  "recipient_name" text,
  "recipient_phone" text,
  "is_for_someone_else" boolean DEFAULT false,
  "assigned_rider_id" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
REVOKE ALL ON TABLE public."orders" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."orders" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."product_variants" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "product_id" text,
  "label" text NOT NULL,
  "price" numeric NOT NULL,
  "mrp" numeric NOT NULL,
  "stock_qty" integer DEFAULT 0
);
REVOKE ALL ON TABLE public."product_variants" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."product_variants" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."products" (
  "id" text NOT NULL,
  "category_id" text,
  "name_en" text NOT NULL,
  "name_ta" text NOT NULL,
  "image" text NOT NULL,
  "in_stock" boolean DEFAULT true,
  "badge" text,
  "badge_ta" text,
  "description_en" text,
  "description_ta" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "keywords" text DEFAULT ''::text,
  "search_text" text GENERATED ALWAYS AS (((((((lower(name_en) || ' '::text) || name_ta) || ' '::text) || COALESCE(lower(keywords), ''::text)) || ' '::text) || COALESCE(lower(description_en), ''::text))) STORED,
  "search_aliases" text DEFAULT ''::text NOT NULL,
  "search_doc" text GENERATED ALWAYS AS (((normalize_search(((COALESCE(name_en, ''::text) || ' '::text) || COALESCE(search_aliases, ''::text))) || ' '::text) || COALESCE(name_ta, ''::text))) STORED
);
REVOKE ALL ON TABLE public."products" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."products" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."profiles" (
  "id" uuid NOT NULL,
  "phone" text NOT NULL,
  "full_name" text,
  "dob" date,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);
REVOKE ALL ON TABLE public."profiles" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."profiles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."riders" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid,
  "username" text NOT NULL,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "vehicle_info" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
REVOKE ALL ON TABLE public."riders" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."riders" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."user_roles" (
  "user_id" uuid NOT NULL,
  "role" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
REVOKE ALL ON TABLE public."user_roles" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."user_roles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE public."webhook_events" (
  "event_id" text NOT NULL,
  "provider" text NOT NULL,
  "event_type" text NOT NULL,
  "payload" jsonb NOT NULL,
  "processed_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);
REVOKE ALL ON TABLE public."webhook_events" FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public."webhook_events" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."riders" ADD CONSTRAINT "check_riders_username_lowercase" CHECK (username = lower(username));

ALTER TABLE public."riders" ADD CONSTRAINT "riders_username_check" CHECK (username = lower(username));

ALTER TABLE public."user_roles" ADD CONSTRAINT "user_roles_role_check" CHECK (role = ANY (ARRAY['admin'::text, 'rider'::text, 'customer'::text]));

ALTER TABLE public."addresses" ADD CONSTRAINT "addresses_pkey" PRIMARY KEY (id);

ALTER TABLE public."audit_log" ADD CONSTRAINT "audit_log_pkey" PRIMARY KEY (id);

ALTER TABLE public."audit_logs" ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id);

ALTER TABLE public."categories" ADD CONSTRAINT "categories_pkey" PRIMARY KEY (id);

ALTER TABLE public."dead_letter_queue" ADD CONSTRAINT "dead_letter_queue_pkey" PRIMARY KEY (id);

ALTER TABLE public."feature_flags" ADD CONSTRAINT "feature_flags_pkey" PRIMARY KEY (key);

ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_pkey" PRIMARY KEY (id);

ALTER TABLE public."orders" ADD CONSTRAINT "orders_pkey" PRIMARY KEY (id);

ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_pkey" PRIMARY KEY (id);

ALTER TABLE public."products" ADD CONSTRAINT "products_pkey" PRIMARY KEY (id);

ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);

ALTER TABLE public."riders" ADD CONSTRAINT "riders_pkey" PRIMARY KEY (id);

ALTER TABLE public."user_roles" ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY (user_id);

ALTER TABLE public."webhook_events" ADD CONSTRAINT "webhook_events_pkey" PRIMARY KEY (event_id);

ALTER TABLE public."orders" ADD CONSTRAINT "orders_idempotency_key_key" UNIQUE (idempotency_key);

ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_phone_key" UNIQUE (phone);

ALTER TABLE public."riders" ADD CONSTRAINT "riders_user_id_key" UNIQUE (user_id);

ALTER TABLE public."riders" ADD CONSTRAINT "riders_username_key" UNIQUE (username);

ALTER TABLE public."addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE public."audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;

ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);

ALTER TABLE public."orders" ADD CONSTRAINT "orders_assigned_rider_id_fkey" FOREIGN KEY (assigned_rider_id) REFERENCES riders(id) ON DELETE SET NULL;

ALTER TABLE public."orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

ALTER TABLE public."products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id);

ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id);

ALTER TABLE public."riders" ADD CONSTRAINT "riders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX idx_addresses_phone ON public.addresses USING btree (phone);

CREATE INDEX idx_addresses_user_id ON public.addresses USING btree (user_id);

CREATE INDEX idx_audit_log_actor_id ON public.audit_log USING btree (actor_id);

CREATE INDEX idx_audit_log_created_at_desc ON public.audit_log USING btree (created_at DESC);

CREATE INDEX idx_audit_log_table_created ON public.audit_log USING btree (table_name, created_at DESC);

CREATE INDEX idx_audit_log_table_row ON public.audit_log USING btree (table_name, row_id);

CREATE INDEX idx_audit_created ON public.audit_logs USING btree (created_at DESC);

CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id);

CREATE INDEX idx_order_items_order_prod ON public.order_items USING btree (order_id, product_id);

CREATE INDEX idx_order_items_product_id ON public.order_items USING btree (product_id);

CREATE INDEX idx_orders_assigned_rider_id ON public.orders USING btree (assigned_rider_id);

CREATE INDEX idx_orders_created_at_desc ON public.orders USING btree (created_at DESC);

CREATE INDEX idx_orders_idempotency ON public.orders USING btree (idempotency_key);

CREATE INDEX idx_orders_phone_created ON public.orders USING btree (phone, created_at DESC);

CREATE INDEX idx_orders_phone_secret ON public.orders USING btree (phone, order_secret) WHERE (order_secret IS NOT NULL);

CREATE INDEX idx_orders_rider_created_desc ON public.orders USING btree (assigned_rider_id, created_at DESC);

CREATE INDEX idx_orders_rider_status ON public.orders USING btree (assigned_rider_id, status);

CREATE INDEX idx_orders_status ON public.orders USING btree (status);

CREATE INDEX idx_orders_status_created ON public.orders USING btree (status, created_at DESC);

CREATE INDEX idx_orders_status_created_desc ON public.orders USING btree (status, created_at DESC);

CREATE INDEX idx_orders_user_created_desc ON public.orders USING btree (user_id, created_at DESC);

CREATE INDEX idx_orders_user_id ON public.orders USING btree (user_id);

CREATE INDEX idx_orders_user_status ON public.orders USING btree (user_id, status);

CREATE INDEX idx_product_variants_prod_price ON public.product_variants USING btree (product_id, price);

CREATE INDEX idx_product_variants_product_id ON public.product_variants USING btree (product_id);

CREATE INDEX idx_variants_product_id ON public.product_variants USING btree (product_id);

CREATE INDEX idx_variants_product_label ON public.product_variants USING btree (product_id, label);

CREATE INDEX idx_products_cat_stock_id ON public.products USING btree (category_id, in_stock DESC, id);

CREATE INDEX idx_products_category_id ON public.products USING btree (category_id);

CREATE INDEX idx_products_in_stock ON public.products USING btree (in_stock);

CREATE INDEX idx_products_in_stock_true ON public.products USING btree (id, category_id) WHERE (in_stock = true);

CREATE INDEX idx_products_name_en_lower_trgm ON public.products USING gin (lower(name_en) gin_trgm_ops);

CREATE INDEX idx_products_name_ta_trgm ON public.products USING gin (name_ta gin_trgm_ops);

CREATE INDEX idx_products_search_doc_trgm ON public.products USING gin (search_doc gin_trgm_ops);

CREATE INDEX idx_products_search_trgm ON public.products USING gin (search_text gin_trgm_ops);

CREATE INDEX idx_riders_is_active ON public.riders USING btree (is_active);

CREATE INDEX idx_riders_user_id ON public.riders USING btree (user_id);

CREATE INDEX idx_riders_username ON public.riders USING btree (username);

CREATE INDEX idx_user_roles_role ON public.user_roles USING btree (role);

CREATE INDEX idx_user_roles_user_id ON public.user_roles USING btree (user_id);

CREATE INDEX idx_webhook_events_event_id ON public.webhook_events USING btree (event_id);

CREATE INDEX idx_webhook_events_processed_at ON public.webhook_events USING btree (processed_at DESC);

CREATE OR REPLACE FUNCTION public.admin_assign_rider(p_order_id text, p_rider_id uuid, p_force_reassign boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_rider record;
  v_current_rider record;
  v_order record;
BEGIN
  -- 1. Authorization check: must have admin role
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin role required' USING ERRCODE = '42501';
  END IF;

  -- 2. Validate target rider
  SELECT * INTO v_rider
  FROM public.riders
  WHERE id = p_rider_id;

  IF v_rider IS NULL THEN
    RAISE EXCEPTION 'Target rider % not found', p_rider_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_rider.is_active THEN
    RAISE EXCEPTION 'Cannot assign rider %: Rider is currently inactive', v_rider.full_name
      USING ERRCODE = '22023';
  END IF;

  -- 3. Lock order row for update
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
  END IF;

  -- 4. Check existing assignment if different
  IF v_order.assigned_rider_id IS NOT NULL AND v_order.assigned_rider_id != p_rider_id THEN
    SELECT * INTO v_current_rider
    FROM public.riders
    WHERE id = v_order.assigned_rider_id;

    IF v_current_rider IS NOT NULL AND v_current_rider.is_active AND NOT p_force_reassign THEN
      RAISE EXCEPTION 'Order % is already assigned to active rider % (%). Pass p_force_reassign = true to reassign.',
        p_order_id, v_current_rider.full_name, v_current_rider.id
        USING ERRCODE = '22023';
    END IF;
  END IF;

  -- 5. Apply assignment and advance status to 1 (Packed/Ready) if currently 0 (Placed)
  UPDATE public.orders
  SET assigned_rider_id = p_rider_id,
      status = CASE WHEN status = 0 THEN 1 ELSE status END,
      updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'assigned_rider_id', v_order.assigned_rider_id,
    'rider_name', v_rider.full_name,
    'status', v_order.status,
    'updated_at', v_order.updated_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.app_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT role FROM public.user_roles WHERE user_id = (SELECT auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.audit_log_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid;
  v_row_id text;
  v_old_data jsonb;
  v_new_data jsonb;
BEGIN
  -- Determine current actor if authenticated
  BEGIN
    v_actor_id := (SELECT auth.uid());
  EXCEPTION WHEN OTHERS THEN
    v_actor_id := NULL;
  END;

  IF TG_OP = 'DELETE' THEN
    v_row_id := COALESCE(
      to_jsonb(OLD)->>'id', 
      to_jsonb(OLD)->>'user_id', 
      to_jsonb(OLD)->>'key', 
      'unknown'
    );
    v_old_data := to_jsonb(OLD) - 'order_secret' - 'secret' - 'password';
    v_new_data := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    v_row_id := COALESCE(
      to_jsonb(NEW)->>'id', 
      to_jsonb(NEW)->>'user_id', 
      to_jsonb(NEW)->>'key', 
      'unknown'
    );
    v_old_data := NULL;
    v_new_data := to_jsonb(NEW) - 'order_secret' - 'secret' - 'password';
  ELSIF TG_OP = 'UPDATE' THEN
    v_row_id := COALESCE(
      to_jsonb(NEW)->>'id', 
      to_jsonb(NEW)->>'user_id', 
      to_jsonb(NEW)->>'key', 
      'unknown'
    );
    v_old_data := to_jsonb(OLD) - 'order_secret' - 'secret' - 'password';
    v_new_data := to_jsonb(NEW) - 'order_secret' - 'secret' - 'password';
  END IF;

  INSERT INTO public.audit_log (
    actor_id,
    action,
    table_name,
    row_id,
    old_data,
    new_data,
    created_at
  ) VALUES (
    v_actor_id,
    TG_OP,
    TG_TABLE_NAME,
    v_row_id,
    v_old_data,
    v_new_data,
    now()
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_data_retention()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  delete from public.audit_logs where created_at < now() - interval '90 days';
  delete from public.dead_letter_queue where status = 'resolved' and created_at < now() - interval '30 days';
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = (SELECT auth.uid()) 
      AND role = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_rider()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = (SELECT auth.uid()) 
      AND role = 'rider'
  );
$function$;

CREATE OR REPLACE FUNCTION public.place_order_atomic(p_idempotency_key text, p_customer_name text, p_phone text, p_address text, p_lat numeric, p_lng numeric, p_distance_km numeric, p_payment_method text, p_delivery_slot text, p_coupon_code text, p_items jsonb, p_recipient_name text DEFAULT NULL::text, p_recipient_phone text DEFAULT NULL::text, p_is_for_someone_else boolean DEFAULT false, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_item record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_mrp numeric := 0;
  v_coupon numeric := 0;
  v_fee numeric;
  v_product_id text;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) NOT BETWEEN 10 AND 100 THEN
    RAISE EXCEPTION 'Invalid order key' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  SELECT * INTO v_order FROM public.orders WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_order.user_id IS DISTINCT FROM p_user_id OR (p_user_id IS NULL AND v_order.phone IS DISTINCT FROM p_phone) THEN
      RAISE EXCEPTION 'Order key already used' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF p_distance_km IS NULL OR p_distance_km NOT BETWEEN 0 AND 3 THEN
      RAISE EXCEPTION 'Outside the 3 km delivery zone' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.feature_flags WHERE key = 'accepting_orders' AND NOT enabled) THEN
      RAISE EXCEPTION 'The store is not accepting orders' USING ERRCODE = '55000';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Invalid cart' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Invalid cart size' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer)
      WHERE product_id IS NULL OR variant_label IS NULL OR quantity IS NULL OR quantity NOT BETWEEN 1 AND 20
    ) THEN
      RAISE EXCEPTION 'Invalid cart items' USING ERRCODE = '22023';
    END IF;

    FOR v_item IN
      SELECT product_id, variant_label, sum(quantity) AS quantity
      FROM jsonb_to_recordset(p_items) AS item(product_id text, variant_label text, quantity integer)
      GROUP BY product_id, variant_label
      ORDER BY product_id, variant_label
    LOOP
      IF v_item.quantity NOT BETWEEN 1 AND 20 THEN
        RAISE EXCEPTION 'Invalid quantity for a cart item' USING ERRCODE = '22023';
      END IF;

      IF v_product_id IS DISTINCT FROM v_item.product_id THEN
        PERFORM 1 FROM public.products WHERE id = v_item.product_id AND in_stock FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'A product is unavailable' USING ERRCODE = '55000';
        END IF;
        v_product_id := v_item.product_id;
      END IF;
      SELECT * INTO STRICT v_variant FROM public.product_variants
      WHERE product_id = v_item.product_id AND label = v_item.variant_label
      FOR UPDATE;
      IF v_variant.stock_qty IS NULL OR v_variant.stock_qty < greatest(5, v_item.quantity) THEN
        RAISE EXCEPTION 'Available stock changed for a cart item' USING ERRCODE = '55000';
      END IF;

      UPDATE public.product_variants SET stock_qty = stock_qty - v_item.quantity
      WHERE id = v_variant.id;
      v_subtotal := v_subtotal + v_variant.price * v_item.quantity;
      v_mrp := v_mrp + coalesce(v_variant.mrp, v_variant.price) * v_item.quantity;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
        'product_id', v_variant.product_id, 'variant_label', v_variant.label,
        'price', v_variant.price, 'quantity', v_item.quantity
      ));
    END LOOP;

    UPDATE public.products p SET in_stock = false
    WHERE p.id IN (SELECT product_id FROM jsonb_to_recordset(v_lines) AS line(product_id text))
      AND NOT EXISTS (
        SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id AND v.stock_qty >= 5
      );

    IF upper(trim(p_coupon_code)) = 'MADURAI50' AND v_subtotal >= 499 THEN
      v_coupon := 50;
    ELSIF upper(trim(p_coupon_code)) = 'FIRST10' AND v_subtotal >= 299 THEN
      v_coupon := least(round(v_subtotal * 0.10), 100);
    END IF;
    v_fee := CASE WHEN v_subtotal - v_coupon >= 299 THEN 0 ELSE 25 END;

    INSERT INTO public.orders (
      id, user_id, customer_name, phone, address, lat, lng, distance_km,
      subtotal, discount, delivery_fee, total, payment_method, payment_status,
      status, delivery_slot, idempotency_key, order_secret, recipient_name,
      recipient_phone, is_for_someone_else
    ) VALUES (
      '#SAS-' || left(replace(gen_random_uuid()::text, '-', ''), 16), p_user_id,
      p_customer_name, p_phone, p_address, p_lat, p_lng, p_distance_km,
      v_subtotal, greatest(v_mrp - v_subtotal, 0) + v_coupon, v_fee,
      v_subtotal - v_coupon + v_fee, p_payment_method, 'pending', 0, p_delivery_slot,
      p_idempotency_key, gen_random_uuid(),
      coalesce(nullif(trim(p_recipient_name), ''), p_customer_name),
      coalesce(nullif(trim(p_recipient_phone), ''), p_phone), coalesce(p_is_for_someone_else, false)
    ) RETURNING * INTO v_order;

    INSERT INTO public.order_items (order_id, product_id, variant_label, price, quantity)
    SELECT v_order.id, product_id, variant_label, price, quantity
    FROM jsonb_to_recordset(v_lines) AS line(product_id text, variant_label text, price numeric, quantity integer);
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id, 'order_secret', v_order.order_secret, 'subtotal', v_order.subtotal,
    'discount', v_order.discount, 'delivery_fee', v_order.delivery_fee, 'total', v_order.total,
    'status', v_order.status
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.rider_update_order_status(p_order_id text, p_new_status integer, p_payment_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_rider record;
  v_order record;
  v_new_payment_status text;
BEGIN
  -- 1. Authorization check: must have rider role
  IF NOT public.is_rider() THEN
    RAISE EXCEPTION 'Unauthorized: Rider role required' USING ERRCODE = '42501';
  END IF;

  -- 2. Lookup the authenticated rider profile
  SELECT * INTO v_rider
  FROM public.riders
  WHERE user_id = (SELECT auth.uid());

  IF v_rider IS NULL THEN
    RAISE EXCEPTION 'Rider profile not found for authenticated user' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_rider.is_active THEN
    RAISE EXCEPTION 'Rider account is deactivated' USING ERRCODE = '0A000';
  END IF;

  -- 3. Lock order row for update
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
  END IF;

  -- 4. Verify order is assigned to this rider
  IF v_order.assigned_rider_id IS DISTINCT FROM v_rider.id THEN
    RAISE EXCEPTION 'Unauthorized: Order % is not assigned to rider %', p_order_id, v_rider.username
      USING ERRCODE = '42501';
  END IF;

  -- 5. Validate status transition lifecycle
  -- Allowed:
  --   0 (Placed) or 1 (Packed/Ready) -> 2 (On Route)
  --   2 (On Route) -> 3 (Delivered)
  IF p_new_status = 2 THEN
    IF v_order.status NOT IN (0, 1) THEN
      RAISE EXCEPTION 'Invalid status transition: Order % is currently status %, cannot move to 2 (On Route)',
        p_order_id, v_order.status USING ERRCODE = '22023';
    END IF;
  ELSIF p_new_status = 3 THEN
    IF v_order.status != 2 THEN
      RAISE EXCEPTION 'Invalid status transition: Order % must be On Route (2) before marking Delivered (3). Current status: %',
        p_order_id, v_order.status USING ERRCODE = '22023';
    END IF;
  ELSE
    RAISE EXCEPTION 'Forbidden status %: Riders may only transition to 2 (On Route) or 3 (Delivered)',
      p_new_status USING ERRCODE = '22023';
  END IF;

  -- Determine final payment status on delivery
  v_new_payment_status := COALESCE(
    p_payment_status,
    CASE WHEN p_new_status = 3 THEN 'paid' ELSE v_order.payment_status END
  );

  -- 6. Apply state change (never touch prices, items, or assignment)
  UPDATE public.orders
  SET status = p_new_status,
      payment_status = v_new_payment_status,
      updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'assigned_rider_id', v_order.assigned_rider_id,
    'updated_at', v_order.updated_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.search_products_fast(query text DEFAULT ''::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, search_term text DEFAULT NULL::text, max_results integer DEFAULT NULL::integer)
 RETURNS TABLE(id text, name_en text, name_ta text, category_id text, image text, in_stock boolean, min_price numeric, variants jsonb, similarity_score real)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
 SET statement_timeout TO '2s'
AS $function$
DECLARE
  v_raw_query text;
  v_clean_query text;
  v_norm_query text;
  v_limit int;
  v_offset int;
  v_is_tamil boolean;
  v_safe_ilike text;
BEGIN
  -- 1. Unify parameter names (supports both (query, p_limit) and legacy (search_term, max_results))
  v_raw_query := COALESCE(NULLIF(search_term, ''), query, '');
  v_clean_query := trim(v_raw_query);

  -- 2. Validate input length: reject queries shorter than 2 characters
  IF length(v_clean_query) < 2 THEN
    RETURN;
  END IF;

  -- Cap input at 60 characters
  IF length(v_clean_query) > 60 THEN
    v_clean_query := substring(v_clean_query FROM 1 FOR 60);
  END IF;

  v_limit := LEAST(30, GREATEST(1, COALESCE(max_results, p_limit, 20)));
  v_offset := GREATEST(0, COALESCE(p_offset, 0));

  -- 3. Detect Tamil script (Unicode block \u0B80-\u0BFF)
  v_is_tamil := (v_clean_query ~ '[\u0B80-\u0BFF]');

  IF v_is_tamil THEN
    -- Escape SQL ILIKE pattern characters (%, _, \)
    v_safe_ilike := replace(replace(replace(v_clean_query, '\', '\\'), '%', '\%'), '_', '\_');

    RETURN QUERY
    WITH stage1_products AS (
      SELECT
        p.id,
        p.name_en,
        p.name_ta,
        p.category_id,
        p.image,
        p.in_stock,
        CASE
          WHEN p.name_ta = v_clean_query THEN 1.0::real
          WHEN p.name_ta ILIKE v_safe_ilike || '%' THEN 0.85::real
          WHEN p.name_ta ILIKE '%' || v_safe_ilike || '%' THEN 0.6::real
          ELSE 0.2::real
        END AS score
      FROM public.products p
      WHERE p.name_ta ILIKE '%' || v_safe_ilike || '%'
      ORDER BY
        p.in_stock DESC,
        score DESC,
        p.name_ta ASC
      LIMIT v_limit
      OFFSET v_offset
    )
    SELECT
      s1.id,
      s1.name_en,
      s1.name_ta,
      s1.category_id,
      s1.image,
      s1.in_stock,
      COALESCE(vp.min_price, 0::numeric) AS min_price,
      COALESCE(vp.variants, '[]'::jsonb) AS variants,
      s1.score AS similarity_score
    FROM stage1_products s1
    LEFT JOIN LATERAL (
      SELECT
        MIN(pv.price) AS min_price,
        jsonb_agg(
          jsonb_build_object(
            'id', pv.id,
            'label', pv.label,
            'price', pv.price,
            'mrp', pv.mrp,
            'stock_qty', pv.stock_qty
          ) ORDER BY pv.price ASC
        ) AS variants
      FROM public.product_variants pv
      WHERE pv.product_id = s1.id
    ) vp ON true
    ORDER BY
      s1.in_stock DESC,
      s1.score DESC,
      s1.name_ta ASC;

  ELSE
    -- Latin / Thanglish / English Search
    -- Set local trigram threshold to 0.3 for balanced typo tolerance without false positives
    PERFORM set_config('pg_trgm.similarity_threshold', '0.3', true);

    v_norm_query := public.normalize_search(v_clean_query);
    IF length(v_norm_query) < 2 THEN
      v_norm_query := lower(v_clean_query);
    END IF;

    v_safe_ilike := replace(replace(replace(v_norm_query, '\', '\\'), '%', '\%'), '_', '\_');

    RETURN QUERY
    WITH candidate_ids AS (
      -- Branch A: GIN Trigram similarity on normalized search document
      SELECT p.id
      FROM public.products p
      WHERE p.search_doc % v_norm_query

      UNION

      -- Branch B: GIN Trigram similarity on lower(name_en)
      SELECT p.id
      FROM public.products p
      WHERE lower(p.name_en) % lower(v_clean_query)

      UNION

      -- Branch C: Substring/Prefix matches on normalized search_doc
      SELECT p.id
      FROM public.products p
      WHERE p.search_doc ILIKE '%' || v_safe_ilike || '%'

      UNION

      -- Branch D: Substring/Prefix matches on lower(name_en)
      SELECT p.id
      FROM public.products p
      WHERE lower(p.name_en) ILIKE '%' || lower(v_clean_query) || '%'
    ),
    stage1_ranked AS (
      SELECT
        p.id,
        p.name_en,
        p.name_ta,
        p.category_id,
        p.image,
        p.in_stock,
        CASE
          -- Exact English or Normalized match
          WHEN lower(p.name_en) = lower(v_clean_query) THEN 1.0::real
          WHEN public.normalize_search(p.name_en) = v_norm_query THEN 0.95::real
          -- Prefix matches
          WHEN lower(p.name_en) ILIKE lower(v_clean_query) || '%' THEN 0.85::real
          WHEN p.search_doc ILIKE v_safe_ilike || '%' THEN 0.8::real
          WHEN p.search_doc ILIKE '% ' || v_safe_ilike || '%' THEN 0.7::real
          -- Trigram similarity computed strictly on candidates
          ELSE GREATEST(
            public.similarity(p.search_doc, v_norm_query),
            public.similarity(lower(p.name_en), lower(v_clean_query))
          )::real
        END AS score
      FROM candidate_ids c
      JOIN public.products p ON p.id = c.id
      ORDER BY
        p.in_stock DESC,
        score DESC,
        p.name_en ASC
      LIMIT v_limit
      OFFSET v_offset
    )
    SELECT
      s1.id,
      s1.name_en,
      s1.name_ta,
      s1.category_id,
      s1.image,
      s1.in_stock,
      COALESCE(vp.min_price, 0::numeric) AS min_price,
      COALESCE(vp.variants, '[]'::jsonb) AS variants,
      s1.score AS similarity_score
    FROM stage1_ranked s1
    LEFT JOIN LATERAL (
      SELECT
        MIN(pv.price) AS min_price,
        jsonb_agg(
          jsonb_build_object(
            'id', pv.id,
            'label', pv.label,
            'price', pv.price,
            'mrp', pv.mrp,
            'stock_qty', pv.stock_qty
          ) ORDER BY pv.price ASC
        ) AS variants
      FROM public.product_variants pv
      WHERE pv.product_id = s1.id
    ) vp ON true
    ORDER BY
      s1.in_stock DESC,
      s1.score DESC,
      s1.name_en ASC;

  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_assign_rider(p_order_id text, p_rider_id uuid, p_force_reassign boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.admin_assign_rider(p_order_id text, p_rider_id uuid, p_force_reassign boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.app_role() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.app_role() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.audit_log_trigger() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.enforce_data_retention() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.handle_new_user_role() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_rider() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_rider() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.normalize_search(input_text text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.normalize_search(input_text text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.place_order_atomic(p_idempotency_key text, p_customer_name text, p_phone text, p_address text, p_lat numeric, p_lng numeric, p_distance_km numeric, p_payment_method text, p_delivery_slot text, p_coupon_code text, p_items jsonb, p_recipient_name text, p_recipient_phone text, p_is_for_someone_else boolean, p_user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.place_order_atomic(p_idempotency_key text, p_customer_name text, p_phone text, p_address text, p_lat numeric, p_lng numeric, p_distance_km numeric, p_payment_method text, p_delivery_slot text, p_coupon_code text, p_items jsonb, p_recipient_name text, p_recipient_phone text, p_is_for_someone_else boolean, p_user_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.rider_update_order_status(p_order_id text, p_new_status integer, p_payment_status text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.rider_update_order_status(p_order_id text, p_new_status integer, p_payment_status text) TO authenticated;

REVOKE ALL ON FUNCTION public.search_products_fast(query text, p_limit integer, p_offset integer, search_term text, max_results integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.search_products_fast(query text, p_limit integer, p_offset integer, search_term text, max_results integer) TO anon, authenticated, service_role;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user_role();

CREATE TRIGGER trg_audit_feature_flags AFTER INSERT OR DELETE OR UPDATE ON feature_flags FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE TRIGGER trg_audit_orders AFTER INSERT OR DELETE OR UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE TRIGGER trg_audit_product_variants AFTER INSERT OR DELETE OR UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE TRIGGER trg_audit_products AFTER INSERT OR DELETE OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE TRIGGER trg_audit_riders AFTER INSERT OR DELETE OR UPDATE ON riders FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE TRIGGER trg_audit_user_roles AFTER INSERT OR DELETE OR UPDATE ON user_roles FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

CREATE POLICY "addresses_admin_all" ON public."addresses" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "addresses_customer_delete" ON public."addresses" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "addresses_customer_insert" ON public."addresses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "addresses_customer_select" ON public."addresses" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "addresses_customer_update" ON public."addresses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "audit_log_admin_select" ON public."audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "audit_logs_admin_select" ON public."audit_logs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "Allow public read on categories" ON public."categories" AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);

CREATE POLICY "categories_admin_all" ON public."categories" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "categories_public_select" ON public."categories" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);

CREATE POLICY "dead_letter_queue_admin_select" ON public."dead_letter_queue" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "Allow public read on feature_flags" ON public."feature_flags" AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);

CREATE POLICY "feature_flags_admin_all" ON public."feature_flags" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "feature_flags_public_select" ON public."feature_flags" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);

CREATE POLICY "order_items_admin_all" ON public."order_items" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "order_items_customer_select" ON public."order_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND (o.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "order_items_rider_select" ON public."order_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT is_rider() AS is_rider) AND (EXISTS ( SELECT 1
   FROM (orders o
     JOIN riders r ON ((r.id = o.assigned_rider_id)))
  WHERE ((o.id = order_items.order_id) AND (r.user_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "orders_admin_all" ON public."orders" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "orders_customer_select" ON public."orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "orders_rider_select" ON public."orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT is_rider() AS is_rider) AND (assigned_rider_id IN ( SELECT riders.id
   FROM riders
  WHERE (riders.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "Allow public read on variants" ON public."product_variants" AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);

CREATE POLICY "product_variants_admin_all" ON public."product_variants" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "product_variants_public_select" ON public."product_variants" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);

CREATE POLICY "Allow public read on products" ON public."products" AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);

CREATE POLICY "products_admin_all" ON public."products" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "products_public_select" ON public."products" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);

CREATE POLICY "riders_admin_all" ON public."riders" AS PERMISSIVE FOR ALL TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "riders_select_own" ON public."riders" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "user_roles_admin_delete" ON public."user_roles" AS PERMISSIVE FOR DELETE TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "user_roles_admin_insert" ON public."user_roles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "user_roles_admin_select" ON public."user_roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "user_roles_admin_update" ON public."user_roles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (( SELECT is_admin() AS is_admin)) WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY "user_roles_select_own" ON public."user_roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "webhook_events_admin_select" ON public."webhook_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT is_admin() AS is_admin));

CREATE POLICY "product_images_admin_delete" ON storage."objects" AS PERMISSIVE FOR DELETE TO "authenticated" USING (((bucket_id = 'product-images'::text) AND ( SELECT is_admin() AS is_admin)));

CREATE POLICY "product_images_admin_insert" ON storage."objects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((bucket_id = 'product-images'::text) AND ( SELECT is_admin() AS is_admin)));

CREATE POLICY "product_images_admin_update" ON storage."objects" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((bucket_id = 'product-images'::text) AND ( SELECT is_admin() AS is_admin))) WITH CHECK (((bucket_id = 'product-images'::text) AND ( SELECT is_admin() AS is_admin)));

CREATE POLICY "product_images_public_read" ON storage."objects" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING ((bucket_id = 'product-images'::text));

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."addresses" TO authenticated;

GRANT SELECT ON TABLE public."audit_log" TO authenticated;

GRANT SELECT ON TABLE public."audit_logs" TO authenticated;

GRANT SELECT ON TABLE public."categories" TO anon;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."categories" TO authenticated;

GRANT SELECT ON TABLE public."dead_letter_queue" TO authenticated;

GRANT SELECT ON TABLE public."feature_flags" TO anon;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."feature_flags" TO authenticated;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."order_items" TO authenticated;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."orders" TO authenticated;

GRANT SELECT ON TABLE public."product_variants" TO anon;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."product_variants" TO authenticated;

GRANT SELECT ON TABLE public."products" TO anon;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."products" TO authenticated;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."riders" TO authenticated;

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public."user_roles" TO authenticated;

GRANT SELECT ON TABLE public."webhook_events" TO authenticated;

GRANT SELECT (id, status, user_id, order_secret) ON public.orders TO service_role;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/avif'])
ON CONFLICT (id) DO NOTHING;
COMMIT;
