-- ============================================================================
-- 0004_attendance_map_gamification.sql
-- Attendance configuration & staff authorizations, KMC Campus Map locations &
-- hotspots, and database-driven gamification (stamps, achievements, leaderboards).
-- ============================================================================

-- -------------------------
-- 1. Attendance System
-- -------------------------
CREATE TABLE public.attendance_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.attendance_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.attendance_categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  uniqueness_rule text NOT NULL DEFAULT 'once_ever'
    CHECK (uniqueness_rule IN ('once_ever', 'once_per_day', 'multiple_allowed')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.attendance_staff_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES public.attendance_activities(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.attendance_categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (activity_id IS NOT NULL OR category_id IS NOT NULL)
);

CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE RESTRICT,
  activity_id uuid NOT NULL REFERENCES public.attendance_activities(id) ON DELETE RESTRICT,
  uniqueness_rule text NOT NULL,
  recorded_date_ist date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  recorded_by_staff_id uuid REFERENCES auth.users(id),
  recorded_by_display_name text NOT NULL
);

CREATE UNIQUE INDEX idx_attendance_once_ever
  ON public.attendance_records (delegate_id, activity_id)
  WHERE uniqueness_rule = 'once_ever';

CREATE UNIQUE INDEX idx_attendance_once_per_day
  ON public.attendance_records (delegate_id, activity_id, recorded_date_ist)
  WHERE uniqueness_rule = 'once_per_day';

CREATE INDEX idx_attendance_records_activity ON public.attendance_records (activity_id, recorded_at DESC);

CREATE OR REPLACE FUNCTION public.record_attendance(
  p_token text,
  p_activity_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_activity public.attendance_activities%ROWTYPE;
  v_authorized boolean := false;
  v_inserted public.attendance_records%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'attendance_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: attendance or admin access required';
  END IF;

  SELECT * INTO v_activity FROM public.attendance_activities WHERE id = p_activity_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ACTIVITY_INACTIVE', 'message', 'Activity not found or inactive');
  END IF;

  IF public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    v_authorized := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.attendance_staff_authorizations a
      WHERE a.staff_user_id = auth.uid()
        AND (a.activity_id = v_activity.id OR a.category_id = v_activity.category_id)
    ) INTO v_authorized;
  END IF;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('ok', false, 'code', 'STAFF_NOT_AUTHORIZED', 'message', 'Staff account is not authorized for this activity');
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND OR v_card.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_INVALID', 'message', 'QR card is missing or not active');
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;

  IF v_activity.uniqueness_rule = 'once_ever' THEN
    INSERT INTO public.attendance_records (delegate_id, activity_id, uniqueness_rule, recorded_date_ist, recorded_by_staff_id, recorded_by_display_name)
    VALUES (v_delegate.id, v_activity.id, 'once_ever', v_today, auth.uid(), v_actor)
    ON CONFLICT (delegate_id, activity_id) WHERE (uniqueness_rule = 'once_ever') DO NOTHING
    RETURNING * INTO v_inserted;
  ELSIF v_activity.uniqueness_rule = 'once_per_day' THEN
    INSERT INTO public.attendance_records (delegate_id, activity_id, uniqueness_rule, recorded_date_ist, recorded_by_staff_id, recorded_by_display_name)
    VALUES (v_delegate.id, v_activity.id, 'once_per_day', v_today, auth.uid(), v_actor)
    ON CONFLICT (delegate_id, activity_id, recorded_date_ist) WHERE (uniqueness_rule = 'once_per_day') DO NOTHING
    RETURNING * INTO v_inserted;
  ELSE
    INSERT INTO public.attendance_records (delegate_id, activity_id, uniqueness_rule, recorded_date_ist, recorded_by_staff_id, recorded_by_display_name)
    VALUES (v_delegate.id, v_activity.id, 'multiple_allowed', v_today, auth.uid(), v_actor)
    RETURNING * INTO v_inserted;
  END IF;

  IF v_inserted.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'DUPLICATE_ATTENDANCE',
      'message', format('Attendance already recorded for %s (%s)', v_delegate.full_name, v_activity.uniqueness_rule),
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id
    );
  END IF;

  PERFORM public.write_audit_log(
    'ATTENDANCE_RECORD',
    'attendance_record',
    v_inserted.id::text,
    jsonb_build_object('delegate_id', v_delegate.id, 'activity_id', v_activity.id, 'activity_name', v_activity.name),
    v_actor
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'RECORDED',
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'activity_name', v_activity.name,
    'recorded_at', v_inserted.recorded_at
  );
END;
$$;

