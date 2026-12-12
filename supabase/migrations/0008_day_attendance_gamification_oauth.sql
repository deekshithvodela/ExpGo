-- ============================================================================
-- 0008_day_attendance_gamification_oauth.sql
-- 1. Google OAuth staff email binding + dedicated gamification_staff role
-- 2. Day-wise attendance without venue restrictions
-- 3. Hospitality unassigned QR hash search RPC
-- 4. Score & time-record gamification + time/points leaderboard calculation
-- ============================================================================

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'gamification_staff';

-- Allow pre-registering staff by Google email before their first OAuth sign-in
ALTER TABLE public.staff_accounts
  ADD COLUMN IF NOT EXISTS email text UNIQUE;

ALTER TABLE public.staff_accounts
  ALTER COLUMN user_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.bind_oauth_staff_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_staff public.staff_accounts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'UNAUTHENTICATED');
  END IF;

  SELECT * INTO v_staff FROM public.staff_accounts WHERE user_id = v_uid;
  IF FOUND THEN
    IF NOT v_staff.is_active THEN
      RETURN jsonb_build_object('status', 'REVOKED', 'email', v_email);
    END IF;
    RETURN jsonb_build_object('status', 'AUTHORIZED', 'staff', row_to_json(v_staff));
  END IF;

  IF v_email <> '' THEN
    SELECT * INTO v_staff FROM public.staff_accounts WHERE lower(email) = v_email;
    IF FOUND THEN
      IF NOT v_staff.is_active THEN
        RETURN jsonb_build_object('status', 'REVOKED', 'email', v_email);
      END IF;
      UPDATE public.staff_accounts SET user_id = v_uid WHERE id = v_staff.id RETURNING * INTO v_staff;
      RETURN jsonb_build_object('status', 'AUTHORIZED', 'staff', row_to_json(v_staff));
    END IF;
  END IF;

  RETURN jsonb_build_object('status', 'UNAUTHORIZED_EMAIL', 'email', v_email);
END;
$$;

-- Hospitality unassigned QR hash search RPC (staff-only)
CREATE OR REPLACE FUNCTION public.search_unassigned_qr_cards(
  p_query text DEFAULT '',
  p_limit integer DEFAULT 30
)
RETURNS TABLE(id uuid, card_serial text, token text, batch_code text, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_q text := trim(COALESCE(p_query, ''));
  v_lim integer := LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100);
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: hospitality or admin access required';
  END IF;

  RETURN QUERY
  SELECT q.id, q.card_serial, q.token, q.batch_code, q.created_at
  FROM public.qr_cards q
  WHERE q.status = 'unassigned'
    AND (
      v_q = ''
      OR q.card_serial ILIKE '%' || v_q || '%'
      OR q.token ILIKE '%' || v_q || '%'
      OR q.batch_code ILIKE '%' || v_q || '%'
    )
  ORDER BY q.created_at DESC
  LIMIT v_lim;
END;
$$;

-- Day-Wise Attendance (No Venue Restriction)
ALTER TABLE public.attendance_records
  ALTER COLUMN activity_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_day_wise
  ON public.attendance_records (delegate_id, recorded_date_ist)
  WHERE uniqueness_rule = 'day_wise';

CREATE OR REPLACE FUNCTION public.record_day_attendance(
  p_token text,
  p_event_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_date date := COALESCE(p_event_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
  v_day public.event_days%ROWTYPE;
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_inserted public.attendance_records%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'attendance_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: attendance or admin access required';
  END IF;

  SELECT * INTO v_day FROM public.event_days WHERE event_date = v_target_date AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NO_ACTIVE_EVENT_DAY', 'message', format('No active event day for %s', v_target_date));
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND OR v_card.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_INVALID', 'message', 'QR card is missing or not active');
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;

  INSERT INTO public.attendance_records (
    delegate_id, activity_id, uniqueness_rule, recorded_date_ist, recorded_by_staff_id, recorded_by_display_name
  )
  VALUES (
    v_delegate.id, NULL, 'day_wise', v_target_date, auth.uid(), v_actor
  )
  ON CONFLICT (delegate_id, recorded_date_ist) WHERE (uniqueness_rule = 'day_wise')
  DO NOTHING
  RETURNING * INTO v_inserted;

  IF v_inserted.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'DUPLICATE_ATTENDANCE',
      'message', format('%s already checked in for %s (%s)', v_delegate.full_name, v_day.label, v_target_date),
      'delegate_name', v_delegate.full_name,
      'kriti_delegate_id', v_delegate.kriti_delegate_id
    );
  END IF;

  PERFORM public.write_audit_log(
    'DAY_ATTENDANCE_RECORD',
    'attendance_record',
    v_inserted.id::text,
    jsonb_build_object('delegate_id', v_delegate.id, 'event_date', v_target_date, 'day_label', v_day.label),
    v_actor
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'RECORDED',
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'day_label', v_day.label,
    'event_date', v_target_date,
    'recorded_at', v_inserted.recorded_at
  );
END;
$$;

-- Gamification Score + Time Record Support
ALTER TABLE public.leaderboard_categories
  ADD COLUMN IF NOT EXISTS scoring_mode text NOT NULL DEFAULT 'points'
  CHECK (scoring_mode IN ('points', 'time_asc', 'time_desc'));

ALTER TABLE public.gamification_activities
  ADD COLUMN IF NOT EXISTS scoring_mode text NOT NULL DEFAULT 'points'
  CHECK (scoring_mode IN ('points', 'time_asc', 'time_desc'));

ALTER TABLE public.score_transactions
  ADD COLUMN IF NOT EXISTS duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0);

