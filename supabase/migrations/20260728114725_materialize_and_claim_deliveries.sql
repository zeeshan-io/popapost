-- Materialize due WhatsApp destinations exactly once and claim a bounded batch.
-- The parent post lock serializes this operation with scheduled-post editing.

ALTER TABLE public.post_channels
	ADD CONSTRAINT post_channels_id_org_unique UNIQUE (id, org_id);

ALTER TABLE public.deliveries
	DROP CONSTRAINT deliveries_post_channel_id_fkey,
	ADD CONSTRAINT deliveries_post_channel_id_unique UNIQUE (post_channel_id),
	ADD CONSTRAINT deliveries_post_channel_org_fk
		FOREIGN KEY (post_channel_id, org_id)
		REFERENCES public.post_channels(id, org_id)
		ON DELETE RESTRICT,
	ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE public.delivery_payloads (
	delivery_id UUID PRIMARY KEY
		REFERENCES public.deliveries(id) ON DELETE CASCADE,
	org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
	post_id UUID NOT NULL,
	platform TEXT NOT NULL CHECK (platform = 'whatsapp'),
	provider_session_ref TEXT NOT NULL CHECK (
		char_length(provider_session_ref) BETWEEN 1 AND 120
	),
	provider_destination TEXT NOT NULL CHECK (
		char_length(provider_destination) BETWEEN 1 AND 255
	),
	caption TEXT NOT NULL CHECK (char_length(caption) BETWEEN 1 AND 4096),
	image_path TEXT NOT NULL CHECK (char_length(image_path) BETWEEN 1 AND 1024),
	created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	CONSTRAINT delivery_payloads_post_org_fk
		FOREIGN KEY (post_id, org_id)
		REFERENCES public.posts(id, org_id)
		ON DELETE RESTRICT
);

ALTER TABLE public.delivery_payloads ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.delivery_runtime (
	delivery_id UUID PRIMARY KEY
		REFERENCES public.deliveries(id) ON DELETE CASCADE,
	org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
	attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
	next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	claim_token UUID,
	claim_expires_at TIMESTAMPTZ,
	claimed_by TEXT CHECK (claimed_by IS NULL OR char_length(claimed_by) BETWEEN 1 AND 120),
	failure_class TEXT CHECK (
		failure_class IS NULL
		OR failure_class IN (
			'retryable_pre_submit',
			'terminal_pre_submit',
			'ambiguous_post_dispatch'
		)
	),
	last_error_code TEXT CHECK (
		last_error_code IS NULL OR char_length(last_error_code) <= 120
	),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	CONSTRAINT delivery_runtime_claim_complete CHECK (
		(claim_token IS NULL AND claim_expires_at IS NULL AND claimed_by IS NULL)
		OR (claim_token IS NOT NULL AND claim_expires_at IS NOT NULL AND claimed_by IS NOT NULL)
	)
);

ALTER TABLE public.delivery_runtime ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_delivery_runtime_claimable
	ON public.delivery_runtime(next_attempt_at, delivery_id);

REVOKE ALL ON TABLE public.delivery_payloads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.delivery_runtime FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.delivery_payloads TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.delivery_runtime TO service_role;

