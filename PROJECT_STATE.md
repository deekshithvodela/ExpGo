# Project State

## Project Identity
- **Project name:** KRITI Delegate Experience Platform
- **Purpose:** Standalone delegate experience, QR identity, hospitality, food redemption, attendance, KMC campus map, gamification, and administrative control platform integrated read-only with the external KRITI registration database.
- **Current phase:** Phases 15–28 Completed — KMC Skill Center 3-Floor (`G`, `1F`, `2F`) Translucent 3D Cutaway, Floor Switcher (`[2F / 1F / G]`), Wall-Accurate Hybrid Multi-Floor Dijkstra Routing & Walk Studio Floor Chips
- **Location:** Repository root (`./`)
- **Technology stack:** React 18, Vite 6, TypeScript, Progressive Web App (`vite-plugin-pwa`), Supabase (PostgreSQL, Auth, RLS, RPCs, Edge Functions, Storage), Google Maps Platform (`@vis.gl/react-google-maps`), Vitest.

## Project Goal
Deliver a completely independent, database-driven KRITI Delegate Experience Platform where all operational modules reference the platform's internal delegate UUID mapped 1:1 to the external registration record ID and KRITI delegate ID, without modifying or interfering with the external registration database.

## Current State
- Complete standalone React + Vite + TypeScript + PWA frontend with KDE Plasma Breeze dark UI (`#161616` / `#d83a2f` / `#d3ccbb` / `#747168`), strictly login-isolated portals with Google OAuth primary login + backup email/password + dedicated "Email Not Authorised" flow (`/hospitality/login`, `/food/login`, `/attendance/login`, `/gamification/login`, `/admin/login`), single consolidated Staff Portals card on `/`, static delegate pages (`/:token`, `/q/:token`, `/:prefix/:token`), full-screen `100dvh` 3D Pokémon GO Map Engine (Google Maps Vector 3D `67.5°` + `DirectionsService` when configured, hardware-accelerated MapLibre WebGL `65°` 3D extruded KMC campus + Dijkstra road router in zero-key sandbox) synchronized with `0°` Zoomed-Out Campus Overview, 10 Supabase SQL migrations (`0001`–`0010`), `seed.sql`, and 2 Edge Functions (`sync-delegates`, `admin-staff-ops`).
- `Input/` and `input/` added to `.gitignore`.
- Real OpenStreetMap ODbL + Overture Maps (`Google Open Buildings` + `Microsoft ML Buildings`) + verified Phone Walk Survey (`scripts/kmc_confirmed_trees.json` & `src/data/kmcIndoorVenues.ts`) KMC geometry (`17.9970–18.0044° N, 79.5872–79.5944° E`, 109 routing nodes, 120 edges, 41 roads, 100 buildings including courtyard multipolygons and present-day `KMC Skill Center` with full `G / 1F / 2F` interior partition walls, exact reference-sketch door orientations, Lift enclosed inside Entrance/`Skill Lab`, and `10` collision-checked multi-tiered 3D Ashoka & Neem trees beside Sports Auditorium).
- Multi-Floor Indoor Navigation Engine (`src/data/kmcIndoorVenues.ts`, `src/utils/indoorRouter.ts`, `src/hooks/useCampusNavigation.ts`, `src/components/KmcCampusMap.tsx`, `src/pages/admin/MapAdminTab.tsx`): maps `KMC Skill Center` (`48.8m × 38.5m` true 8-vertex notched polygon) with translucent 3D building shell toggle, extruded interior room walls, segmented floor routes (never crossing solid `2F` wing barriers), compact right-rail `[2F / 1F / G]` floor switcher, top/radar destination grouping, authentic signage cues (`Hut Kitchen & Xerox`, `EXAMINATION HALL - 1`, `LECTURE HALL - 1/3/4`, `LECTURE GALLERY-2`, `Working Lift`, `Emergency Life Support Skill Lab`), and Walk Studio `Floor` quick-chips (`None / G / 1F / 2F / 3F`).
- Flexible QR routing (`/:token`, `/q/:token`, and custom prefix `/:prefix/:token` with reserved-namespace guard in `src/App.tsx`), batch/status inventory filters up to `5000` cards + batch Print Sheet & CSV export in `src/pages/admin/QrAdminTab.tsx`.
- Complete operations docs: [DEPLOYMENT.md](./docs/DEPLOYMENT.md), [INTEGRATION_GUIDE.md](./docs/INTEGRATION_GUIDE.md), [REGISTRATION_SYNC.md](./docs/REGISTRATION_SYNC.md), and [FIELD_TESTING_MAP.md](./docs/FIELD_TESTING_MAP.md).
- Campus Live GPS, Turn Arrow & Tight KMC Geofence (`src/hooks/useCampusNavigation.ts`, `src/components/KmcCampusMap.tsx`, `src/pages/admin/MapAdminTab.tsx`): dual-stream GPS acquisition (instant warm OS Fused seed + parallel `enableHighAccuracy: false` balanced watch + continuous `enableHighAccuracy: true` GNSS watch without cold-resetting on timeouts) protected by a `150m` campus precision gate (`±2000m` cell-tower/Approximate fixes trigger `gps_coarse_approximate` instead of false `"On KMC Campus"`, with cross-browser `Chrome`/`Safari`/`Brave` `location-permission-prompt` offering **Enable** + **No thanks** Basic Mode), **`Set Spot`** indoor building anchor override (`manual_anchor` mode when roofs block satellites), acquisition elapsed timer (`gpsAcquiringSeconds`), full campus bounds (`17.9958–18.0052° N, 79.5862–79.5954° E`), non-freezing `filterGpsSample`, O(1) `avatarMarkerRef` + ground-aligned Google Maps-style turn arrow & `56°` cone (`headingMarkerRef` / `overview-heading-cone` driven by `DeviceOrientationEvent` + movement bearing), first-lock auto-center + Follow-Me toggle, live Studio telemetry chip (`studio-gps-telemetry`), off-campus Gate Preview banner (`geofence-status-banner`) with **"Open Maps to KMC"** (`open-maps-to-kmc-btn`), and bottom-right radar pill (`pogo-radar-trigger-btn`).
- Mobile-first UX (`src/pages/admin/AdminDashboardPage.tsx`, `src/styles/theme.css`): desktop keeps left sticky sidebar untouched, while mobile (`<= 820px`) renders a vertical KDE card launcher (`mobile-admin-launcher`) with a **`← All Dashboards`** back button (`mobile-admin-back-btn`).
- Robust Walk Mode & Full-View Map Studio (`src/pages/admin/MapAdminTab.tsx`, `src/components/KmcCampusMap.tsx`, `src/hooks/useCampusNavigation.ts`, `src/services/surveyStorage.ts`, `src/services/surveyBundle.ts`, `src/components/HdCameraModal.tsx`): full-viewport `.pogo-fullscreen` studio canvas on mobile (`<= 820px`) & expandable desktop canvas defaulting into `3D Nav` with compact symbol-only HUD/Studio icon buttons (`aria-label` + `title`), `1×4` & `1×5` Walk drawer controls, single-scroll `.pogo-studio-sheet`, accuracy-gated (`<= 65m` & `<= 12s`) warm GPS cache reuse + `Loader2` locating spinner + `3.5s`/`2.5s` progressive fallback, `450ms` duplicate-pin tap guard, strict GPS-only `Drop GPS Pin`, optional empty tag `""` (`Tag: None`), decoupled camera recenter vs zoom/pan, `ResizeObserver`, and exact 1:1 coordinate dot pin anchoring (`unprojectPercentToLatLng` / `projectLatLngToPercent`).
- Rotatable & Admin-Visible Stamp Claim Codes (`supabase/migrations/0009_stamp_claim_codes.sql`, `0010_visible_stamp_codes_and_hardening.sql`, `src/pages/admin/EventsStampsAdminTab.tsx`, `src/pages/public/DelegateExperiencePage.tsx`): admin-only `public.stamp_secrets` table (`RLS` admin-only) storing `claim_code_hash`, `code_hint`, and admin-visible/copyable `claim_code_plain`, plus `rotate_stamp_claim_code` & `claim_stamp_by_code` RPCs, Stamps Catalog rotate/random/copy/clear UI, and Delegate Card stamp code redemption box.
- Responsive Mobile Topbar (`src/components/StaffShell.tsx`, `src/styles/theme.css`): `360px` badge spacing without overlap.
- GitHub Pages subpath deployment (`VITE_BASE_PATH=/ExpGo/`, `npm run build:gh-pages` + `dist/404.html`, `<BrowserRouter basename>`, base-aware asset URLs, Workbox `.mjs` WebGL worker & placeholder SVG offline precaching, and `.github/workflows/deploy-gh-pages.yml`).
- Static/unit test suite (`npm run test`), reference index (`npm run build:reference`), production TypeScript/Vite PWA build (`npm run build`), and Playwright E2E verification (`node tests/e2e/smoke.mjs`) passed.
- External inputs still pending from user before live environment wiring: (1) Existing KRITI registration DB connection/schema/export, (2) Live Supabase project URL/keys + Google OAuth client config, (3) Restricted Google Maps JS API key + Cloud Vector `mapId`, (4) Real stamp & event artwork (placeholders active).

