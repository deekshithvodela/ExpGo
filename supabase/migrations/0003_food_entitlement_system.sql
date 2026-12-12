-- ============================================================================
-- 0003_food_entitlement_system.sql
-- Configurable event days, meal categories, food counters, eligibility rules,
-- atomic Asia/Kolkata redemption with idempotency & audited soft-void fixes.
-- ============================================================================

CREATE TABLE public.event_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date date UNIQUE NOT NULL,
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.meal_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.food_counters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  location_label text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.delegate_food_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  event_date date,
  meal_category_id uuid REFERENCES public.meal_categories(id) ON DELETE CASCADE,
  is_eligible boolean NOT NULL,
  reason text NOT NULL DEFAULT '',
  updated_by_display_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_food_overrides_delegate ON public.delegate_food_overrides (delegate_id);

CREATE TABLE public.food_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE RESTRICT,
  event_date date NOT NULL,
  meal_category_id uuid NOT NULL REFERENCES public.meal_categories(id) ON DELETE RESTRICT,
  counter_id uuid REFERENCES public.food_counters(id) ON DELETE SET NULL,
  counter_name text NOT NULL DEFAULT 'Main Counter',
  status text NOT NULL DEFAULT 'redeemed' CHECK (status IN ('redeemed', 'voided')),
  request_id uuid UNIQUE,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  redeemed_by_staff_id uuid REFERENCES auth.users(id),
  redeemed_by_display_name text NOT NULL,
  voided_at timestamptz,
  voided_by_staff_id uuid REFERENCES auth.users(id),
  voided_by_display_name text,
  void_reason text
);

-- Enforce strict uniqueness of active redemptions for (delegate_id, event_date, meal_category_id)
CREATE UNIQUE INDEX idx_food_redemption_active
  ON public.food_redemptions (delegate_id, event_date, meal_category_id)
  WHERE status = 'redeemed';

CREATE INDEX idx_food_redemptions_date_meal
  ON public.food_redemptions (event_date, meal_category_id, redeemed_at DESC);

-- Helper: resolve effective eligibility for a delegate on a given date & meal
CREATE OR REPLACE FUNCTION public.resolve_delegate_food_eligibility(
  p_delegate_id uuid,
  p_event_date date,
  p_meal_category_id uuid
)
RETURNS TABLE(eligible boolean, reason text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_delegate public.delegates%ROWTYPE;
  v_override public.delegate_food_overrides%ROWTYPE;
BEGIN
  SELECT * INTO v_delegate FROM public.delegates WHERE id = p_delegate_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Delegate not found';
    RETURN;
  END IF;

  -- Check most specific override first (date + meal > date only > meal only > global)
  SELECT * INTO v_override
  FROM public.delegate_food_overrides o
  WHERE o.delegate_id = p_delegate_id
    AND (o.event_date IS NULL OR o.event_date = p_event_date)
    AND (o.meal_category_id IS NULL OR o.meal_category_id = p_meal_category_id)
  ORDER BY
    (o.event_date IS NOT NULL) DESC,
    (o.meal_category_id IS NOT NULL) DESC,
    o.updated_at DESC
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_override.is_eligible,
      CASE WHEN v_override.is_eligible THEN 'Eligible (admin override)' ELSE COALESCE(NULLIF(v_override.reason, ''), 'Excluded by admin override') END;
    RETURN;
  END IF;

  IF v_delegate.is_food_eligible THEN
    RETURN QUERY SELECT true, 'Eligible';
  ELSE
    RETURN QUERY SELECT false, format('Ineligible (reg: %s, payment: %s)', v_delegate.registration_status, v_delegate.payment_status);
  END IF;
END;
$$;

-- Catering session context (Asia/Kolkata server date)
CREATE OR REPLACE FUNCTION public.get_catering_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_day public.event_days%ROWTYPE;
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'catering_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: catering or admin access required';
  END IF;

  SELECT * INTO v_day FROM public.event_days WHERE event_date = v_today AND is_active = true;

  RETURN jsonb_build_object(
    'event_date', v_today,
    'active_event_day', CASE WHEN FOUND THEN jsonb_build_object('id', v_day.id, 'label', v_day.label, 'event_date', v_day.event_date) ELSE NULL END,
    'meals', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', m.id, 'slug', m.slug, 'label', m.label) ORDER BY m.sort_order, m.label)
      FROM public.meal_categories m
      WHERE m.is_active = true
    ), '[]'::jsonb),
    'counters', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'location_label', c.location_label) ORDER BY c.name)
      FROM public.food_counters c
      WHERE c.is_active = true
    ), '[]'::jsonb)
  );
