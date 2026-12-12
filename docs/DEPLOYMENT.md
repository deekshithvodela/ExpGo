# KRITI Delegate Experience Platform — Deployment & Operations Guide

## 1. Architecture & Pre-Deployment Prerequisites
This application deploys as a static PWA frontend (Vercel / Netlify / Cloudflare Pages) backed by **Supabase** (PostgreSQL, Auth, Storage, Edge Functions) and optionally **Google Maps Platform**.

- **HTTPS Is Mandatory:** Production mobile QR camera scanning (`html5-qrcode`) and live KMC campus GPS navigation (`navigator.geolocation`) require **HTTPS**.
- **Sandbox vs. Production:** When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are unset, the app automatically runs in local Sandbox mode (`src/services/sandboxStore.ts`). Setting both variables switches cleanly to live Supabase.

---

## 2. Environment Variables

Copy `.env.example` to `.env` for local staging builds, and set production variables in your hosting dashboard and Supabase Secrets Manager:

| Variable | Scope | Example / Requirement |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Frontend (Public) | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Frontend (Public) | Supabase `anon` public key (safe with RLS enforced) |
| `VITE_GOOGLE_MAPS_API_KEY` | Frontend (Public) | Google Maps JavaScript API key restricted by HTTP referrer (optional; omit to use the built-in MapLibre 3D OSM engine) |
| `VITE_GOOGLE_MAPS_MAP_ID` | Frontend (Public) | Cloud Vector Map ID configured for 67.5° tilt in Google Cloud Console (optional) |
| `VITE_PUBLIC_QR_BASE_URL` | Frontend (Public) | Default public URL prefix before Admin overrides in `platform_settings`, e.g. `https://kritikmc.com` or `https://pass.kritikmc.com` |
| `SUPABASE_URL` | Edge Functions Only | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions Only | **SECRET** — never prefix with `VITE_` or place in frontend code |
| `SUPABASE_ANON_KEY` | Edge Functions Only | Public anon key used by `admin-staff-ops` to validate caller JWTs |
| `REGISTRATION_SOURCE_MODE` | Edge Functions Only | `postgres`, `api`, or `manual_import` |
| `REGISTRATION_DB_URL` | Edge Functions Only | Read-only PostgreSQL connection string (`?sslmode=require`) |
| `REGISTRATION_DB_QUERY` | Edge Functions Only | Explicit column-allowlisted `SELECT` query run inside `BEGIN READ ONLY` |
| `REGISTRATION_API_URL` | Edge Functions Only | Read-only REST endpoint returning registration JSON array |
| `REGISTRATION_API_TOKEN` | Edge Functions Only | Bearer token for `REGISTRATION_API_URL` |

---

## 3. Supabase Database Setup (Apply All 8 Migrations + Seed)

Run every migration in strict numerical order inside `supabase/migrations/` (via Supabase SQL Editor or Supabase CLI `supabase db push`):

1. `0001_core_identity_and_staff.sql` — `delegates`, `delegate_private_details`, `staff_accounts`, `sync_runs`, `audit_logs`
2. `0002_qr_identity_system.sql` — `qr_cards`, `qr_assignment_history`, `assign_qr_card`, `replace_qr_card`, `revoke_qr_card`
3. `0003_food_entitlement_system.sql` — `meal_categories`, `food_redemptions` (IST unique day constraint + `request_id` idempotency + soft-void)
4. `0004_attendance_map_gamification.sql` — `attendance_*`, `map_*`, `gamification_*`, `stamps`, `achievements`, `score_transactions`
5. `0005_rls_and_public_rpcs.sql` — strict zero-anon-table RLS policies & `SECURITY DEFINER` RPCs (`staff_lookup_qr`, `claim_hotspot_clue`, etc.)
6. `0006_sync_lock_rpc.sql` — `acquire_registration_sync_lock()` advisory lock (`pg_try_advisory_lock`)
7. `0007_events_and_hash_config.sql` — `platform_settings` (configurable domain, prefix, hash length/charset), `events`, stamp/event artwork bucket `event-stamp-images`, updated `bulk_generate_qr_cards` and `get_public_delegate_experience`
8. `0008_day_attendance_gamification_oauth.sql` — `gamification_staff` role, `bind_oauth_staff_account()`, `search_unassigned_qr_cards()`, day-wise attendance (`record_day_attendance`), and points/timed leaderboard calculation (`record_gamification_entry`, `get_public_leaderboard`)

After migrations finish, execute `supabase/seed.sql` once to populate default meal windows, KMC campus locations/categories, initial event days, and default starter stamps/leaderboard categories.

---