## Architecture
- **External Registration DB (Read-Only):** Synced via server-side adapter (`supabase/functions/sync-delegates`) with single-flight locking (`pg_try_advisory_lock`) and reconciliation flagging (`missing_in_source` — never auto-deleted).
- **Canonical Identity:** `delegates.id` (`uuid`) linked to `external_record_id` and `kriti_delegate_id`.
- **Public Access (`/q/:token`):** Zero direct `anon` table access; read-only `SECURITY DEFINER` RPCs with strict non-PII allowlists and `Referrer-Policy: no-referrer`.
- **Atomic Operations:** QR card assignment/replacement, `Asia/Kolkata` food redemption + `request_id` idempotency + audited soft-void corrections, attendance uniqueness, and server-side gamification awards all execute in PostgreSQL RPCs.

## Core Decisions
- **Decision:** Separate `delegates` (public/eligibility fields) from `delegate_private_details` (`admin`-only) and enforce zero direct `anon`/`delegate` table reads.
  - **Reason:** Prevents PostgREST enumeration and PII leaks on `/q/:token`.
  - **Status:** Active
- **Decision:** Use Workbox `NetworkOnly` for all Supabase `/rest/v1/`, `/rpc/`, `/functions/v1/`, `/auth/v1/` routes and block offline food redemption.
  - **Reason:** Ensures atomic server confirmation and prevents stale `NOT REDEEMED` reads.
  - **Status:** Active