-- -------------------------
-- 2. KMC Campus Map System
-- -------------------------
CREATE TABLE public.map_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  label text NOT NULL,
  color_hex text NOT NULL DEFAULT '#38bdf8',
  default_icon_key text NOT NULL DEFAULT 'pin',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.map_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.map_categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  schedule_info text NOT NULL DEFAULT '',
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  custom_icon_url text,
  is_hotspot boolean NOT NULL DEFAULT false,
  hotspot_badge_text text NOT NULL DEFAULT '',
  is_verified_coordinate boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_map_locations_updated_at
  BEFORE UPDATE ON public.map_locations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Storage bucket for custom map icons (PNG/WEBP/JPG only, no SVG XSS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'map-icons',
  'map-icons',
  true,
  1048576,
  ARRAY['image/png', 'image/webp', 'image/jpeg']
)
ON CONFLICT (id) DO NOTHING;

-- -------------------------
-- 3. Gamification System
-- -------------------------
CREATE TABLE public.leaderboard_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  label text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon_key text NOT NULL DEFAULT 'badge',
  rarity text NOT NULL DEFAULT 'common' CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon_key text NOT NULL DEFAULT 'trophy',
  bonus_points integer NOT NULL DEFAULT 0,
  rule_type text NOT NULL DEFAULT 'manual'
    CHECK (rule_type IN ('manual', 'min_points', 'min_stamps', 'required_stamps')),
  rule_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.gamification_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  leaderboard_category_id uuid NOT NULL REFERENCES public.leaderboard_categories(id) ON DELETE RESTRICT,
  stamp_id uuid REFERENCES public.stamps(id) ON DELETE SET NULL,
  map_location_id uuid REFERENCES public.map_locations(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  activity_type text NOT NULL DEFAULT 'game_stall'
    CHECK (activity_type IN ('game_stall', 'treasure_hunt', 'hotspot', 'workshop_bonus', 'other')),
  points integer NOT NULL DEFAULT 10 CHECK (points >= 0),
  repeatability text NOT NULL DEFAULT 'once'
    CHECK (repeatability IN ('once', 'once_per_day', 'unlimited')),
  issuance_mode text NOT NULL DEFAULT 'staff_scan'
    CHECK (issuance_mode IN ('staff_scan', 'clue_code')),
  clue_secret_hash text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.score_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE RESTRICT,
  leaderboard_category_id uuid NOT NULL REFERENCES public.leaderboard_categories(id) ON DELETE RESTRICT,
  activity_id uuid REFERENCES public.gamification_activities(id) ON DELETE SET NULL,
  points integer NOT NULL,
  transaction_type text NOT NULL CHECK (transaction_type IN ('activity_award', 'achievement_bonus', 'admin_adjustment')),
  repeat_guard_key text,
  recorded_date_ist date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
  reason text NOT NULL DEFAULT '',
  awarded_by_staff_id uuid REFERENCES auth.users(id),
  awarded_by_display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_score_tx_repeat_guard
  ON public.score_transactions (delegate_id, activity_id, repeat_guard_key)
  WHERE repeat_guard_key IS NOT NULL;

CREATE INDEX idx_score_tx_delegate ON public.score_transactions (delegate_id, created_at DESC);
CREATE INDEX idx_score_tx_category ON public.score_transactions (leaderboard_category_id, delegate_id);

CREATE TABLE public.delegate_stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE RESTRICT,
  stamp_id uuid NOT NULL REFERENCES public.stamps(id) ON DELETE RESTRICT,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  awarded_by_display_name text NOT NULL,
  UNIQUE (delegate_id, stamp_id)
);

CREATE TABLE public.delegate_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE RESTRICT,
  achievement_id uuid NOT NULL REFERENCES public.achievements(id) ON DELETE RESTRICT,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (delegate_id, achievement_id)
);