DROP FUNCTION IF EXISTS public.award_gamification_activity(text, uuid, text);
CREATE OR REPLACE FUNCTION public.award_gamification_activity(
  p_token text,
  p_activity_id uuid,
  p_note text DEFAULT '',
  p_points_override integer DEFAULT NULL,
  p_duration_ms integer DEFAULT NULL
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
  v_points integer;
BEGIN
  IF NOT (
    public.is_active_staff(ARRAY['admin'::public.app_role, 'gamification_staff'::public.app_role])
    OR public.has_staff_permission('can_award_gamification')
  ) THEN
    RAISE EXCEPTION 'Unauthorized: gamification staff or admin access required';
  END IF;

  SELECT * INTO v_act FROM public.gamification_activities WHERE id = p_activity_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ACTIVITY_INACTIVE', 'message', 'Activity not found or inactive');
  END IF;

  IF v_act.scoring_mode IN ('time_asc', 'time_desc') AND (p_duration_ms IS NULL OR p_duration_ms <= 0) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'TIME_REQUIRED', 'message', 'Valid duration (ms) is required for timed events');
  END IF;

  v_points := GREATEST(0, COALESCE(p_points_override, v_act.points));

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
    delegate_id, leaderboard_category_id, activity_id, points, duration_ms, transaction_type,
    repeat_guard_key, recorded_date_ist, reason, awarded_by_staff_id, awarded_by_display_name
  )
  VALUES (
    v_delegate.id, v_act.leaderboard_category_id, v_act.id, v_points, p_duration_ms, 'activity_award',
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
      'points', v_points,
      'duration_ms', p_duration_ms,
      'unlocked_achievements', v_unlocked
    ),
    v_actor
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'AWARDED',
    'delegate_name', v_delegate.full_name,
    'kriti_delegate_id', v_delegate.kriti_delegate_id,
    'points_awarded', v_points,
    'duration_ms', p_duration_ms,
    'unlocked_achievements', v_unlocked
  );
END;
$$;

-- Updated Leaderboard RPC supporting points & time-record rankings
CREATE OR REPLACE FUNCTION public.get_public_leaderboard(
  p_category_slug text DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cat public.leaderboard_categories%ROWTYPE;
  v_mode text := 'points';
  v_safe_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
BEGIN
  IF p_category_slug IS NOT NULL AND trim(p_category_slug) <> '' THEN
    SELECT * INTO v_cat FROM public.leaderboard_categories WHERE slug = trim(p_category_slug) AND is_active = true;
    IF FOUND THEN
      v_mode := v_cat.scoring_mode;
    END IF;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      WITH tx_agg AS (
        SELECT
          st.delegate_id,
          COALESCE(SUM(st.points), 0)::integer AS total_points,
          MIN(st.duration_ms) FILTER (WHERE st.duration_ms IS NOT NULL) AS min_time_ms,
          MAX(st.duration_ms) FILTER (WHERE st.duration_ms IS NOT NULL) AS max_time_ms
        FROM public.score_transactions st
        WHERE (v_cat.id IS NULL OR st.leaderboard_category_id = v_cat.id)
        GROUP BY st.delegate_id
      ),
      stamps_agg AS (
        SELECT ds.delegate_id, COUNT(*)::integer AS stamp_count
        FROM public.delegate_stamps ds
        GROUP BY ds.delegate_id
      )
      SELECT
        ROW_NUMBER() OVER (
          ORDER BY
            CASE WHEN v_mode = 'time_asc' THEN COALESCE(p.min_time_ms, 2147483647) ELSE 0 END ASC,
            CASE WHEN v_mode = 'time_desc' THEN COALESCE(p.max_time_ms, 0) ELSE 0 END DESC,
            COALESCE(p.total_points, 0) DESC,
            COALESCE(s.stamp_count, 0) DESC,
            d.full_name ASC
        ) AS rank,
        d.kriti_delegate_id,
        d.full_name,
        d.institution,
        COALESCE(p.total_points, 0)::integer AS total_points,
        CASE
          WHEN v_mode = 'time_asc' THEN p.min_time_ms
          WHEN v_mode = 'time_desc' THEN p.max_time_ms
          ELSE NULL
        END AS best_time_ms,
        v_mode AS scoring_mode,
        COALESCE(s.stamp_count, 0)::integer AS stamp_count
      FROM public.delegates d
      LEFT JOIN tx_agg p ON p.delegate_id = d.id
      LEFT JOIN stamps_agg s ON s.delegate_id = d.id
      WHERE COALESCE(p.total_points, 0) > 0
         OR p.min_time_ms IS NOT NULL
         OR COALESCE(s.stamp_count, 0) > 0
      ORDER BY rank ASC
      LIMIT v_safe_limit
    ) t
  ), '[]'::jsonb);
END;
$$;