END;
$$;

-- Check entitlement without redeeming
CREATE OR REPLACE FUNCTION public.check_food_entitlement(
  p_token text,
  p_meal_category_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_day public.event_days%ROWTYPE;
  v_meal public.meal_categories%ROWTYPE;
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_redemption public.food_redemptions%ROWTYPE;
  v_elig RECORD;
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'catering_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: catering or admin access required';
  END IF;

  SELECT * INTO v_day FROM public.event_days WHERE event_date = v_today AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'NO_ACTIVE_EVENT_DAY', 'event_date', v_today);
  END IF;

  SELECT * INTO v_meal FROM public.meal_categories WHERE id = p_meal_category_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'MEAL_INACTIVE', 'event_date', v_today);
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'CARD_NOT_FOUND', 'event_date', v_today);
  END IF;
  IF v_card.status = 'unassigned' THEN
    RETURN jsonb_build_object('status', 'CARD_UNASSIGNED', 'event_date', v_today);
  END IF;
  IF v_card.status = 'revoked' THEN
    RETURN jsonb_build_object('status', 'CARD_REVOKED', 'event_date', v_today);
  END IF;
  IF v_card.status = 'replaced' THEN
    RETURN jsonb_build_object('status', 'CARD_REPLACED', 'event_date', v_today);
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;

  SELECT * INTO v_redemption
  FROM public.food_redemptions
  WHERE delegate_id = v_delegate.id
    AND event_date = v_today
    AND meal_category_id = p_meal_category_id
    AND status = 'redeemed';

  IF FOUND THEN
    -- Return ONLY redeeming account display name (never email or user_id)
    RETURN jsonb_build_object(
      'status', 'ALREADY_REDEEMED',
      'event_date', v_today,
      'event_day_label', v_day.label,
      'meal_label', v_meal.label,
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id,
      'institution', v_delegate.institution,
      'redeemed_at', v_redemption.redeemed_at,
      'redeemed_by_display_name', v_redemption.redeemed_by_display_name,
      'counter_name', v_redemption.counter_name
    );
  END IF;

  SELECT * INTO v_elig FROM public.resolve_delegate_food_eligibility(v_delegate.id, v_today, p_meal_category_id);
  IF NOT v_elig.eligible THEN
    RETURN jsonb_build_object(
      'status', 'NOT_ELIGIBLE',
      'reason', v_elig.reason,
      'event_date', v_today,
      'event_day_label', v_day.label,
      'meal_label', v_meal.label,
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'NOT_REDEEMED',
    'event_date', v_today,
    'event_day_label', v_day.label,
    'meal_label', v_meal.label,
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'institution', v_delegate.institution
  );
END;
$$;

