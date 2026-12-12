-- ============================================================================
-- 0009_stamp_claim_codes.sql
-- Admin-only hashed Stamp Claim Codes supporting instant rotation & revocation
-- without exposing secrets on public-readable stamps.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.stamp_secrets (
  stamp_id uuid PRIMARY KEY REFERENCES public.stamps(id) ON DELETE CASCADE,
  claim_code_hash text NOT NULL,
  code_hint text NOT NULL DEFAULT '',
  rotated_by text NOT NULL DEFAULT 'System',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stamp_secrets ENABLE ROW LEVEL SECURITY;

-- Admin-only visibility (never expose hashes or hints to anon/non-admin)
CREATE POLICY stamp_secrets_admin_only ON public.stamp_secrets
  FOR ALL TO authenticated
  USING (public.is_active_staff(ARRAY['admin'::public.app_role]))
  WITH CHECK (public.is_active_staff(ARRAY['admin'::public.app_role]));

CREATE OR REPLACE FUNCTION public.rotate_stamp_claim_code(
  p_stamp_id uuid,
  p_new_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stamp public.stamps%ROWTYPE;
  v_actor text := public.current_staff_display_name();
  v_clean text;
  v_hash text;
  v_hint text;
  v_now timestamptz := now();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    RAISE EXCEPTION 'Forbidden: admin role required to rotate stamp codes';
  END IF;

  SELECT * INTO v_stamp FROM public.stamps WHERE id = p_stamp_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'STAMP_NOT_FOUND', 'message', 'Stamp not found');
  END IF;

  v_clean := upper(trim(COALESCE(p_new_code, '')));

  IF v_clean = '' THEN
    DELETE FROM public.stamp_secrets WHERE stamp_id = p_stamp_id;

    UPDATE public.gamification_activities
    SET clue_secret_hash = NULL, updated_at = v_now
    WHERE stamp_id = p_stamp_id AND issuance_mode = 'clue_code';

    PERFORM public.write_audit_log(
      'STAMP_CODE_ROTATE',
      'stamp',
      p_stamp_id::text,
      jsonb_build_object('action', 'cleared', 'stamp_title', v_stamp.title),
      v_actor
    );

    RETURN jsonb_build_object(
      'ok', true,
      'code', 'CLEARED',
      'has_code', false,
      'code_hint', '',
      'updated_at', v_now
    );
  END IF;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');
  v_hint := CASE
    WHEN char_length(v_clean) <= 3 THEN repeat('*', char_length(v_clean))
    ELSE '••••' || right(v_clean, LEAST(4, char_length(v_clean)))
  END;

  INSERT INTO public.stamp_secrets (stamp_id, claim_code_hash, code_hint, rotated_by, updated_at)
  VALUES (p_stamp_id, v_hash, v_hint, v_actor, v_now)
  ON CONFLICT (stamp_id) DO UPDATE
    SET claim_code_hash = EXCLUDED.claim_code_hash,
        code_hint = EXCLUDED.code_hint,
        rotated_by = EXCLUDED.rotated_by,
        updated_at = EXCLUDED.updated_at;

  UPDATE public.gamification_activities
  SET clue_secret_hash = v_hash, updated_at = v_now
  WHERE stamp_id = p_stamp_id AND issuance_mode = 'clue_code';

  PERFORM public.write_audit_log(
    'STAMP_CODE_ROTATE',
    'stamp',
    p_stamp_id::text,
    jsonb_build_object('action', 'rotated', 'stamp_title', v_stamp.title, 'code_hint', v_hint),
    v_actor
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'ROTATED',
    'has_code', true,
    'code_hint', v_hint,
    'updated_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_stamp_by_code(
  p_token text,
  p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_stamp public.stamps%ROWTYPE;
  v_clean text := upper(trim(COALESCE(p_code, '')));
  v_hash text;
  v_inserted_id uuid;
  v_unlocked text[] := ARRAY[]::text[];
BEGIN
  IF v_clean = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'EMPTY_CODE', 'message', 'Enter a stamp code');
  END IF;

  SELECT * INTO v_card
  FROM public.qr_cards
  WHERE token = trim(COALESCE(p_token, '')) AND status = 'active' AND delegate_id IS NOT NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_INVALID', 'message', 'Active delegate card required');
  END IF;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');

  SELECT s.* INTO v_stamp
  FROM public.stamp_secrets ss
  JOIN public.stamps s ON s.id = ss.stamp_id
  WHERE ss.claim_code_hash = v_hash
    AND s.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_CODE', 'message', 'Invalid or rotated stamp code');
  END IF;

  INSERT INTO public.delegate_stamps (delegate_id, stamp_id, awarded_by_display_name)
  VALUES (v_card.delegate_id, v_stamp.id, 'Stamp Code Claim')
  ON CONFLICT (delegate_id, stamp_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'ALREADY_CLAIMED',
      'message', format('You already collected "%s"', v_stamp.title)
    );
  END IF;

  v_unlocked := public.evaluate_delegate_achievements(v_card.delegate_id);

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'CLAIMED',
    'stamp_id', v_stamp.id,
    'stamp_title', v_stamp.title,
    'rarity', v_stamp.rarity,
    'unlocked_achievements', v_unlocked
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rotate_stamp_claim_code(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_stamp_by_code(text, text) TO anon, authenticated;

