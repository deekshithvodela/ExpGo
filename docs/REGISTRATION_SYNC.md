# Registration Database Integration & Synchronization Guide

## Separation Principle
- **External Registration DB:** Strictly read-only source of truth for registration status, payment confirmation, and event registrations. Never modified or migrated by this platform.
- **New Platform DB:** Owns canonical `delegates.id` (`uuid`), mapped 1:1 to `external_record_id` (source primary key) and `kriti_delegate_id`.

## Discovery Checklist (Complete Before Live Sync)
Before enabling `REGISTRATION_SOURCE_MODE=postgres` or `api`, inspect the existing registration database and record:
1. Database provider & network path (`postgres`, read-only `api` endpoint—recommended if source DB is MySQL/private VPC, or `manual_import` CSV/JSON export).
2. Source delegate table primary key -> map to `external_record_id`.
3. Source KRITI delegate identifier column -> map to `kriti_delegate_id`.
4. Name, college/institution, registration status, payment status, and registered events relationship -> map via `REGISTRATION_DB_QUERY` (explicit column allowlist; do not select unneeded sensitive PII).

See [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md) and [DEPLOYMENT.md](./DEPLOYMENT.md) for hosting topologies and Supabase CLI setup.

## Synchronization Behavior
- Runs exclusively server-side inside `supabase/functions/sync-delegates` with `acquire_registration_sync_lock()`.
- Uses `source_hash` (SHA-256) to skip unchanged rows (`unchanged`).
- Updates registration/payment/events on modified rows without touching `qr_cards`, `food_redemptions`, `attendance_records`, or gamification history.
- Flags vanished source records as `reconciliation_status = 'missing_in_source'` rather than deleting operational history.
- Supports `manual_import` (CSV/JSON parsed into normalized payload and sent to `sync-delegates`) if direct network connectivity to the registration DB is restricted.

