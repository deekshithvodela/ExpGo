# KRITI Delegate Experience Platform

Standalone Progressive Web App and Supabase backend for the KRITI medical festival at **Kakatiya Medical College, Warangal, Telangana, India**.

## Modules
- **Public Delegate Experience (`/q/:token`):** Pokémon-inspired Trainer Pass, interactive KMC Campus Map (Google Maps Platform satellite view), stamp case, achievements, clue hunts, and leaderboards.
- **Hospitality Desk (`/hospitality`):** Camera/manual QR scanner, imported delegate lookup, card assignment, atomic card replacement, and revocation.
- **Catering Desk (`/catering`):** Server-resolved `Asia/Kolkata` event date, persistent meal selection, counter selection, one-tap atomic `REDEEM`, instant `ALREADY REDEEMED` timestamp + staff display name, and offline protection.
- **Attendance & Gamification Desks (`/attendance`, `/gamification-desk`):** Activity check-ins with duplicate rules and staff-authorized point/stamp awards.
- **Admin Control Centre (`/admin`):** Registration sync & reconciliation, QR bulk generation/printing, food & counter management + audited corrections, attendance config, KMC map coordinate picker & icon upload, gamification configuration, and staff RBAC + audit logs.

## Quick Commands
- `npm install`
- `npm run dev`
- `npm run test`
- `npm run build`
- `npm run build:reference`

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/REGISTRATION_SYNC.md](docs/REGISTRATION_SYNC.md).

