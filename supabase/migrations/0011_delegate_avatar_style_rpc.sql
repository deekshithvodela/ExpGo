-- ============================================================================
-- 0011_delegate_avatar_style_rpc.sql
-- Token-scoped public RPC allowing active delegates to select & persist their
-- Male/Female collector character look directly into delegates.avatar_style.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_public_delegate_avatar_style(
  p_token text,
  p_avatar_style text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_style text := lower(trim(COALESCE(p_avatar_style, '')));
BEGIN
  IF v_style NOT IN ('male', 'female') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_AVATAR_STYLE',
      'message', 'Choose male or female character style'
    );
  END IF;

  SELECT * INTO v_card
  FROM public.qr_cards
  WHERE token = trim(COALESCE(p_token, ''))
    AND status = 'active'
    AND delegate_id IS NOT NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'CARD_INVALID',
      'message', 'Active delegate card required'
    );
  END IF;

  UPDATE public.delegates
  SET avatar_style = v_style,
      updated_at = now()
  WHERE id = v_card.delegate_id;

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'UPDATED',
    'avatar_style', v_style
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_public_delegate_avatar_style(text, text) TO anon, authenticated;