-- Evaluate automatic achievements inside current DB transaction
CREATE OR REPLACE FUNCTION public.evaluate_delegate_achievements(p_delegate_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_points integer := 0;
  v_stamp_count integer := 0;
  v_ach public.achievements%ROWTYPE;
  v_req_stamps text[];
  v_unlocked text[] := ARRAY[]::text[];
  v_inserted_id uuid;
  v_default_cat uuid;
BEGIN
  SELECT COALESCE(SUM(points), 0) INTO v_total_points FROM public.score_transactions WHERE delegate_id = p_delegate_id;
  SELECT COUNT(*) INTO v_stamp_count FROM public.delegate_stamps WHERE delegate_id = p_delegate_id;
  SELECT id INTO v_default_cat FROM public.leaderboard_categories WHERE is_active = true ORDER BY sort_order LIMIT 1;

  FOR v_ach IN
    SELECT * FROM public.achievements WHERE is_active = true AND rule_type <> 'manual'
  LOOP
    IF EXISTS (SELECT 1 FROM public.delegate_achievements WHERE delegate_id = p_delegate_id AND achievement_id = v_ach.id) THEN
      CONTINUE;
    END IF;

    IF v_ach.rule_type = 'min_points' AND v_total_points >= COALESCE((v_ach.rule_config ->> 'min_points')::integer, 999999) THEN
      INSERT INTO public.delegate_achievements (delegate_id, achievement_id) VALUES (p_delegate_id, v_ach.id)
      ON CONFLICT DO NOTHING RETURNING id INTO v_inserted_id;
    ELSIF v_ach.rule_type = 'min_stamps' AND v_stamp_count >= COALESCE((v_ach.rule_config ->> 'min_stamps')::integer, 999999) THEN
      INSERT INTO public.delegate_achievements (delegate_id, achievement_id) VALUES (p_delegate_id, v_ach.id)
      ON CONFLICT DO NOTHING RETURNING id INTO v_inserted_id;
    ELSIF v_ach.rule_type = 'required_stamps' THEN
      SELECT ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_ach.rule_config -> 'stamp_slugs', '[]'::jsonb))) INTO v_req_stamps;
      IF array_length(v_req_stamps, 1) > 0 AND NOT EXISTS (
        SELECT unnest(v_req_stamps)
        EXCEPT
        SELECT s.slug FROM public.delegate_stamps ds JOIN public.stamps s ON s.id = ds.stamp_id WHERE ds.delegate_id = p_delegate_id
      ) THEN
        INSERT INTO public.delegate_achievements (delegate_id, achievement_id) VALUES (p_delegate_id, v_ach.id)
        ON CONFLICT DO NOTHING RETURNING id INTO v_inserted_id;
      END IF;
    END IF;

    IF v_inserted_id IS NOT NULL THEN
      v_unlocked := array_append(v_unlocked, v_ach.title);
      IF v_ach.bonus_points > 0 AND v_default_cat IS NOT NULL THEN
        INSERT INTO public.score_transactions (
          delegate_id, leaderboard_category_id, points, transaction_type, reason, awarded_by_display_name
        )
        VALUES (
          p_delegate_id, v_default_cat, v_ach.bonus_points, 'achievement_bonus',
          format('Achievement unlocked: %s', v_ach.title), 'System'
        );
      END IF;
      v_inserted_id := NULL;
    END IF;
  END LOOP;

  RETURN to_jsonb(v_unlocked);
END;
$$;

-- Staff-authorized gamification award RPC
CREATE OR REPLACE FUNCTION public.award_gamification_activity(
  p_token text,
  p_activity_id uuid,
  p_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_act public.gamification_activities%ROWTYPE;
  v_guard text;
  v_tx public.score_transactions%ROWTYPE;
  v_actor text := public.current_staff_display_name();
  v_unlocked jsonb;
BEGIN
  IF NOT (public.is_active_staff(ARRAY['admin'::public.app_role]) OR public.has_staff_permission('can_award_gamification')) THEN
    RAISE EXCEPTION 'Unauthorized: gamification staff or admin permission required';
  END IF;

  SELECT * INTO v_act FROM public.gamification_activities WHERE id = p_activity_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ACTIVITY_INACTIVE', 'message', 'Activity not found or inactive');
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND OR v_card.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_INVALID', 'message', 'QR card is missing or not active');
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;

  IF v_act.repeatability = 'once' THEN
    v_guard := 'ONCE';
  ELSIF v_act.repeatability = 'once_per_day' THEN
    v_guard := v_today::text;
  ELSE
    v_guard := NULL;
  END IF;

  INSERT INTO public.score_transactions (
    delegate_id, leaderboard_category_id, activity_id, points, transaction_type,
    repeat_guard_key, recorded_date_ist, reason, awarded_by_staff_id, awarded_by_display_name
  )
  VALUES (
    v_delegate.id, v_act.leaderboard_category_id, v_act.id, v_act.points, 'activity_award',
    v_guard, v_today, COALESCE(NULLIF(trim(p_note), ''), v_act.title), auth.uid(), v_actor
  )
  ON CONFLICT (delegate_id, activity_id, repeat_guard_key) WHERE (repeat_guard_key IS NOT NULL)
  DO NOTHING
  RETURNING * INTO v_tx;

  IF v_tx.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'ALREADY_AWARDED',
      'message', format('%s already earned "%s" (%s)', v_delegate.full_name, v_act.title, v_act.repeatability)
    );
  END IF;

  IF v_act.stamp_id IS NOT NULL THEN
    INSERT INTO public.delegate_stamps (delegate_id, stamp_id, awarded_by_display_name)
    VALUES (v_delegate.id, v_act.stamp_id, v_actor)
    ON CONFLICT (delegate_id, stamp_id) DO NOTHING;
  END IF;

  v_unlocked := public.evaluate_delegate_achievements(v_delegate.id);

  PERFORM public.write_audit_log(
    'GAMIFICATION_AWARD',
    'score_transaction',
    v_tx.id::text,
    jsonb_build_object(
      'delegate_id', v_delegate.id,
      'kriti_delegate_id', v_delegate.kriti_delegate_id,
      'activity', v_act.title,
      'points', v_act.points,
      'unlocked_achievements', v_unlocked
    ),
    v_actor
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'AWARDED',
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'points_awarded', v_act.points,
    'unlocked_achievements', v_unlocked
  );
