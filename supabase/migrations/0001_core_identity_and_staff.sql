-- ============================================================================
-- 0001_core_identity_and_staff.sql
-- Core canonical delegate identity, staff RBAC, registration sync tracking,
-- and immutable audit logging for the KRITI Delegate Experience Platform.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 5 canonical roles required by Section 11
CREATE TYPE public.app_role AS ENUM (
  'delegate',
  'hospitality_staff',
  'catering_staff',
  'attendance_staff',
  'admin'
);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Staff accounts (writable only by service_role / Admin Edge Functions)
CREATE TABLE public.staff_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(trim(display_name)) >= 2),
  role public.app_role NOT NULL CHECK (role <> 'delegate'),
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_staff_accounts_updated_at
  BEFORE UPDATE ON public.staff_accounts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Canonical Delegate table (owns internal UUID; never stores private contact PII)
CREATE TABLE public.delegates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_record_id text UNIQUE NOT NULL,
  kriti_delegate_id text UNIQUE NOT NULL,
  full_name text NOT NULL,
  institution text NOT NULL DEFAULT '',
  public_bio text NOT NULL DEFAULT '',
  avatar_style text NOT NULL DEFAULT 'classic',
  registration_status text NOT NULL DEFAULT 'pending',
  payment_status text NOT NULL DEFAULT 'pending',
  is_food_eligible boolean NOT NULL DEFAULT false,
  registered_events jsonb NOT NULL DEFAULT '[]'::jsonb,
  admin_notes text NOT NULL DEFAULT '',
  reconciliation_status text NOT NULL DEFAULT 'ok'
    CHECK (reconciliation_status IN ('ok', 'missing_in_source', 'conflict')),
  source_hash text NOT NULL DEFAULT '',
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_delegates_kriti_id ON public.delegates (kriti_delegate_id);
CREATE INDEX idx_delegates_reconciliation ON public.delegates (reconciliation_status);

CREATE TRIGGER trg_delegates_updated_at
  BEFORE UPDATE ON public.delegates
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Optional authenticated delegate account link (for Delegate role RBAC)
CREATE TABLE public.delegate_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  delegate_id uuid UNIQUE NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Isolated private details (admin-only, never returned on public QR routes)
CREATE TABLE public.delegate_private_details (
  delegate_id uuid PRIMARY KEY REFERENCES public.delegates(id) ON DELETE CASCADE,
  email text,
  phone text,
  extra_private_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Registration sync runs & per-record item diagnostics
CREATE TABLE public.sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiated_by_user_id uuid REFERENCES auth.users(id),
  initiated_by_display_name text NOT NULL,
  source_mode text NOT NULL,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'failed')),
  imported_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  unchanged_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  reconciliation_count integer NOT NULL DEFAULT 0,
  error_summary text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE public.sync_run_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_run_id uuid NOT NULL REFERENCES public.sync_runs(id) ON DELETE CASCADE,
  external_record_id text,
  kriti_delegate_id text,
  delegate_id uuid REFERENCES public.delegates(id) ON DELETE SET NULL,
  outcome text NOT NULL
    CHECK (outcome IN ('imported', 'updated', 'unchanged', 'failed', 'reconciliation')),
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sync_run_items_run ON public.sync_run_items (sync_run_id, outcome);

-- Immutable Audit Logs
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_display_name text NOT NULL,
  action_type text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_action_type ON public.audit_logs (action_type, created_at DESC);

-- ============================================================================
-- Security & Staff Helper Functions (Live DB check, never trusts user_metadata)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_active_staff(p_roles public.app_role[] DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_accounts sa
    WHERE sa.user_id = auth.uid()
      AND sa.is_active = true
      AND (p_roles IS NULL OR sa.role = ANY(p_roles))
  );
$$;

CREATE OR REPLACE FUNCTION public.has_staff_permission(p_perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_accounts sa
    WHERE sa.user_id = auth.uid()
      AND sa.is_active = true
      AND (
        sa.role = 'admin'
        OR COALESCE((sa.permissions ->> p_perm)::boolean, false) = true
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_staff_display_name()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT sa.display_name FROM public.staff_accounts sa WHERE sa.user_id = auth.uid() AND sa.is_active = true LIMIT 1),
    'System'
  );
$$;

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action_type text,
  p_entity_type text,
  p_entity_id text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_actor_display_name text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_name text;
BEGIN
  v_name := COALESCE(p_actor_display_name, public.current_staff_display_name());
  INSERT INTO public.audit_logs (
    actor_user_id, actor_display_name, action_type, entity_type, entity_id, payload
  )
  VALUES (
    auth.uid(), v_name, p_action_type, p_entity_type, p_entity_id, COALESCE(p_payload, '{}'::jsonb)
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

