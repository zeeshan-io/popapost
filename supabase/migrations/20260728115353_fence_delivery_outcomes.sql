-- Fence worker outcomes by claim token. A worker must mark dispatch start before
-- the network call so an expired lease can be classified conservatively.

ALTER TABLE public.delivery_runtime
	ADD COLUMN dispatch_started_at TIMESTAMPTZ,
	ADD CONSTRAINT delivery_runtime_dispatch_requires_claim CHECK (
		dispatch_started_at IS NULL OR claim_token IS NOT NULL
	);

CREATE INDEX idx_delivery_runtime_expired_claims
	ON public.delivery_runtime(claim_expires_at, delivery_id)
	WHERE claim_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.begin_delivery_dispatch(
	target_delivery_id UUID,
	target_claim_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	UPDATE public.delivery_runtime AS runtime
	SET dispatch_started_at = now(),
		updated_at = now()
	FROM public.deliveries AS delivery
	WHERE runtime.delivery_id = target_delivery_id
		AND runtime.claim_token = target_claim_token
		AND runtime.claim_expires_at > now()
		AND delivery.id = runtime.delivery_id
		AND delivery.org_id = runtime.org_id
		AND delivery.status = 'claimed'
		AND runtime.dispatch_started_at IS NULL;

	RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_delivery_submitted(
	target_delivery_id UUID,
	target_claim_token UUID,
	target_message_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF nullif(trim(target_message_id), '') IS NULL
		OR char_length(target_message_id) > 1024 THEN
		RAISE EXCEPTION 'invalid provider message id';
	END IF;

	UPDATE public.deliveries AS delivery
	SET status = 'submitted',
		message_id = trim(target_message_id),
		submitted_at = now(),
		updated_at = now()
	FROM public.delivery_runtime AS runtime
	WHERE delivery.id = target_delivery_id
		AND runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
		AND runtime.claim_token = target_claim_token
		AND runtime.dispatch_started_at IS NOT NULL
		AND delivery.status = 'claimed';

	IF FOUND THEN
		UPDATE public.delivery_runtime
		SET claim_token = NULL,
			claim_expires_at = NULL,
			claimed_by = NULL,
			updated_at = now()
		WHERE delivery_id = target_delivery_id
			AND claim_token = target_claim_token;
	END IF;

	RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_delivery_failure(
	target_delivery_id UUID,
	target_claim_token UUID,
	target_failure_class TEXT,
	target_error_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	retry_delay_seconds INTEGER;
	current_attempt_count INTEGER;
	dispatch_started BOOLEAN;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF target_failure_class NOT IN (
		'retryable_pre_submit',
		'terminal_pre_submit',
		'ambiguous_post_dispatch'
	) THEN
		RAISE EXCEPTION 'invalid delivery failure class';
	END IF;

	IF nullif(trim(target_error_code), '') IS NULL
		OR char_length(target_error_code) > 120 THEN
		RAISE EXCEPTION 'invalid delivery error code';
	END IF;

	SELECT
		runtime.attempt_count,
		runtime.dispatch_started_at IS NOT NULL
	INTO current_attempt_count, dispatch_started
	FROM public.delivery_runtime AS runtime
	JOIN public.deliveries AS delivery
		ON delivery.id = runtime.delivery_id
		AND delivery.org_id = runtime.org_id
	WHERE runtime.delivery_id = target_delivery_id
		AND runtime.claim_token = target_claim_token
		AND delivery.status = 'claimed'
	FOR UPDATE OF runtime, delivery;

	IF current_attempt_count IS NULL THEN
		RETURN false;
	END IF;

	IF dispatch_started AND target_failure_class <> 'ambiguous_post_dispatch' THEN
		RAISE EXCEPTION 'a started dispatch must be recorded as ambiguous';
	END IF;

	IF NOT dispatch_started AND target_failure_class = 'ambiguous_post_dispatch' THEN
		RAISE EXCEPTION 'an undispatched delivery cannot be recorded as ambiguous';
	END IF;

	IF target_failure_class = 'retryable_pre_submit'
		AND current_attempt_count < 3 THEN
		retry_delay_seconds := least(30 * (2 ^ (current_attempt_count - 1)), 900);

		UPDATE public.deliveries
		SET status = 'scheduled',
			error = NULL,
			claimed_at = NULL,
			failed_at = NULL,
			updated_at = now()
		WHERE id = target_delivery_id;

		UPDATE public.delivery_runtime
		SET next_attempt_at = now() + make_interval(secs => retry_delay_seconds),
			claim_token = NULL,
			claim_expires_at = NULL,
			claimed_by = NULL,
			failure_class = target_failure_class,
			last_error_code = trim(target_error_code),
			dispatch_started_at = NULL,
			updated_at = now()
		WHERE delivery_id = target_delivery_id
			AND claim_token = target_claim_token;
	ELSE
		UPDATE public.deliveries
		SET status = 'failed',
			error = trim(target_error_code),
			failed_at = now(),
			updated_at = now()
		WHERE id = target_delivery_id;

		UPDATE public.delivery_runtime
		SET claim_token = NULL,
			claim_expires_at = NULL,
			claimed_by = NULL,
			failure_class = target_failure_class,
			last_error_code = trim(target_error_code),
			updated_at = now()
		WHERE delivery_id = target_delivery_id
			AND claim_token = target_claim_token;
	END IF;

	RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.reconcile_expired_delivery_claims()
RETURNS TABLE(
	retry_scheduled_count INTEGER,
	ambiguous_failed_count INTEGER
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	retry_count INTEGER := 0;
	ambiguous_count INTEGER := 0;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	WITH expired AS MATERIALIZED (
		SELECT runtime.delivery_id
		FROM public.delivery_runtime AS runtime
		JOIN public.deliveries AS delivery
			ON delivery.id = runtime.delivery_id
			AND delivery.org_id = runtime.org_id
		WHERE delivery.status = 'claimed'
			AND runtime.claim_token IS NOT NULL
			AND runtime.claim_expires_at <= now()
			AND runtime.dispatch_started_at IS NULL
		FOR UPDATE OF runtime, delivery SKIP LOCKED
	), reset_delivery AS (
		UPDATE public.deliveries AS delivery
		SET status = 'scheduled',
			claimed_at = NULL,
			updated_at = now()
		FROM expired
		WHERE delivery.id = expired.delivery_id
		RETURNING delivery.id
	)
	UPDATE public.delivery_runtime AS runtime
	SET next_attempt_at = now(),
		claim_token = NULL,
		claim_expires_at = NULL,
		claimed_by = NULL,
		failure_class = 'retryable_pre_submit',
		last_error_code = 'claim_expired_before_dispatch',
		updated_at = now()
	FROM reset_delivery AS delivery
	WHERE runtime.delivery_id = delivery.id;
	GET DIAGNOSTICS retry_count = ROW_COUNT;

	WITH expired AS MATERIALIZED (
		SELECT runtime.delivery_id
		FROM public.delivery_runtime AS runtime
		JOIN public.deliveries AS delivery
			ON delivery.id = runtime.delivery_id
			AND delivery.org_id = runtime.org_id
		WHERE delivery.status = 'claimed'
			AND runtime.claim_token IS NOT NULL
			AND runtime.claim_expires_at <= now()
			AND runtime.dispatch_started_at IS NOT NULL
		FOR UPDATE OF runtime, delivery SKIP LOCKED
	), failed_delivery AS (
		UPDATE public.deliveries AS delivery
		SET status = 'failed',
			error = 'ambiguous_after_claim_expired',
			failed_at = now(),
			updated_at = now()
		FROM expired
		WHERE delivery.id = expired.delivery_id
		RETURNING delivery.id
	)
	UPDATE public.delivery_runtime AS runtime
	SET claim_token = NULL,
		claim_expires_at = NULL,
		claimed_by = NULL,
		failure_class = 'ambiguous_post_dispatch',
		last_error_code = 'claim_expired_after_dispatch',
		updated_at = now()
	FROM failed_delivery AS delivery
	WHERE runtime.delivery_id = delivery.id;
	GET DIAGNOSTICS ambiguous_count = ROW_COUNT;

	RETURN QUERY SELECT retry_count, ambiguous_count;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_delivery_dispatch(UUID, UUID)
	FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_delivery_submitted(UUID, UUID, TEXT)
	FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_delivery_failure(UUID, UUID, TEXT, TEXT)
	FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reconcile_expired_delivery_claims()
	FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.begin_delivery_dispatch(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_delivery_submitted(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_delivery_failure(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_expired_delivery_claims() TO service_role;