END;
$$;

-- Server-verified Treasure Hunt / Hotspot Clue Redemption
CREATE OR REPLACE FUNCTION public.claim_hotspot_clue(
  p_token text,
  p_activity_id uuid,
  p_clue_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_act public.gamification_activities%ROWTYPE;
  v_guard text;
  v_tx public.score_transactions%ROWTYPE;
  v_unlocked jsonb;
  v_expected_hash text;
BEGIN
  SELECT * INTO v_act FROM public.gamification_activities
  WHERE id = p_activity_id AND is_active = true AND issuance_mode = 'clue_code';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CLUE_NOT_FOUND', 'message', 'Activity does not accept clue codes');
  END IF;

  v_expected_hash := encode(digest(upper(trim(p_clue_code)), 'sha256'), 'hex');
  IF v_act.clue_secret_hash IS NULL OR v_act.clue_secret_hash <> v_expected_hash THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_CLUE', 'message', 'Incorrect clue code');
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND OR v_card.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_INVALID', 'message', 'Active KRITI Pass required');
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;
  v_guard := CASE WHEN v_act.repeatability = 'once_per_day' THEN v_today::text ELSE 'ONCE' END;

  INSERT INTO public.score_transactions (
    delegate_id, leaderboard_category_id, activity_id, points, transaction_type,
    repeat_guard_key, recorded_date_ist, reason, awarded_by_display_name
  )
  VALUES (
    v_delegate.id, v_act.leaderboard_category_id, v_act.id, v_act.points, 'activity_award',
    v_guard, v_today, format('Clue claim: %s', v_act.title), 'Hotspot Verification'
  )
  ON CONFLICT (delegate_id, activity_id, repeat_guard_key) WHERE (repeat_guard_key IS NOT NULL)
  DO NOTHING
  RETURNING * INTO v_tx;

  IF v_tx.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_CLAIMED', 'message', 'Already claimed!');
  END IF;

  IF v_act.stamp_id IS NOT NULL THEN
    INSERT INTO public.delegate_stamps (delegate_id, stamp_id, awarded_by_display_name)
    VALUES (v_delegate.id, v_act.stamp_id, 'Hotspot Verification')
    ON CONFLICT (delegate_id, stamp_id) DO NOTHING;
  END IF;

  v_unlocked := public.evaluate_delegate_achievements(v_delegate.id);

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'CLAIMED',
    'points_awarded', v_act.points,
    'unlocked_achievements', v_unlocked
  );
END;
$$;

-- Admin-only audited score adjustment
CREATE OR REPLACE FUNCTION public.adjust_delegate_score(
  p_delegate_id uuid,
  p_leaderboard_category_id uuid,
  p_points integer,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx public.score_transactions%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;
  IF NULLIF(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Adjustment reason is required';
  END IF;

  INSERT INTO public.score_transactions (
    delegate_id, leaderboard_category_id, points, transaction_type,
    reason, awarded_by_staff_id, awarded_by_display_name
  )
  VALUES (
    p_delegate_id, p_leaderboard_category_id, p_points, 'admin_adjustment',
    trim(p_reason), auth.uid(), v_actor
  )
  RETURNING * INTO v_tx;

  PERFORM public.evaluate_delegate_achievements(p_delegate_id);

  PERFORM public.write_audit_log(
    'GAMIFICATION_SCORE_ADJUSTMENT',
    'score_transaction',
    v_tx.id::text,
    jsonb_build_object('delegate_id', p_delegate_id, 'points', p_points, 'reason', trim(p_reason)),
    v_actor
  );

  RETURN jsonb_build_object('ok', true, 'transaction_id', v_tx.id);
END;
$$;