## 4. Deploy Edge Functions & Secrets

Using the Supabase CLI from the repository root:

```bash
supabase login
supabase link --project-ref <your-project-ref>

# Deploy server-side staff provisioning and registration sync functions
supabase functions deploy sync-delegates
supabase functions deploy admin-staff-ops

# Configure Edge Function secrets (keep out of frontend .env)
supabase secrets set \
  REGISTRATION_SOURCE_MODE=manual_import \
  SUPABASE_URL="https://<your-project-ref>.supabase.co" \
  SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>" \
  SUPABASE_ANON_KEY="<your-anon-key>"
```

If connecting directly to an external Postgres or API registration backend, also set `REGISTRATION_DB_URL` + `REGISTRATION_DB_QUERY` (for `postgres`) or `REGISTRATION_API_URL` + `REGISTRATION_API_TOKEN` (for `api`).

---

## 5. Google OAuth & Initial Admin Bootstrap

Staff panels (`/hospitality/login`, `/food/login`, `/attendance/login`, `/gamification/login`, `/admin/login`) use Google OAuth backed by `staff_accounts` email allowlisting (`bind_oauth_staff_account()`), plus optional email/password fallback.

1. In **Google Cloud Console**, create an OAuth 2.0 Web Client and add Authorized Redirect URI:
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
2. In **Supabase Dashboard → Authentication → Providers → Google**, enable Google and paste your Client ID & Client Secret.
3. In **Supabase Dashboard → Authentication → URL Configuration**, add your production origin (e.g. `https://kritikmc.com/**` or `https://pass.kritikmc.com/**`) to Redirect URLs.
4. **Whitelist the first Admin email in SQL Editor:**
   ```sql
   INSERT INTO public.staff_accounts (email, display_name, role, is_active)
   VALUES ('admin-email@gmail.com', 'KRITI Admin', 'admin', true);
   ```
   When that email signs in via Google at `/admin/login`, `bind_oauth_staff_account()` binds their `auth.uid()` automatically. Unauthorized Google emails are immediately blocked with the **"Email Not Authorised"** screen and never grant access.
5. Sign into `/admin/login` and add Hospitality, Food, Attendance, and Gamification staff emails under **Staff & Audit** (leave password blank for Google OAuth-only logins).

---

## 6. Frontend Build & Hosting (Vercel / Netlify)

1. Run local verification before deploying:
   ```bash
   npm ci
   npm run build:reference
   npm run test
   npm run build
   ```
2. **Vercel / Netlify SPA Rewrites & Security Headers:**
   - Both `vercel.json` and `netlify.toml` rewrite `/* -> /index.html` with `200` so direct QR links (`/<hash>`, `/q/<hash>`, or `/<prefix>/<hash>`) resolve cleanly without 404 errors.
   - Both set `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY` so secret delegate tokens never leak in `Referer` headers.
3. Configure `VITE_*` variables in Vercel/Netlify Project Settings and deploy the root repository (`npm run build`, output directory `dist`).

---

## 7. Pre-Event QR Preparation vs. Same-Day Issuance
- **Before the Event (Recommended for Physical Printing):**
  1. Open `/admin` → **QR Batch & Config**.
  2. Set **Base Domain** (e.g., `https://kritikmc.com` or `https://pass.kritikmc.com`), **Path Prefix** (blank for `/<hash>` or e.g. `q` / `pass`), **Hash Character Length** (`>= 12` recommended, `16` default), and **Charset**, then save (`platform_settings`).
  3. Generate batches (`1–1000` per batch, e.g., `KMC26-MAIN`) covering total registered delegates plus ~15% walk-in buffer.
  4. Filter by batch and status (`Unassigned`) and click **Build Print Sheet** or **Export CSV** for badge printing.
- **On Event Day (Walk-In Overflow or Lost Cards):**
  - Generating an extra batch (`KMC26-DAY1`) goes live **immediately** with **zero redeploy required**. Newly inserted `qr_cards` rows are visible at Hospitality (`search_unassigned_qr_cards`) and resolve live when scanned (`NetworkOnly` RPC calls).

---

## 8. Google Maps Platform & Field Verification
1. If supplying `VITE_GOOGLE_MAPS_API_KEY`, restrict it in Google Cloud Console by **HTTP Referrer** (`https://kritikmc.com/*`, `https://pass.kritikmc.com/*`) and restrict API scope strictly to **Maps JavaScript API**.
2. Walk the Kakatiya Medical College campus over HTTPS following [FIELD_TESTING_MAP.md](./FIELD_TESTING_MAP.md) to verify building entrance pins and test indoor GPS smoothing.
