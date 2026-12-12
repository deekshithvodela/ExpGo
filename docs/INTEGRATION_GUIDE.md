# External Domain, Website Repository & Registration DB Integration Guide

This guide explains how to connect the **KRITI Delegate Experience Platform** cleanly with:
1. Your **existing KRITI main domain / website repository** (for QR URLs such as `https://kritikmc.com/<hash>` or `/pass/<hash>`), and
2. Your **existing KRITI registration database** (read-only synchronization).

For step-by-step hosting commands, see [DEPLOYMENT.md](./DEPLOYMENT.md); for sync column contracts, see [REGISTRATION_SYNC.md](./REGISTRATION_SYNC.md).

---

## 1. How QR Hashes Resolve Across Domains & Prefixes

PostgreSQL stores **only the random CSPRNG `token`** in `public.qr_cards` — never a hard-coded domain string.
- Changing **Base Domain** (`qr_base_domain`) or **Path Prefix** (`qr_path_prefix`) in **Admin → QR Batch & Config** changes the printed QR URLs (`buildQrUrl()`), while previously printed hashes continue resolving cleanly as long as traffic reaches this app.
- The frontend extracts tokens cleanly from any configured URL shape (`/<hash>`, `/q/<hash>`, `/<prefix>/<hash>`):
  - `src/App.tsx` matches `/q/:token`, `/:prefix/:token` (blocking reserved portal namespaces such as `admin`, `hospitality`, `food`, `attendance`, `gamification`), and `/:token`.
  - Both [QrScannerPanel.tsx](../src/components/QrScannerPanel.tsx) and `extractQrToken()` ([qr.ts](../src/utils/qr.ts)) strip any host/prefix cleanly before calling staff RPCs.

---

## 2. Integrating With Your Main Domain Repository (Choose 1 Topology)

### Option A — Dedicated Subdomain (Recommended, Zero Conflict)
Host your main conference website at `https://kritikmc.com` and deploy this repository at **`https://pass.kritikmc.com`** (or `https://app.kritikmc.com`).

- **DNS:** Add a `CNAME` record pointing `pass` → your Vercel/Netlify target.
- **Admin QR Config:** Set `qr_base_domain = https://pass.kritikmc.com`, `qr_path_prefix = ""` (blank). Printed QR links become `https://pass.kritikmc.com/<16-char-hash>`.
- **Benefits:**
  - Zero route collisions with `/about`, `/events`, `/register`, `/schedule`, etc. on `kritikmc.com`.
  - PWA Service Worker (`dist/sw.js`) caches only the pass app and never interferes with your main website.

### Option B — Shared Domain via Prefix + Reverse Proxy (`https://kritikmc.com/q/<hash>` or `/pass/<hash>`)
If all QR codes must sit directly under your main website domain (`https://kritikmc.com`) while another codebase serves the homepage and marketing/registration pages:

1. **Choose a clean prefix** in **Admin → QR Batch & Config**, e.g., `qr_base_domain = https://kritikmc.com`, `qr_path_prefix = q` (or `pass`).
2. **Route only KRITI paths in your primary domain's reverse proxy** (`vercel.json`, `netlify.toml`, Cloudflare Worker, or Nginx) to this app's origin:
   - `/q/*` (or your chosen `/<prefix>/*`)
   - `/hospitality*`, `/food*`, `/catering*`, `/attendance*`, `/gamification*`, `/admin*`
   - `/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/workbox-*.js`
   Example `vercel.json` rules in your **main domain repo** (assuming this app is deployed at `https://pass-origin.vercel.app`):
   ```json
   {
     "rewrites": [
       { "source": "/q/:token*", "destination": "https://pass-origin.vercel.app/q/:token*" },
       { "source": "/hospitality/:path*", "destination": "https://pass-origin.vercel.app/hospitality/:path*" },
       { "source": "/food/:path*", "destination": "https://pass-origin.vercel.app/food/:path*" },
       { "source": "/attendance/:path*", "destination": "https://pass-origin.vercel.app/attendance/:path*" },
       { "source": "/gamification/:path*", "destination": "https://pass-origin.vercel.app/gamification/:path*" },
       { "source": "/admin/:path*", "destination": "https://pass-origin.vercel.app/admin/:path*" },
       { "source": "/assets/:path*", "destination": "https://pass-origin.vercel.app/assets/:path*" }
     ]
   }
   ```
3. **Important Service Worker Guard (`vite.config.ts`):** When co-hosting on a single domain, add your main site's non-KRITI HTML paths (e.g., `/^\/register/`, `/^\/events/`, `/^\/schedule/`) to `workbox.navigateFallbackDenylist` in `vite.config.ts` so the PWA offline fallback does not intercept navigation to your external website pages.

### Option C — KRITI App Owns the Root Domain (`https://kritikmc.com/<hash>`)
Deploy this repository directly on `https://kritikmc.com` with `qr_base_domain = https://kritikmc.com` and `qr_path_prefix = ""`.
- **Constraint:** Avoid single-segment external paths at root, or place link buttons cleanly in the registration site/email pointing delegates directly to staff portals.

---

## 3. Event-Day Hash Lifecycle & Zero-Downtime Operations

1. **Before Event:** Generate and export/print batches in **Admin → QR Batch & Config** (recommended `>= 12` char alphanumeric hashes). Printed cards start as `unassigned` in `public.qr_cards`.
2. **Walk-In / Same-Day Generation:** If badges run out on campus, generate an extra batch in Admin UI. Those rows enter PostgreSQL immediately and appear in **Hospitality → Unassigned Card Inventory** without redeploying the web app.
3. **At Hospitality Desk (`/hospitality`):** Scan the unassigned physical badge (or pick its hash/serial), search the synced delegate by KRITI ID or name, and confirm assignment (`assign_qr_card`). Lost or damaged badges are atomically swapped (`replace_qr_card`), invalidating the old token immediately while keeping points, stamps, meals, and attendance intact.

---

## 4. Connecting the External Registration Database (`sync-delegates`)

The external registration DB is treated as **strictly read-only**:

1. **Option 1 — Direct Read-Only PostgreSQL (`REGISTRATION_SOURCE_MODE=postgres`):**
   - Create a dedicated **SELECT-only** PostgreSQL user in your registration DB.
   - Set `REGISTRATION_DB_URL` and an explicit column-allowlisted `REGISTRATION_DB_QUERY` returning:
     `external_record_id`, `kriti_delegate_id`, `full_name`, `institution`, `registration_status`, `payment_status`, `is_food_eligible`, `registered_events` (and optional `email`, `phone` stored in admin-only `delegate_private_details`).
   - `supabase/functions/sync-delegates` executes the query inside `BEGIN READ ONLY` under single-flight locking (`acquire_registration_sync_lock()`).
2. **Option 2 — Read-Only REST Endpoint (`REGISTRATION_SOURCE_MODE=api`):**
   - Expose a bearer-protected `GET` endpoint in your registration repo returning `{ delegates: [...] }` with the normalized schema above, and set `REGISTRATION_API_URL` + `REGISTRATION_API_TOKEN`.
3. **Option 3 — Air-Gapped Export (`REGISTRATION_SOURCE_MODE=manual_import`):**
   - If your registration DB is behind a private VPC without inbound Edge access, upload JSON/CSV exports directly from **Admin → Sync & Delegates**; SHA-256 `source_hash` diffing skips unchanged rows cleanly without wiping operational history (`missing_in_source` flags vanished records instead of deleting).