- **Decision:** Soft-void food redemptions (`status = 'voided'`) with partial unique index `WHERE status = 'redeemed'` instead of deleting rows.
  - **Reason:** Preserves auditability for redemption corrections while allowing legitimate re-issuance.
  - **Status:** Active

## Constraints
- Never modify, migrate, or write to the external KRITI registration database.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or registration DB credentials in frontend `VITE_*` variables or `dist/`.
- Never invent Kakatiya Medical College coordinates; verify via Google Maps Platform and keep locations admin-configurable in DB.
- Never run unrequested mutating Git commands.

## Preserve / Do Not Touch
- Existing external KRITI registration database (strictly external/read-only).
- `implementation_plan.md` historical phases (sequential append only).

## Completed
- Architecture and loophole-hardened implementation plan approved (`implementation_plan.md`).

## In Progress
- Scaffolding project core, Supabase migrations/RPCs/Edge Functions, frontend applications, and automated test suite.

## Open Issues
- **External Registration Schema:** Exact source table/column names pending user-supplied DB connection or export. Impact: Sync adapter uses a clean configurable mapping layer until verified. Status: Waiting on user input.
- **Map Reference Files & API Keys:** `kmc map outline.psd`, `Screenshot_20261206_193150_Sketchbook.jpg`, Supabase keys, and Google Maps API key pending. Status: Waiting on user input.

## Dependencies / External Systems
- Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- Google Maps Platform (Maps JavaScript API)
- Existing KRITI Registration Database (External read-only source)

## Verification Status
- Reference Index (`npm run build:reference`): PASS (`docs/PROJECT_REFERENCE.md`: `38` TS/TSX, `10` SQL files).
- Unit, Privacy & Static Integrity Tests (`npm run test`): PASS (`5` files, `30` passed: `sqlMigrations.test.ts`, `surveyBundle.test.ts`, `campusRouter.test.ts`, `qr.test.ts`, `securityAndComponents.test.tsx`).
- Dependency Audit (`npm audit --omit=dev`): PASS (`0` production vulnerabilities verified prior in Phase 19).
- Production Build (`npm run build` & `npm run build:gh-pages`): PASS (`tsc -b && vite build`, `/ExpGo/` bundle + `dist/404.html`).
- Playwright E2E (`node tests/e2e/smoke.mjs`): PASS (`360x800` & `1280x800`, Skill Center `[2F / 1F / G]` floor switcher + hybrid multi-floor routing + signage cue, indoor GNSS-hang Fused `±28m` recovery, `Set Spot` manual indoor anchor, Google Maps direction cone + live GPS tracking, `±2000m` coarse prompt + `"No thanks"` Basic Map fallback, zero oversized accuracy circle, fast GPS pin drop, single-scroll Walk sheet, `0px` mobile overflow).
- Live Supabase RPC Concurrency & External Registration Sync E2E: NOT RUN (awaiting live Supabase & registration DB credentials).
- Physical Campus HTTPS Walk Test: Pending on-campus mobile execution per `docs/FIELD_TESTING_MAP.md`.

## Next Direction
Complete database migrations, Edge Functions, all 8 frontend modules, reference index generation, unit/integration tests, and Playwright UI checks; then connect live credentials and inspect the registration DB & map files upon user supply.
