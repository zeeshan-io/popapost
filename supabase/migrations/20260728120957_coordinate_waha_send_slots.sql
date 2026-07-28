-- Coordinate all workers that share a WAHA session. A reservation is a short
-- lease; the three-second interval starts when dispatch actually begins.

CREATE TABLE public.waha_session_send_slots (
	provider_session_ref TEXT NOT NULL CHECK (
		char_length(provider_session_ref) BETWEEN 1 AND 120
	),
	org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
	next_send_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	reserved_delivery_id UUID REFERENCES public.deliveries(id) ON DELETE RESTRICT,
	reservation_token UUID,
	reservation_expires_at TIMESTAMPTZ,
	updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	PRIMARY KEY (org_id, provider_session_ref),
	CONSTRAINT waha_session_send_slots_reservation_complete CHECK (
		(
			reserved_delivery_id IS NULL
			AND reservation_token IS NULL
			AND reservation_expires_at IS NULL
		)
		OR (
			reserved_delivery_id IS NOT NULL
			AND reservation_token IS NOT NULL
			AND reservation_expires_at IS NOT NULL
		)
	)
);

ALTER TABLE public.waha_session_send_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.waha_session_send_slots
	FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.waha_session_send_slots
	TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_waha_send_slot(
	target_delivery_id UUID,
	target_claim_token UUID,
	target_reservation_seconds INTEGER DEFAULT 15
)
RETURNS TABLE(
	reserved BOOLEAN,
	retry_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	delivery_org_id UUID;
	session_ref TEXT;
	available_at TIMESTAMPTZ;
	current_delivery_id UUID;
	current_reservation_token UUID;
	current_reservation_expires_at TIMESTAMPTZ;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF target_reservation_seconds NOT BETWEEN 5 AND 60 THEN
		RAISE EXCEPTION 'reservation seconds must be between 5 and 60';
	END IF;

	SELECT delivery.org_id, payload.provider_session_ref
	INTO delivery_org_id, session_ref
	FROM public.deliveries AS delivery
	JOIN public.delivery_runtime AS runtime
		ON runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
	JOIN public.delivery_payloads AS payload
		ON payload.delivery_id = delivery.id
		AND payload.org_id = delivery.org_id
	WHERE delivery.id = target_delivery_id
		AND delivery.status = 'claimed'
		AND runtime.claim_token = target_claim_token
		AND runtime.claim_expires_at > now()
		AND runtime.dispatch_started_at IS NULL;

	IF delivery_org_id IS NULL THEN
		RETURN QUERY SELECT false, NULL::TIMESTAMPTZ;
		RETURN;
	END IF;

	INSERT INTO public.waha_session_send_slots (
		provider_session_ref,
		org_id
	)
	VALUES (session_ref, delivery_org_id)
	ON CONFLICT (org_id, provider_session_ref) DO NOTHING;

	SELECT
		slot.next_send_at,
		slot.reserved_delivery_id,
		slot.reservation_token,
		slot.reservation_expires_at
	INTO
		available_at,
		current_delivery_id,
		current_reservation_token,
		current_reservation_expires_at
	FROM public.waha_session_send_slots AS slot
	WHERE slot.provider_session_ref = session_ref
		AND slot.org_id = delivery_org_id
	FOR UPDATE;

	IF NOT FOUND THEN
		RAISE EXCEPTION 'provider session belongs to another organization';
	END IF;

	IF current_delivery_id = target_delivery_id
		AND current_reservation_token = target_claim_token
		AND current_reservation_expires_at > now() THEN
		RETURN QUERY SELECT true, now();
		RETURN;
	END IF;

	IF current_reservation_expires_at > now() THEN
		RETURN QUERY SELECT false, current_reservation_expires_at;
		RETURN;
	END IF;

	IF available_at > now() THEN
		RETURN QUERY SELECT false, available_at;
		RETURN;
	END IF;

	UPDATE public.waha_session_send_slots
	SET reserved_delivery_id = target_delivery_id,
		reservation_token = target_claim_token,
		reservation_expires_at = now()
			+ make_interval(secs => target_reservation_seconds),
		updated_at = now()
	WHERE provider_session_ref = session_ref
		AND org_id = delivery_org_id;

	UPDATE public.delivery_runtime
	SET claim_expires_at = greatest(
			claim_expires_at,
			now() + make_interval(secs => target_reservation_seconds + 5)
		),
		updated_at = now()
	WHERE delivery_id = target_delivery_id
		AND org_id = delivery_org_id
		AND claim_token = target_claim_token;

	RETURN QUERY SELECT true, now();
END;
$$;

CREATE OR REPLACE FUNCTION public.begin_delivery_dispatch(
	target_delivery_id UUID,
	target_claim_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	delivery_org_id UUID;
	session_ref TEXT;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	SELECT delivery.org_id, payload.provider_session_ref
	INTO delivery_org_id, session_ref
	FROM public.deliveries AS delivery
	JOIN public.delivery_runtime AS runtime
		ON runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
	JOIN public.delivery_payloads AS payload
		ON payload.delivery_id = delivery.id
		AND payload.org_id = delivery.org_id
	WHERE delivery.id = target_delivery_id
		AND delivery.status = 'claimed'
		AND runtime.claim_token = target_claim_token
		AND runtime.claim_expires_at > now()
		AND runtime.dispatch_started_at IS NULL;

	IF delivery_org_id IS NULL THEN
		RETURN false;
	END IF;

	PERFORM 1
	FROM public.waha_session_send_slots AS slot
	WHERE slot.provider_session_ref = session_ref
		AND slot.org_id = delivery_org_id
		AND slot.reserved_delivery_id = target_delivery_id
		AND slot.reservation_token = target_claim_token
		AND slot.reservation_expires_at > now()
	FOR UPDATE;

	IF NOT FOUND THEN
		RETURN false;
	END IF;

	UPDATE public.delivery_runtime
	SET dispatch_started_at = now(),
		updated_at = now()
	WHERE delivery_id = target_delivery_id
		AND org_id = delivery_org_id
		AND claim_token = target_claim_token
		AND claim_expires_at > now()
		AND dispatch_started_at IS NULL;

	IF NOT FOUND THEN
		RETURN false;
	END IF;

	UPDATE public.waha_session_send_slots
	SET next_send_at = now() + interval '3 seconds',
		reserved_delivery_id = NULL,
		reservation_token = NULL,
		reservation_expires_at = NULL,
		updated_at = now()
	WHERE provider_session_ref = session_ref
		AND org_id = delivery_org_id;

	RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_waha_send_slot(UUID, UUID, INTEGER)
	FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_waha_send_slot(UUID, UUID, INTEGER)
	TO service_role;
