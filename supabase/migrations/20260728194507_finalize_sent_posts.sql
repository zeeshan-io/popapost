-- Keep the publication state synchronized with provider-accepted deliveries.
-- Locking the parent serializes concurrent final destination submissions.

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
DECLARE
	target_post_id UUID;
	target_org_id UUID;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF nullif(trim(target_message_id), '') IS NULL
		OR char_length(target_message_id) > 1024 THEN
		RAISE EXCEPTION 'invalid provider message id';
	END IF;

	SELECT post.id, post.org_id
	INTO target_post_id, target_org_id
	FROM public.deliveries AS delivery
	JOIN public.delivery_runtime AS runtime
		ON runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
	JOIN public.post_channels AS post_channel
		ON post_channel.id = delivery.post_channel_id
		AND post_channel.org_id = delivery.org_id
	JOIN public.posts AS post
		ON post.id = post_channel.post_id
		AND post.org_id = post_channel.org_id
	WHERE delivery.id = target_delivery_id
		AND delivery.status = 'claimed'
		AND runtime.claim_token = target_claim_token
		AND runtime.dispatch_started_at IS NOT NULL
	FOR UPDATE OF post;

	IF target_post_id IS NULL THEN
		RETURN false;
	END IF;

	UPDATE public.deliveries AS delivery
	SET status = 'submitted',
		message_id = trim(target_message_id),
		submitted_at = now(),
		updated_at = now()
	FROM public.delivery_runtime AS runtime
	WHERE delivery.id = target_delivery_id
		AND delivery.org_id = target_org_id
		AND runtime.delivery_id = delivery.id
		AND runtime.org_id = delivery.org_id
		AND runtime.claim_token = target_claim_token
		AND runtime.dispatch_started_at IS NOT NULL
		AND delivery.status = 'claimed';

	IF NOT FOUND THEN
		RETURN false;
	END IF;

	UPDATE public.delivery_runtime
	SET claim_token = NULL,
		claim_expires_at = NULL,
		claimed_by = NULL,
		updated_at = now()
	WHERE delivery_id = target_delivery_id
		AND org_id = target_org_id
		AND claim_token = target_claim_token;

	UPDATE public.posts AS post
	SET status = 'sent',
		updated_at = now()
	WHERE post.id = target_post_id
		AND post.org_id = target_org_id
		AND post.status = 'scheduled'
		AND NOT EXISTS (
			SELECT 1
			FROM public.post_channels AS post_channel
			LEFT JOIN public.deliveries AS delivery
				ON delivery.post_channel_id = post_channel.id
				AND delivery.org_id = post_channel.org_id
			WHERE post_channel.post_id = post.id
				AND post_channel.org_id = post.org_id
				AND (
					delivery.id IS NULL
					OR delivery.status NOT IN ('submitted', 'delivered')
				)
		);

	RETURN true;
END;
$$;

UPDATE public.posts AS post
SET status = 'sent',
	updated_at = now()
WHERE post.status = 'scheduled'
	AND EXISTS (
		SELECT 1
		FROM public.post_channels AS post_channel
		WHERE post_channel.post_id = post.id
			AND post_channel.org_id = post.org_id
	)
	AND NOT EXISTS (
		SELECT 1
		FROM public.post_channels AS post_channel
		LEFT JOIN public.deliveries AS delivery
			ON delivery.post_channel_id = post_channel.id
			AND delivery.org_id = post_channel.org_id
		WHERE post_channel.post_id = post.id
			AND post_channel.org_id = post.org_id
			AND (
				delivery.id IS NULL
				OR delivery.status NOT IN ('submitted', 'delivered')
			)
	);

REVOKE ALL ON FUNCTION public.record_delivery_submitted(UUID, UUID, TEXT)
	FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_delivery_submitted(UUID, UUID, TEXT)
	TO service_role;