-- Atomic Food Redemption RPC (concurrency-safe & idempotent)
CREATE OR REPLACE FUNCTION public.redeem_food_entitlement(
  p_token text,
  p_meal_category_id uuid,
  p_counter_id uuid DEFAULT NULL,
  p_request_id uuid DEFAULT gen_random_uuid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_day public.event_days%ROWTYPE;
  v_meal public.meal_categories%ROWTYPE;
  v_counter_name text := 'Main Counter';
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_elig RECORD;
  v_inserted public.food_redemptions%ROWTYPE;
  v_existing public.food_redemptions%ROWTYPE;
  v_staff_name text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'catering_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: catering or admin access required';
  END IF;

  -- Check idempotent retry first
  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.food_redemptions WHERE request_id = p_request_id AND status = 'redeemed';
    IF FOUND THEN
      SELECT * INTO v_delegate FROM public.delegates WHERE id = v_existing.delegate_id;
      SELECT * INTO v_meal FROM public.meal_categories WHERE id = v_existing.meal_category_id;
      RETURN jsonb_build_object(
        'status', 'CONFIRMED_RETRY',
        'event_date', v_existing.event_date,
        'meal_label', v_meal.label,
        'delegate_name', v_delegate.full_name,
        'kriti_delegate_id', v_delegate.kriti_delegate_id,
        'redeemed_at', v_existing.redeemed_at,
        'redeemed_by_display_name', v_existing.redeemed_by_display_name,
        'counter_name', v_existing.counter_name
      );
    END IF;
  END IF;

  SELECT * INTO v_day FROM public.event_days WHERE event_date = v_today AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'NO_ACTIVE_EVENT_DAY', 'event_date', v_today);
  END IF;

  SELECT * INTO v_meal FROM public.meal_categories WHERE id = p_meal_category_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'MEAL_INACTIVE', 'event_date', v_today);
  END IF;

  IF p_counter_id IS NOT NULL THEN
    SELECT name INTO v_counter_name FROM public.food_counters WHERE id = p_counter_id AND is_active = true;
    IF NOT FOUND THEN
      v_counter_name := 'Main Counter';
    END IF;
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'CARD_NOT_FOUND', 'event_date', v_today);
  END IF;
  IF v_card.status <> 'active' THEN
    RETURN jsonb_build_object('status', format('CARD_%s', upper(v_card.status)), 'event_date', v_today);
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;

  SELECT * INTO v_elig FROM public.resolve_delegate_food_eligibility(v_delegate.id, v_today, p_meal_category_id);
  IF NOT v_elig.eligible THEN
    RETURN jsonb_build_object(
      'status', 'NOT_ELIGIBLE',
      'reason', v_elig.reason,
      'event_date', v_today,
      'meal_label', v_meal.label,
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id
    );
  END IF;

  -- Atomic insert guarded by partial unique index idx_food_redemption_active
  INSERT INTO public.food_redemptions (
    delegate_id, event_date, meal_category_id, counter_id, counter_name,
    request_id, redeemed_by_staff_id, redeemed_by_display_name
  )
  VALUES (
    v_delegate.id, v_today, p_meal_category_id, p_counter_id, v_counter_name,
    p_request_id, auth.uid(), v_staff_name
  )
  ON CONFLICT (delegate_id, event_date, meal_category_id) WHERE (status = 'redeemed')
  DO NOTHING
  RETURNING * INTO v_inserted;

  IF v_inserted.id IS NOT NULL THEN
    PERFORM public.write_audit_log(
      'FOOD_REDEEM',
      'food_redemption',
      v_inserted.id::text,
      jsonb_build_object(
        'delegate_id', v_delegate.id,
        'kriti_delegate_id', v_delegate.kriti_delegate_id,
        'event_date', v_today,
        'meal', v_meal.label,
        'counter', v_counter_name
      ),
      v_staff_name
    );

    RETURN jsonb_build_object(
      'status', 'REDEEMED',
      'event_date', v_today,
      'event_day_label', v_day.label,
      'meal_label', v_meal.label,
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id,
      'redeemed_at', v_inserted.redeemed_at,
      'redeemed_by_display_name', v_inserted.redeemed_by_display_name,
      'counter_name', v_inserted.counter_name
    );
  END IF;

  -- Concurrent or duplicate redemption hit: fetch authoritative existing record
  SELECT * INTO v_existing
  FROM public.food_redemptions
  WHERE delegate_id = v_delegate.id
    AND event_date = v_today
    AND meal_category_id = p_meal_category_id
    AND status = 'redeemed';

  RETURN jsonb_build_object(
    'status', 'ALREADY_REDEEMED',
    'event_date', v_today,
    'event_day_label', v_day.label,
    'meal_label', v_meal.label,
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'redeemed_at', v_existing.redeemed_at,
    'redeemed_by_display_name', v_existing.redeemed_by_display_name,
    'counter_name', v_existing.counter_name
  );
END;
$$;

-- Admin-only soft-void redemption correction (never deletes; fully audited)
CREATE OR REPLACE FUNCTION public.correct_food_redemption(
  p_redemption_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.food_redemptions%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;
  IF NULLIF(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Correction reason is required';
  END IF;

  UPDATE public.food_redemptions
  SET status = 'voided',
      voided_at = now(),
      voided_by_staff_id = auth.uid(),
      voided_by_display_name = v_actor,
      void_reason = trim(p_reason)
  WHERE id = p_redemption_id AND status = 'redeemed'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Active redemption not found');
  END IF;

  PERFORM public.write_audit_log(
    'FOOD_REDEMPTION_CORRECTION',
    'food_redemption',
    v_row.id::text,
    jsonb_build_object('delegate_id', v_row.delegate_id, 'event_date', v_row.event_date, 'reason', trim(p_reason)),
    v_actor
  );

  RETURN jsonb_build_object('ok', true, 'redemption_id', v_row.id);
END;
$$;