CREATE OR REPLACE FUNCTION public.materialize_and_claim_due_deliveries(
	target_worker_id TEXT,
	target_session_ref TEXT,
	target_batch_size INTEGER DEFAULT 10,
	target_lease_seconds INTEGER DEFAULT 60
)
RETURNS TABLE(
	claimed_delivery_id UUID,
	claimed_org_id UUID,
	claimed_token UUID,
	claimed_until TIMESTAMPTZ,
	provider_session_ref TEXT,
	provider_destination TEXT,
	post_caption TEXT,
	post_image_path TEXT,
	attempt_count INTEGER
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	due_post RECORD;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF nullif(trim(target_worker_id), '') IS NULL
		OR char_length(target_worker_id) > 120 THEN
		RAISE EXCEPTION 'invalid worker id';
	END IF;

	IF nullif(trim(target_session_ref), '') IS NULL
		OR char_length(target_session_ref) > 120 THEN
		RAISE EXCEPTION 'invalid provider session reference';
	END IF;

	IF target_batch_size NOT BETWEEN 1 AND 25 THEN
		RAISE EXCEPTION 'batch size must be between 1 and 25';
	END IF;

	IF target_lease_seconds NOT BETWEEN 15 AND 300 THEN
		RAISE EXCEPTION 'lease seconds must be between 15 and 300';
	END IF;

	FOR due_post IN
		SELECT post.id, post.org_id, post.caption, post.image_path
		FROM public.posts AS post
		WHERE post.status = 'scheduled'
			AND EXISTS (
				SELECT 1
				FROM public.post_channels AS post_channel
				WHERE post_channel.post_id = post.id
					AND post_channel.org_id = post.org_id
					AND post_channel.scheduled_at <= now()
			)
		ORDER BY (
			SELECT min(post_channel.scheduled_at)
			FROM public.post_channels AS post_channel
			WHERE post_channel.post_id = post.id
				AND post_channel.org_id = post.org_id
		), post.id
		LIMIT target_batch_size
		FOR UPDATE OF post SKIP LOCKED
	LOOP
		IF EXISTS (
			SELECT 1
			FROM public.post_channels AS post_channel
			JOIN public.channels AS channel
				ON channel.id = post_channel.channel_id
				AND channel.org_id = post_channel.org_id
			WHERE post_channel.post_id = due_post.id
				AND post_channel.org_id = due_post.org_id
				AND post_channel.scheduled_at <= now()
				AND (
					channel.platform <> 'whatsapp'
					OR nullif(trim(channel.external_id), '') IS NULL
				)
		) THEN
			RAISE EXCEPTION 'due post has an invalid WhatsApp destination';
		END IF;

		WITH inserted_delivery AS (
			INSERT INTO public.deliveries (
				org_id,
				post_channel_id,
				status
			)
			SELECT
				post_channel.org_id,
				post_channel.id,
				'scheduled'
			FROM public.post_channels AS post_channel
			WHERE post_channel.post_id = due_post.id
				AND post_channel.org_id = due_post.org_id
				AND post_channel.scheduled_at <= now()
			ON CONFLICT (post_channel_id) DO NOTHING
			RETURNING id, org_id, post_channel_id
		), inserted_payload AS (
			INSERT INTO public.delivery_payloads (
				delivery_id,
				org_id,
				post_id,
				platform,
				provider_session_ref,
				provider_destination,
				caption,
				image_path
			)
			SELECT
				delivery.id,
				delivery.org_id,
				due_post.id,
				'whatsapp',
				trim(target_session_ref),
				trim(channel.external_id),
				due_post.caption,
				due_post.image_path
			FROM inserted_delivery AS delivery
			JOIN public.post_channels AS post_channel
				ON post_channel.id = delivery.post_channel_id
				AND post_channel.org_id = delivery.org_id
			JOIN public.channels AS channel
				ON channel.id = post_channel.channel_id
				AND channel.org_id = post_channel.org_id
			RETURNING delivery_id, org_id
		)
		INSERT INTO public.delivery_runtime (
			delivery_id,
			org_id,
			next_attempt_at
		)
		SELECT delivery_id, org_id, now()
		FROM inserted_payload;
	END LOOP;

	RETURN QUERY
	WITH claimable AS MATERIALIZED (
		SELECT delivery.id
		FROM public.deliveries AS delivery
		JOIN public.delivery_runtime AS runtime
			ON runtime.delivery_id = delivery.id
			AND runtime.org_id = delivery.org_id
		WHERE delivery.status = 'scheduled'
			AND runtime.next_attempt_at <= now()
			AND runtime.claim_token IS NULL
		ORDER BY runtime.next_attempt_at, delivery.created_at, delivery.id
		LIMIT target_batch_size
		FOR UPDATE OF delivery, runtime SKIP LOCKED
	), claimed_deliveries AS (
		UPDATE public.deliveries AS delivery
		SET status = 'claimed',
			claimed_at = now(),
			updated_at = now()
		FROM claimable
		WHERE delivery.id = claimable.id
			AND delivery.status = 'scheduled'
		RETURNING delivery.id, delivery.org_id
	), claimed_runtime AS (
		UPDATE public.delivery_runtime AS runtime
		SET attempt_count = runtime.attempt_count + 1,
			claim_token = gen_random_uuid(),
			claim_expires_at = now() + make_interval(secs => target_lease_seconds),
			claimed_by = trim(target_worker_id),
			failure_class = NULL,
			last_error_code = NULL,
			updated_at = now()
		FROM claimed_deliveries AS delivery
		WHERE runtime.delivery_id = delivery.id
			AND runtime.org_id = delivery.org_id
		RETURNING
			runtime.delivery_id,
			runtime.org_id,
			runtime.claim_token,
			runtime.claim_expires_at,
			runtime.attempt_count
	)
	SELECT
		runtime.delivery_id,
		runtime.org_id,
		runtime.claim_token,
		runtime.claim_expires_at,
		payload.provider_session_ref,
		payload.provider_destination,
		payload.caption,
		payload.image_path,
		runtime.attempt_count
	FROM claimed_runtime AS runtime
	JOIN public.delivery_payloads AS payload
		ON payload.delivery_id = runtime.delivery_id
		AND payload.org_id = runtime.org_id
	ORDER BY runtime.delivery_id;
END;
$$;

REVOKE ALL ON FUNCTION public.materialize_and_claim_due_deliveries(
	TEXT,
	TEXT,
	INTEGER,
	INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.materialize_and_claim_due_deliveries(
	TEXT,
	TEXT,
	INTEGER,
	INTEGER
) TO service_role;
