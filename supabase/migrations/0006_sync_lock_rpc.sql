-- ============================================================================
-- 0006_sync_lock_rpc.sql
-- Advisory lock helpers preventing concurrent registration database syncs.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.acquire_registration_sync_lock()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Deterministic 64-bit lock ID for KRITI registration sync
  SELECT pg_try_advisory_lock(847291045123456);
$$;

CREATE OR REPLACE FUNCTION public.release_registration_sync_lock()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT pg_advisory_unlock(847291045123456);
$$;

