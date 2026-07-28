-- Release a current claim when the shared provider session is temporarily
-- unavailable. This transition is valid only before any dispatch begins.

CREATE OR REPLACE FUNCTION public.defer_claimed_delivery(
	target_delivery_id UUID,
	target_claim_token UUID,
	target_retry_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	delivery_org_id UUID;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF target_retry_at <= now()
		OR target_retry_at > now() + interval '5 minutes' THEN
		RAISE EXCEPTION 'retry time must be within the next five minutes';
	END IF;

	SELECT delivery.org_id
	INTO delivery_org_id
	FROM public.deliveries AS delivery
	JOIN public.delivery_runtime AS runtime
		ON runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
	WHERE delivery.id = target_delivery_id
		AND delivery.status = 'claimed'
		AND runtime.claim_token = target_claim_token
		AND runtime.claim_expires_at > now()
		AND runtime.dispatch_started_at IS NULL
	FOR UPDATE OF delivery, runtime;

	IF delivery_org_id IS NULL THEN
		RETURN false;
	END IF;

	UPDATE public.deliveries
	SET status = 'scheduled',
		claimed_at = NULL,
		updated_at = now()
	WHERE id = target_delivery_id
		AND org_id = delivery_org_id
		AND status = 'claimed';

	UPDATE public.delivery_runtime
	SET next_attempt_at = target_retry_at,
		claim_token = NULL,
		claim_expires_at = NULL,
		claimed_by = NULL,
		updated_at = now()
	WHERE delivery_id = target_delivery_id
		AND org_id = delivery_org_id
		AND claim_token = target_claim_token
		AND dispatch_started_at IS NULL;

	RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.defer_claimed_delivery(UUID, UUID, TIMESTAMPTZ)
	FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.defer_claimed_delivery(UUID, UUID, TIMESTAMPTZ)
	TO service_role;
