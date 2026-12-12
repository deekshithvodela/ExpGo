-- ============================================================================
-- 0002_qr_identity_system.sql
-- Cryptographically random QR tokens, bulk generation, assignment, replacement,
-- revocation, and immutable assignment history.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_qr_token()
RETURNS text
LANGUAGE sql
VOLATILE
AS $$
  -- 192-bit CSPRNG URL-safe token (Postgres-compatible base64 -> base64url)
  SELECT rtrim(translate(encode(gen_random_bytes(24), 'base64'), '+/', '-_'), '=');
$$;

CREATE TABLE public.qr_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_serial text UNIQUE NOT NULL,
  token text UNIQUE NOT NULL DEFAULT public.generate_qr_token(),
  batch_code text NOT NULL DEFAULT 'DEFAULT',
  status text NOT NULL DEFAULT 'unassigned'
    CHECK (status IN ('unassigned', 'active', 'revoked', 'replaced')),
  delegate_id uuid REFERENCES public.delegates(id) ON DELETE RESTRICT,
  assigned_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Prevent duplicate active QR assignments per delegate
CREATE UNIQUE INDEX idx_qr_cards_one_active_per_delegate
  ON public.qr_cards (delegate_id)
  WHERE status = 'active' AND delegate_id IS NOT NULL;

CREATE INDEX idx_qr_cards_batch_status ON public.qr_cards (batch_code, status);

CREATE TABLE public.qr_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_card_id uuid NOT NULL REFERENCES public.qr_cards(id) ON DELETE CASCADE,
  delegate_id uuid REFERENCES public.delegates(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('generated', 'assigned', 'revoked', 'replaced')),
  actor_user_id uuid,
  actor_display_name text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_qr_history_delegate ON public.qr_assignment_history (delegate_id, created_at DESC);
CREATE INDEX idx_qr_history_card ON public.qr_assignment_history (qr_card_id, created_at DESC);

-- Sequence for non-secret physical card print serials
CREATE SEQUENCE IF NOT EXISTS public.qr_card_serial_seq START 1;

-- Bulk generate unassigned QR cards (Admin only)
CREATE OR REPLACE FUNCTION public.bulk_generate_qr_cards(
  p_count integer,
  p_batch_code text DEFAULT 'BATCH'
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
  i integer;
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;
  IF p_count IS NULL OR p_count < 1 OR p_count > 1000 THEN
    RAISE EXCEPTION 'Count must be between 1 and 1000';
  END IF;

  FOR i IN 1..p_count LOOP
    INSERT INTO public.qr_cards (card_serial, batch_code, status)
    VALUES (
      format('KR-%s-%s', upper(left(regexp_replace(v_batch, '[^a-zA-Z0-9]', '', 'g'), 6)), lpad(nextval('public.qr_card_serial_seq')::text, 5, '0')),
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
    jsonb_build_object('count', p_count, 'batch_code', v_batch)
  );
END;
$$;

-- Assign unassigned QR card to delegate (Hospitality / Admin)
CREATE OR REPLACE FUNCTION public.assign_qr_card(
  p_token text,
  p_delegate_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
  v_existing_active public.qr_cards%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: hospitality or admin access required';
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = p_delegate_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'DELEGATE_NOT_FOUND', 'message', 'Delegate not found');
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_NOT_FOUND', 'message', 'QR card does not exist');
  END IF;

  IF v_card.status <> 'unassigned' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'CARD_NOT_UNASSIGNED',
      'message', format('QR card is already %s and cannot be assigned', v_card.status)
    );
  END IF;

  SELECT * INTO v_existing_active
  FROM public.qr_cards
  WHERE delegate_id = p_delegate_id AND status = 'active'
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'DELEGATE_ALREADY_HAS_ACTIVE_CARD',
      'message', format('Delegate already has active card %s. Use Replace Card instead.', v_existing_active.card_serial),
      'existing_card_serial', v_existing_active.card_serial
    );
  END IF;

  UPDATE public.qr_cards
  SET status = 'active',
      delegate_id = p_delegate_id,
      assigned_at = now()
  WHERE id = v_card.id;

  INSERT INTO public.qr_assignment_history (qr_card_id, delegate_id, action, actor_user_id, actor_display_name)
  VALUES (v_card.id, p_delegate_id, 'assigned', auth.uid(), v_actor);

  PERFORM public.write_audit_log(
    'QR_ASSIGN',
    'qr_card',
    v_card.id::text,
    jsonb_build_object('delegate_id', p_delegate_id, 'kriti_delegate_id', v_delegate.kriti_delegate_id, 'card_serial', v_card.card_serial)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'ASSIGNED',
    'card_serial', v_card.card_serial,
    'delegate_id', p_delegate_id,
    'kriti_delegate_id', v_delegate.kriti_delegate_id
  );
END;
$$;

