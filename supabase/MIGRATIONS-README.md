# Supabase Database Migrations & Security Hardening Guide

## Current lineage and rollout

The pre-December SQL below is historical. It assumes pre-existing application tables and differs from the two ledger entries verified on staging. Keep the older files for history and avoid replaying them against an existing hosted database.

| Database | Safe starting point |
| --- | --- |
| New Supabase instance | Apply [the schema-only application checkpoint](baseline/20261202053136_application.sql) after Supabase creates Auth and Storage. Then apply the forward files with prefixes `20261204` and `20261205` in filename order. The checkpoint requires an empty application schema. |
| Existing staging-equivalent database | Compare the real schema and migration ledger with [the audit](../docs/production-readiness/database.md). Start with the forward files with prefixes `20261204` and `20261205` after an approved reconciliation of the historical ledger. Existing unrecorded migration versions require review before any ledger write. |
| Disposable PostgreSQL 17 | Apply [the test-only platform fixture](tests/platform-fixture.sql) before the checkpoint. Apply the forward files and run [the foundation checks](tests/database-foundation.sql) and [the security boundary checks](tests/security-boundaries.sql). The platform fixture uses synthetic Auth/Storage objects and is intended solely for isolated PostgreSQL. |

1. Before rollout, confirm target identity and backup restore, then run [the read-only preflight](tests/migration-preflight.sql). Check the variant table size and stop on any nonzero invalid or duplicate count. The migrations preserve existing records. On a large production variant table, review unique-index build duration on a restored copy and use a separately reviewed concurrent index build before attaching the constraint if needed.
2. Expand integrity and revoke excess table grants, validate the new constraints, then remove the old profile foreign keys and exact redundant indexes. The Auth foreign keys preserve signed-in checkout, optional guest ownership and address deletion with the Auth account. `profiles` remains optional. Keep write requests bounded during the lock-sensitive changes.
3. Install the service-only write contracts and idempotency change before deploying the updated application. The order RPC keeps its existing name and signature. Legacy orders can be replayed under the existing owner checks. New orders also require an equivalent request. The receipt function persists verified delivery metadata without changing any payment or fulfillment state.
4. Use the Supabase SDK/PostgREST for application traffic. Use a direct connection or session-mode pooler for schema tools and backups. Confirm the production connection limit and active sessions before upgrades. Transaction pooling and additional application pools are unnecessary for these HTTP paths. [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres)

