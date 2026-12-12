-- ============================================================================
-- 0007_events_and_hash_config.sql
-- Flexible QR domain/path/hash-length configuration, configurable events
-- catalog, stamp image uploads, and dynamic count configuration RPCs.
-- ============================================================================

-- Singleton platform settings for QR domain/hash flexibility
CREATE TABLE public.platform_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  qr_base_domain text NOT NULL DEFAULT 'https://kritikmc.com',
  qr_path_prefix text NOT NULL DEFAULT '',
  qr_hash_length integer NOT NULL DEFAULT 16 CHECK (qr_hash_length BETWEEN 8 AND 64),
  qr_hash_charset text NOT NULL DEFAULT 'alphanumeric'
    CHECK (qr_hash_charset IN ('alphanumeric', 'base64url', 'hex')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Configurable Events Catalog (with optional uploaded artwork)
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Scientific',
  venue text NOT NULL DEFAULT '',
  schedule_time text NOT NULL DEFAULT '',
  image_url text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Add image_url to stamps
ALTER TABLE public.stamps ADD COLUMN IF NOT EXISTS image_url text;

-- Storage bucket for event & stamp artwork (PNG/WEBP/JPG only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-stamp-images',
  'event-stamp-images',
  true,
  2097152,
  ARRAY['image/png', 'image/webp', 'image/jpeg']
)
ON CONFLICT (id) DO NOTHING;

-- RLS for platform_settings & events
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_settings_public_read ON public.platform_settings
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY platform_settings_admin_write ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY events_public_read ON public.events
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY events_admin_write ON public.events
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE POLICY event_stamp_images_public_read ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'event-stamp-images');

CREATE POLICY event_stamp_images_admin_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'event-stamp-images' AND public.is_active_staff(ARRAY['admin'::public.app_role]));

-- Configurable CSPRNG QR token generator honoring platform_settings
ALTER TABLE public.qr_cards ALTER COLUMN token DROP DEFAULT;
DROP FUNCTION IF EXISTS public.generate_qr_token();
CREATE OR REPLACE FUNCTION public.generate_qr_token(
  p_length integer DEFAULT NULL,
  p_charset text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_len integer;
  v_charset text;
  v_alphabet text;
  v_out text := '';
  v_bytes bytea;
  v_i integer;
  v_idx integer;
BEGIN
  SELECT
    COALESCE(p_length, qr_hash_length, 16),
    COALESCE(p_charset, qr_hash_charset, 'alphanumeric')
  INTO v_len, v_charset
  FROM public.platform_settings
  WHERE id = 1;

  v_len := LEAST(GREATEST(COALESCE(v_len, 16), 8), 64);

  IF v_charset = 'hex' THEN
    v_bytes := gen_random_bytes((v_len + 1) / 2);
    RETURN left(encode(v_bytes, 'hex'), v_len);
  ELSIF v_charset = 'base64url' THEN
    v_bytes := gen_random_bytes(v_len);
    RETURN left(rtrim(translate(encode(v_bytes, 'base64'), '+/', '-_'), '='), v_len);
  ELSE
    v_alphabet := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    v_bytes := gen_random_bytes(v_len);
    FOR v_i IN 0..(v_len - 1) LOOP
      v_idx := (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1;
      v_out := v_out || substr(v_alphabet, v_idx, 1);
    END LOOP;
    RETURN v_out;
  END IF;
END;
$$;

ALTER TABLE public.qr_cards
  ALTER COLUMN token SET DEFAULT public.generate_qr_token(NULL, NULL);

-- Update bulk_generate_qr_cards to accept optional hash length override
DROP FUNCTION IF EXISTS public.bulk_generate_qr_cards(integer, text);
CREATE OR REPLACE FUNCTION public.bulk_generate_qr_cards(
  p_count integer,
  p_batch_code text DEFAULT 'BATCH',
  p_hash_length integer DEFAULT NULL
)
RETURNS SETOF public.qr_cards
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_batch text := COALESCE(NULLIF(trim(p_batch_code), ''), 'BATCH');
  v_actor text := public.current_staff_display_name();
  v_card public.qr_cards%ROWTYPE;
  v_token text;
  i integer;
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;
  IF p_count IS NULL OR p_count < 1 OR p_count > 1000 THEN
    RAISE EXCEPTION 'Count must be between 1 and 1000';
  END IF;

  FOR i IN 1..p_count LOOP
    v_token := public.generate_qr_token(p_hash_length, NULL);
    INSERT INTO public.qr_cards (card_serial, token, batch_code, status)
    VALUES (
      format('KR-%s-%s', upper(left(regexp_replace(v_batch, '[^a-zA-Z0-9]', '', 'g'), 6)), lpad(nextval('public.qr_card_serial_seq')::text, 5, '0')),
      v_token,
      v_batch,
      'unassigned'
    )
    RETURNING * INTO v_card;

    INSERT INTO public.qr_assignment_history (qr_card_id, action, actor_user_id, actor_display_name)
    VALUES (v_card.id, 'generated', auth.uid(), v_actor);

    RETURN NEXT v_card;
  END LOOP;

  PERFORM public.write_audit_log(
    'QR_BULK_GENERATE',
    'qr_batch',
    v_batch,
    jsonb_build_object('count', p_count, 'batch_code', v_batch, 'hash_length', p_hash_length)
  );
END;
$$;

-- Update public delegate experience RPC to include stamp image_url & configured events catalog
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
        'image_url', s.image_url,
        'rarity', s.rarity,
        'awarded_at', ds.awarded_at
      ) ORDER BY ds.awarded_at DESC)
      FROM public.delegate_stamps ds
      JOIN public.stamps s ON s.id = ds.stamp_id
      WHERE ds.delegate_id = v_delegate.id
    ), '[]'::jsonb),
    'events_catalog', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id,
        'slug', e.slug,
        'title', e.title,
        'description', e.description,
        'category', e.category,
        'venue', e.venue,
        'schedule_time', e.schedule_time,
        'image_url', e.image_url
      ) ORDER BY e.sort_order, e.title)
      FROM public.events e
      WHERE e.is_active = true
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
