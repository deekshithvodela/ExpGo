-- ============================================================================
-- 0005_rls_and_public_rpcs.sql
-- Strict Row-Level Security (RLS) across every table + non-PII SECURITY DEFINER
-- public RPCs for /q/:token and leaderboards.
-- ============================================================================

-- Enable RLS on all application tables
ALTER TABLE public.staff_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegate_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegate_private_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_run_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_assignment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegate_food_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_staff_authorizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stamps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gamification_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegate_stamps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegate_achievements ENABLE ROW LEVEL SECURITY;

-- Staff accounts: active staff can read own row; admin can read/manage all
CREATE POLICY staff_read_self ON public.staff_accounts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY staff_admin_all ON public.staff_accounts
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Delegates: staff can read/search; only admin can edit app-specific fields
CREATE POLICY delegates_staff_read ON public.delegates
  FOR SELECT TO authenticated
  USING (public.is_active_staff(NULL));

CREATE POLICY delegates_admin_write ON public.delegates
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Private details: strictly admin only
CREATE POLICY delegate_private_admin_only ON public.delegate_private_details
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Delegate account link: self read or admin
CREATE POLICY delegate_accounts_read ON public.delegate_accounts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Sync & Audit logs: admin read (writes via SECURITY DEFINER / service_role)
CREATE POLICY sync_runs_admin_read ON public.sync_runs
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY sync_run_items_admin_read ON public.sync_run_items
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- QR cards & history: staff read (mutations via dedicated RPCs)
CREATE POLICY qr_cards_staff_read ON public.qr_cards
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]));

CREATE POLICY qr_history_staff_read ON public.qr_assignment_history
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]));

-- Food configuration & redemptions
CREATE POLICY food_config_staff_read ON public.event_days
  FOR SELECT TO authenticated
  USING (public.is_active_staff(NULL));

CREATE POLICY food_config_admin_write ON public.event_days
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY meal_categories_staff_read ON public.meal_categories
  FOR SELECT TO authenticated
  USING (public.is_active_staff(NULL));

CREATE POLICY meal_categories_admin_write ON public.meal_categories
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY food_counters_staff_read ON public.food_counters
  FOR SELECT TO authenticated
  USING (public.is_active_staff(NULL));

CREATE POLICY food_counters_admin_write ON public.food_counters
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY food_overrides_admin_all ON public.delegate_food_overrides
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY food_redemptions_staff_read ON public.food_redemptions
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'catering_staff'::public.app_role]));

-- Attendance
CREATE POLICY attendance_cats_staff_read ON public.attendance_categories
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'attendance_staff'::public.app_role]));

CREATE POLICY attendance_cats_admin_write ON public.attendance_categories
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY attendance_acts_staff_read ON public.attendance_activities
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'attendance_staff'::public.app_role]));

CREATE POLICY attendance_acts_admin_write ON public.attendance_activities
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY attendance_auth_staff_read ON public.attendance_staff_authorizations
  FOR SELECT TO authenticated
  USING (staff_user_id = auth.uid() OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY attendance_auth_admin_write ON public.attendance_staff_authorizations
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY attendance_records_staff_read ON public.attendance_records
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role, 'attendance_staff'::public.app_role]));

-- KMC Map: public read of active map catalog; admin write
CREATE POLICY map_categories_public_read ON public.map_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY map_categories_admin_write ON public.map_categories
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY map_locations_public_read ON public.map_locations
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY map_locations_admin_write ON public.map_locations
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Storage policies for map-icons bucket
CREATE POLICY map_icons_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'map-icons');

CREATE POLICY map_icons_admin_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'map-icons' AND public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY map_icons_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'map-icons' AND public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Gamification catalog: public read of active definitions (clue_secret_hash excluded via view/RPC, admin write)
CREATE POLICY leaderboard_cats_public_read ON public.leaderboard_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY leaderboard_cats_admin_write ON public.leaderboard_categories
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY stamps_public_read ON public.stamps
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY stamps_admin_write ON public.stamps
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY achievements_public_read ON public.achievements
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY achievements_admin_write ON public.achievements
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Staff/admin read gamification activities (clue_secret_hash never exposed to anon)
CREATE POLICY gamification_acts_staff_read ON public.gamification_activities
  FOR SELECT TO authenticated
  USING (public.is_active_staff(NULL));

CREATE POLICY gamification_acts_admin_write ON public.gamification_activities
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY score_tx_staff_read ON public.score_transactions
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY delegate_stamps_staff_read ON public.delegate_stamps
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY delegate_achievements_staff_read ON public.delegate_achievements
  FOR SELECT TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]));