For a Supabase CLI version supporting explicit URL targets, generate client types against the **migrated isolated database** with `supabase gen types typescript --remote=<isolated-postgres-url> --schema public`. [Supabase type generation](https://supabase.com/docs/guides/api/rest/generating-types)

Run `node supabase/tests/order-concurrency.cjs` against the migrated disposable database with the `pg` driver available and `AMMAN_DB_TEST_URL` set to its loopback connection string. The test checks independent connections and leaves synthetic records in the disposable database. Run `node supabase/tests/infrastructure-concurrency.cjs` the same way to verify catalog revisions and staff order races.

Apply the rider security migration before using the updated rider API. Its RPC keeps the same signature and requires an active profile and an assigned order. A verified rider may record collection when delivering a COD order. Provider settlement stays independent.

Apply the storefront revision and admin dispatch migrations before shipping the infrastructure build. Start with `CATALOG_REDIS_CACHE=0`, then enable it in the migrated preview. Disable the flag if Redis or cache behavior degrades. The application falls back to direct catalog reads. Admin order transitions require the new RPC.

Apply the three independent-review migrations before its application build. They preserve the checkout signature and existing retries, add transactional inventory, and install scoped reporting and audit contracts. Explicit replacement of an active rider requires the previously displayed rider ID. Retention uses the existing 90-day audit window when maintenance is invoked. The rollout applies no log cleanup by itself. Run [the independent-review checks](tests/independent-review.sql) against both supported `pg_trgm` schema layouts.

Rollback by restoring a compatible application artifact while retaining the forward schema. Verify rider delivery against its revised RPC contract before reopening operations. Reintroducing profile foreign keys would fail for new owners who have no profile. Use a reviewed forward repair for schema defects. Exact definitions for any removed indexes remain in the checkpoint. A backup restore or migration-ledger repair is a separate approved operation.

## Historical rollout notes

The remaining sections document the earlier hardening rollout. Use the current lineage above for new deployments.

**Project:** Sri Amman Supermarket (Madurai)  
**Branch:** `backend-hardening`  
**Target:** Supabase PostgreSQL Database (Staging / Production)  

---

## 1. Overview & Architecture

This directory contains version-controlled SQL migrations designed to transition the database from anonymous client access to **Supabase Auth** with least-privilege **Row Level Security (RLS)**, dedicated **Roles**, and **Tamper-Resistant RPC Functions**.

### Key Protections Enforced:
1. **Roles Table (`public.user_roles`)**: Strict role separation (`admin`, `rider`, `customer`). Cannot be modified or escalated by clients.
2. **Identity Links**: `orders` and `addresses` are keyed to `auth.users(id)`. Riders are keyed to `auth.users(id)` and identified by unique lowercase `username`.
3. **Least Privilege**: Global `REVOKE ALL` from `anon` and `authenticated`, followed by explicit, scoped grants.
4. **Isolated RLS Policies**: Customers cannot read or touch other customers' orders or addresses.
5. **Secure State Transitions**: Riders cannot directly edit the `orders` table; order status changes must pass through `public.rider_update_order_status()`, which enforces state machine rules and locks the order row.
6. **Audit Trail**: Every change to sensitive tables (`products`, `variants`, `orders`, `riders`, `user_roles`, `flags`) is logged via `public.audit_log` with actor identity and redacted secrets.

---

## 2. Migration Execution Order

Open the **SQL Editor** in your Supabase project dashboard and execute each migration script in sequential order:

| Step | Migration File | Purpose & Action |
| :---: | :--- | :--- |
| **1** | `supabase/migrations/20261028170100_create_roles_and_helpers.sql` | Creates `public.user_roles` table, role helper functions (`app_role()`, `is_admin()`, `is_rider()`), and auto-assigns `'customer'` role to new auth users on sign up. |
| **2** | `supabase/migrations/20261028170200_create_riders_and_link_auth.sql` | Creates `public.riders` table, adds `user_id` & `assigned_rider_id` to `orders`, adds `user_id` to `addresses`, and adds performance indexes. |
| **3** | `supabase/migrations/20261028170300_create_audit_log_and_triggers.sql` | Creates `public.audit_log` table with RLS (admin-only view) and attaches automatic audit triggers to sensitive tables. |
| **4** | `supabase/migrations/20261028170400_revoke_and_enable_rls.sql` | Revokes broad privileges, enables RLS across all tables in `public`, defines customer/rider/admin access policies, and sets `security_invoker = true` on views. |
| **5** | `supabase/migrations/20261028170500_secure_rpc_functions.sql` | Deploys `rider_update_order_status` and `admin_assign_rider` functions with strict authorization checks and concurrency row locking. |
| **6** | `supabase/migrations/20261028170600_storage_security_policies.sql` | Provisions `product-images` storage bucket (5MB limit, image MIME types only) with public read and admin-only upload/delete policies. |
| **7** | `supabase/migrations/20261029100000_grant_helper_functions_to_authenticated.sql` | Grants execute permission on helper functions (`is_admin()`, `is_rider()`, `app_role()`) to `authenticated` and `service_role` (and revokes from `anon`) after routine privileges were stripped in migration 20261028170400. |
| **8** | `supabase/migrations/20261030100000_drop_legacy_open_policies.sql` | Drops legacy permissive policies on `addresses`, `order_items`, and `orders` that allowed unrestricted public access and defeated customer isolation. |
| **9** | `supabase/migrations/20261030100100_add_orders_updated_at.sql` | Adds `updated_at timestamptz NOT NULL DEFAULT now()` to `public.orders` required by RPC functions `rider_update_order_status` and `admin_assign_rider`. |
| **10** | `supabase/migrations/20261030100200_search_and_performance_tuning.sql` | Adds `search_aliases` column, `normalize_search()` function, generated `search_doc` column, GIN trigram indexes, Tamil/Thanglish/English hybrid `search_products_fast()` RPC, and composite performance indexes for 200+ concurrent users. |
| **11** | `supabase/migrations/20261031100000_fix_search_path_for_trgm_operators.sql` | Updates `search_products_fast` to `set search_path = public, extensions, pg_temp` so `pg_trgm` operators (`%`) resolve properly without error 42883, and drops ambiguous legacy two-argument overload `search_products_fast(text, integer)`. |
| **12** | `supabase/migrations/20261102100000_make_search_products_fast_limit_first.sql` | Rewrites `search_products_fast()` with a limit-first pipeline: applies ORDER BY and LIMIT/OFFSET directly to matching product IDs before computing `min_price` and `variants` JSONB via a lateral join. Adds GIN trigram index on `lower(name_en)` and decouples search conditions into UNION branches to slash broad match query times from ~636ms to <50-150ms. |
| **13** | `supabase/migrations/20261104110000_create_place_order_atomic.sql` | Creates server-side atomic order placement RPC (`public.place_order_atomic`) with strict row-level locking (`FOR UPDATE`), stock deduction guard against negative inventory, authoritative price/fee calculation, and idempotency key de-duplication. |

---

## 3. Post-Migration Verification & Seeding

### Step A: Run Automated RLS Verification Suite
Run `supabase/tests/rls-checks.sql` in the Supabase SQL Editor.
- Simulates `anon`, `Customer A`, `Customer B`, `Rider`, and `Admin`.
- Validates IDOR prevention, data isolation, and status transition rules.
- Automatically rolls back at the end, leaving no test junk in the database.

### Step B: Run Search Engine & Performance Verification Suite
Run `supabase/tests/search-checks.sql` in the Supabase SQL Editor.
- Tests English, Typo/fuzzy matching, native Tamil script, and Thanglish aliases.
- Verifies boundary bounds (1 char rejection, 100+ char safety, SQL injection immunity).
- Automatically rolls back at the end.

### Step C: Seed Thanglish Aliases (Optional / Admin)
Run `supabase/seed-thanglish-aliases.sql` to populate precomputed Thanglish grocery keywords and spelling variants for all products.

### Step D: Seed Admin & Rider Roles
Run `supabase/seed-staging-roles.sql` after substituting your placeholder values:
1. Create your admin user in **Supabase Dashboard &rarr; Authentication &rarr; Users**.
2. Replace `'REPLACE_WITH_ADMIN_EMAIL'` with your admin's email.
3. Replace `'REPLACE_WITH_RIDER_USERNAME'` with the rider username (e.g., `muthukumar`).
4. Execute the script to promote the users.

---

## 4. Rollback Instructions

If you need to roll back the migrations, run the corresponding rollback scripts in **reverse order**:

1. `supabase/rollbacks/20261104110000_rollback_create_place_order_atomic.sql`
2. `supabase/rollbacks/20261102100000_rollback_make_search_products_fast_limit_first.sql`
2. `supabase/rollbacks/20261031100000_rollback_fix_search_path_for_trgm_operators.sql`
3. `supabase/rollbacks/20261030100200_rollback_search_and_performance_tuning.sql`
4. `supabase/rollbacks/20261030100100_rollback_add_orders_updated_at.sql`
5. `supabase/rollbacks/20261030100000_rollback_drop_legacy_open_policies.sql`
6. `supabase/rollbacks/20261029100000_rollback_grant_helper_functions_to_authenticated.sql`
7. `supabase/rollbacks/20261028170600_rollback_storage_security_policies.sql`
8. `supabase/rollbacks/20261028170500_rollback_secure_rpc_functions.sql`
9. `supabase/rollbacks/20261028170400_rollback_revoke_and_enable_rls.sql`
10. `supabase/rollbacks/20261028170300_rollback_audit_log_and_triggers.sql`
11. `supabase/rollbacks/20261028170200_rollback_riders_and_link_auth.sql`
12. `supabase/rollbacks/20261028170100_rollback_roles_and_helpers.sql`

---

## 5. Notes on Client App Impact
Once these migrations are applied to a database, anonymous direct writes to `addresses` and `orders` from client browsers will be rejected by PostgreSQL RLS. The frontend and API routes must be updated in the next phase to authenticate with Supabase Auth session tokens.


---

## 6. Weekly Supabase Backups & Restore Procedure

### Weekly Automated pg_dump Backups
To protect against catastrophic data loss or accidental corruptions, maintain weekly database snapshots with automated 30-day retention.

1. **Environment Variables**:
   Provide the direct Supabase PostgreSQL connection string (Direct connection or Session pooler, e.g. from Supabase Settings -> Database):
   ```bash
   export DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
   ```

2. **Run Backup Script**:
   Using bash:
   ```bash
   ./scripts/db-backup.sh
   ```
   Or using cross-platform Node.js:
   ```bash
   node scripts/db-backup.js
   ```
   Backups are written to `./backups/supabase_backup_YYYYMMDD_HHMMSS.dump` using PostgreSQL custom compressed archive format (`-Fc`).

3. **Automate via Cron Job (Weekly)**:
   Add to server crontab (`crontab -e`):
   ```cron
   # Run every Sunday at 02:00 AM UTC
   0 2 * * 0 cd /path/to/amman-grocery-demo && DATABASE_URL="..." ./scripts/db-backup.sh >> ./backups/cron.log 2>&1
   ```

### Restore verification

Restore into a new, empty disposable database. Confirm the archive source and ensure the same application roles exist before restoring grants. A PostgreSQL archive does not contain Storage object bodies, provider credentials, or project settings. Keep those dependencies in the separate Supabase recovery plan.

```bash
pg_restore --list "${BACKUP_ARCHIVE}"
pg_restore --exit-on-error --single-transaction --no-owner \
  --dbname="${DISPOSABLE_DATABASE_URL}" "${BACKUP_ARCHIVE}"
```

Verify record counts and run the database foundation, role-boundary and dispatch checks against the disposable restore before approving any hosted recovery. Use the same major version of the PostgreSQL client as the source. [PostgreSQL pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
