-- ============================================================================
-- 0010_visible_stamp_codes_and_hardening.sql
-- 1. Store admin-only plaintext stamp claim codes inside public.stamp_secrets
--    (never exposed to anon/delegates) so admins can view & copy active codes.
-- 2. Lock down internal & sync-lock SECURITY DEFINER helpers from PUBLIC/anon.
-- 3. Add email_verified defense-in-depth to bind_oauth_staff_account & storage delete policy.
-- ============================================================================

-- 1. Visible & copyable admin-only stamp claim codes
ALTER TABLE public.stamp_secrets
  ADD COLUMN IF NOT EXISTS claim_code_plain text NOT NULL DEFAULT '';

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
      'claim_code_plain', '',
      'updated_at', v_now
    );
  END IF;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');
  v_hint := CASE
    WHEN char_length(v_clean) <= 3 THEN repeat('*', char_length(v_clean))
    ELSE '••••' || right(v_clean, LEAST(4, char_length(v_clean)))
  END;

  INSERT INTO public.stamp_secrets (
    stamp_id, claim_code_hash, code_hint, claim_code_plain, rotated_by, updated_at
  )
  VALUES (p_stamp_id, v_hash, v_hint, v_clean, v_actor, v_now)
  ON CONFLICT (stamp_id) DO UPDATE
    SET claim_code_hash = EXCLUDED.claim_code_hash,
        code_hint = EXCLUDED.code_hint,
        claim_code_plain = EXCLUDED.claim_code_plain,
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
    'claim_code_plain', v_clean,
    'updated_at', v_now
  );
END;
$$;

-- 2. Lock down internal/admin SECURITY DEFINER helpers from PUBLIC, anon & regular authenticated callers
REVOKE ALL ON FUNCTION public.write_audit_log(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_delegate_food_eligibility(uuid, date, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evaluate_delegate_achievements(uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.acquire_registration_sync_lock() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_registration_sync_lock() TO service_role;

REVOKE ALL ON FUNCTION public.release_registration_sync_lock() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_registration_sync_lock() TO service_role;

-- 3. Ensure qr_cards default uses the two-argument generate_qr_token(integer, text)
ALTER TABLE public.qr_cards
  ALTER COLUMN token SET DEFAULT public.generate_qr_token(NULL, NULL);

-- 4. Require email_verified claim on pre-registered OAuth binding
CREATE OR REPLACE FUNCTION public.bind_oauth_staff_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_verified boolean := COALESCE((auth.jwt() ->> 'email_verified')::boolean, true);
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

  IF v_email <> '' AND v_verified THEN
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

-- 5. Allow Admins to clean up uploaded event/stamp assets
DROP POLICY IF EXISTS event_stamp_images_admin_delete ON storage.objects;
CREATE POLICY event_stamp_images_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'event-stamp-images' AND public.is_active_staff(ARRAY['admin'::public.app_role]));