-- ============================================================================
-- Public Non-PII Security-Definer RPCs (zero PostgREST table enumeration)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_public_delegate_experience(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_points integer := 0;
BEGIN
  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'CARD_NOT_FOUND');
  END IF;

  IF v_card.status = 'unassigned' THEN
    RETURN jsonb_build_object('status', 'CARD_UNASSIGNED', 'card_serial', v_card.card_serial);
  ELSIF v_card.status = 'revoked' THEN
    RETURN jsonb_build_object('status', 'CARD_REVOKED');
  ELSIF v_card.status = 'replaced' THEN
    RETURN jsonb_build_object('status', 'CARD_REPLACED');
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'CARD_NOT_FOUND');
  END IF;

  SELECT COALESCE(SUM(points), 0) INTO v_points
  FROM public.score_transactions
  WHERE delegate_id = v_delegate.id;

  -- Strict public non-PII projection only
  RETURN jsonb_build_object(
    'status', 'ACTIVE',
    'delegate', jsonb_build_object(
      'kriti_delegate_id', v_delegate.kriti_delegate_id,
      'full_name', v_delegate.full_name,
      'institution', v_delegate.institution,
      'public_bio', v_delegate.public_bio,
      'avatar_style', v_delegate.avatar_style,
      'registered_events', v_delegate.registered_events
    ),
    'total_points', v_points,
    'collected_stamps', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'stamp_id', s.id,
        'slug', s.slug,
        'title', s.title,
        'description', s.description,
        'icon_key', s.icon_key,
        'rarity', s.rarity,
        'awarded_at', ds.awarded_at
      ) ORDER BY ds.awarded_at DESC)
      FROM public.delegate_stamps ds
      JOIN public.stamps s ON s.id = ds.stamp_id
      WHERE ds.delegate_id = v_delegate.id
    ), '[]'::jsonb),
    'unlocked_achievements', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'achievement_id', a.id,
        'slug', a.slug,
        'title', a.title,
        'description', a.description,
        'icon_key', a.icon_key,
        'bonus_points', a.bonus_points,
        'unlocked_at', da.unlocked_at
      ) ORDER BY da.unlocked_at DESC)
      FROM public.delegate_achievements da
      JOIN public.achievements a ON a.id = da.achievement_id
      WHERE da.delegate_id = v_delegate.id
    ), '[]'::jsonb),
    'clue_activities', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ga.id,
        'title', ga.title,
        'description', ga.description,
        'points', ga.points,
        'activity_type', ga.activity_type,
        'map_location_id', ga.map_location_id
      ))
      FROM public.gamification_activities ga
      WHERE ga.is_active = true AND ga.issuance_mode = 'clue_code'
    ), '[]'::jsonb)
  );
END;
$$;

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
  v_cat_id uuid;
  v_safe_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
BEGIN
  IF p_category_slug IS NOT NULL AND trim(p_category_slug) <> '' THEN
    SELECT id INTO v_cat_id FROM public.leaderboard_categories WHERE slug = trim(p_category_slug) AND is_active = true;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      WITH points_agg AS (
        SELECT
          st.delegate_id,
          COALESCE(SUM(st.points), 0)::integer AS total_points
        FROM public.score_transactions st
        WHERE (v_cat_id IS NULL OR st.leaderboard_category_id = v_cat_id)
        GROUP BY st.delegate_id
      ),
      stamps_agg AS (
        SELECT
          ds.delegate_id,
          COUNT(*)::integer AS stamp_count
        FROM public.delegate_stamps ds
        GROUP BY ds.delegate_id
      )
      SELECT
        ROW_NUMBER() OVER (
          ORDER BY COALESCE(p.total_points, 0) DESC, COALESCE(s.stamp_count, 0) DESC, d.full_name ASC
        ) AS rank,
        d.kriti_delegate_id,
        d.full_name,
        d.institution,
        COALESCE(p.total_points, 0)::integer AS total_points,
        COALESCE(s.stamp_count, 0)::integer AS stamp_count
      FROM public.delegates d
      LEFT JOIN points_agg p ON p.delegate_id = d.id
      LEFT JOIN stamps_agg s ON s.delegate_id = d.id
      WHERE COALESCE(p.total_points, 0) > 0 OR COALESCE(s.stamp_count, 0) > 0
      ORDER BY total_points DESC, stamp_count DESC, d.full_name ASC
      LIMIT v_safe_limit
    ) t
  ), '[]'::jsonb);
END;
$$;

-- Authenticated Delegate self-profile RPC (strictly scoped to own delegate_accounts link)
CREATE OR REPLACE FUNCTION public.get_delegate_self_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_delegate_id uuid;
  v_token text;
BEGIN
  SELECT delegate_id INTO v_delegate_id
  FROM public.delegate_accounts
  WHERE user_id = auth.uid();

  IF v_delegate_id IS NULL THEN
    RETURN jsonb_build_object('linked', false);
  END IF;

  SELECT token INTO v_token
  FROM public.qr_cards
  WHERE delegate_id = v_delegate_id AND status = 'active'
  LIMIT 1;

  IF v_token IS NOT NULL THEN
    RETURN public.get_public_delegate_experience(v_token);
  END IF;

  RETURN jsonb_build_object('linked', true, 'has_active_qr', false);
END;
$$;