-- Replace existing active QR card atomically without affecting operational records
CREATE OR REPLACE FUNCTION public.replace_qr_card(
  p_delegate_id uuid,
  p_new_token text,
  p_reason text DEFAULT 'Lost or damaged card'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_delegate public.delegates%ROWTYPE;
  v_old_card public.qr_cards%ROWTYPE;
  v_new_card public.qr_cards%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: hospitality or admin access required';
  END IF;

  SELECT * INTO v_delegate FROM public.delegates WHERE id = p_delegate_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'DELEGATE_NOT_FOUND', 'message', 'Delegate not found');
  END IF;

  SELECT * INTO v_new_card FROM public.qr_cards WHERE token = trim(p_new_token) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NEW_CARD_NOT_FOUND', 'message', 'Replacement QR card not found');
  END IF;

  IF v_new_card.status <> 'unassigned' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NEW_CARD_NOT_UNASSIGNED', 'message', format('Replacement card is %s', v_new_card.status));
  END IF;

  SELECT * INTO v_old_card
  FROM public.qr_cards
  WHERE delegate_id = p_delegate_id AND status = 'active'
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.qr_cards
    SET status = 'replaced',
        revoked_at = now()
    WHERE id = v_old_card.id;

    INSERT INTO public.qr_assignment_history (qr_card_id, delegate_id, action, actor_user_id, actor_display_name, reason)
    VALUES (v_old_card.id, p_delegate_id, 'replaced', auth.uid(), v_actor, p_reason);
  END IF;

  UPDATE public.qr_cards
  SET status = 'active',
      delegate_id = p_delegate_id,
      assigned_at = now()
  WHERE id = v_new_card.id;

  INSERT INTO public.qr_assignment_history (qr_card_id, delegate_id, action, actor_user_id, actor_display_name, reason)
  VALUES (v_new_card.id, p_delegate_id, 'assigned', auth.uid(), v_actor, COALESCE(p_reason, 'Replacement card'));

  PERFORM public.write_audit_log(
    'QR_REPLACE',
    'delegate',
    p_delegate_id::text,
    jsonb_build_object(
      'old_card_serial', v_old_card.card_serial,
      'new_card_serial', v_new_card.card_serial,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'REPLACED',
    'old_card_serial', v_old_card.card_serial,
    'new_card_serial', v_new_card.card_serial
  );
END;
$$;

-- Revoke QR card without deleting history
CREATE OR REPLACE FUNCTION public.revoke_qr_card(
  p_token text,
  p_reason text DEFAULT 'Revoked by staff'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_actor text := public.current_staff_display_name();
BEGIN
  IF NOT public.is_active_staff(ARRAY['admin'::public.app_role, 'hospitality_staff'::public.app_role]) THEN
    RAISE EXCEPTION 'Unauthorized: hospitality or admin access required';
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CARD_NOT_FOUND', 'message', 'QR card not found');
  END IF;

  IF v_card.status IN ('revoked', 'replaced') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_INACTIVE', 'message', format('Card is already %s', v_card.status));
  END IF;

  UPDATE public.qr_cards
  SET status = 'revoked',
      revoked_at = now()
  WHERE id = v_card.id;

  INSERT INTO public.qr_assignment_history (qr_card_id, delegate_id, action, actor_user_id, actor_display_name, reason)
  VALUES (v_card.id, v_card.delegate_id, 'revoked', auth.uid(), v_actor, p_reason);

  PERFORM public.write_audit_log(
    'QR_REVOKE',
    'qr_card',
    v_card.id::text,
    jsonb_build_object('card_serial', v_card.card_serial, 'delegate_id', v_card.delegate_id, 'reason', p_reason)
  );

  RETURN jsonb_build_object('ok', true, 'code', 'REVOKED', 'card_serial', v_card.card_serial);
END;
$$;

-- Staff QR lookup
CREATE OR REPLACE FUNCTION public.lookup_qr_for_staff(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card public.qr_cards%ROWTYPE;
  v_delegate public.delegates%ROWTYPE;
BEGIN
  IF NOT public.is_active_staff(NULL) THEN
    RAISE EXCEPTION 'Unauthorized: active staff session required';
  END IF;

  SELECT * INTO v_card FROM public.qr_cards WHERE token = trim(p_token);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'status', 'CARD_NOT_FOUND');
  END IF;

  IF v_card.delegate_id IS NOT NULL THEN
    SELECT * INTO v_delegate FROM public.delegates WHERE id = v_card.delegate_id;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'card_id', v_card.id,
    'card_serial', v_card.card_serial,
    'card_status', v_card.status,
    'batch_code', v_card.batch_code,
    'delegate', CASE WHEN v_delegate.id IS NOT NULL THEN jsonb_build_object(
      'id', v_delegate.id,
      'kriti_delegate_id', v_delegate.kriti_delegate_id,
      'full_name', v_delegate.full_name,
      'institution', v_delegate.institution,
      'registration_status', v_delegate.registration_status,
      'payment_status', v_delegate.payment_status,
      'is_food_eligible', v_delegate.is_food_eligible,
      'registered_events', v_delegate.registered_events
    ) ELSE NULL END
  );
END;
$$;

