-- Text-only messages share the same immutable snapshot and dispatch fences.
ALTER TABLE public.delivery_payloads ALTER COLUMN image_path DROP NOT NULL,
  DROP CONSTRAINT delivery_payloads_image_path_check,
  ADD COLUMN message_kind TEXT NOT NULL DEFAULT 'image' CHECK(message_kind IN('image','text')),
  ADD CONSTRAINT delivery_payload_media_matches_kind CHECK(
    (message_kind='text' AND image_path IS NULL) OR
    (message_kind='image' AND image_path IS NOT NULL AND char_length(image_path) BETWEEN 1 AND 1024));

DROP FUNCTION public.claim_sender_deliveries(TEXT,INTEGER,INTEGER);
CREATE FUNCTION public.claim_sender_deliveries(
	target_worker_id TEXT,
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
	post_message_kind TEXT,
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

	IF target_batch_size NOT BETWEEN 1 AND 25 THEN
		RAISE EXCEPTION 'batch size must be between 1 and 25';
	END IF;

	IF target_lease_seconds NOT BETWEEN 15 AND 300 THEN
		RAISE EXCEPTION 'lease seconds must be between 15 and 300';
	END IF;

	PERFORM public.hold_unavailable_due_destinations();

	FOR due_post IN
		SELECT post.id, post.org_id, post.caption, post.image_path, post.sender_id
		FROM public.posts AS post
        JOIN public.whatsapp_senders AS sender ON sender.id = post.sender_id AND sender.org_id = post.org_id
		WHERE post.status = 'scheduled' AND sender.enabled AND sender.state = 'working' AND sender.checked_at > clock_timestamp() - interval '60 seconds'
			AND EXISTS (
				SELECT 1
				FROM public.post_channels AS post_channel
				WHERE post_channel.post_id = post.id
					AND post_channel.org_id = post.org_id
					AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
			)
			AND NOT EXISTS (
				SELECT 1
				FROM public.post_channels AS post_channel
				JOIN public.channels AS channel
					ON channel.id = post_channel.channel_id
					AND channel.org_id = post_channel.org_id
				WHERE post_channel.post_id = post.id
					AND post_channel.org_id = post.org_id
					AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
					AND (
						channel.platform <> 'whatsapp'
						OR nullif(trim(channel.external_id), '') IS NULL
					)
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
				AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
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
				image_path,
				message_kind
			)
			SELECT
				delivery.id,
				delivery.org_id,
				due_post.id,
				'whatsapp',
				(SELECT session_ref FROM public.whatsapp_senders WHERE id = due_post.sender_id),
				trim(channel.external_id),
				due_post.caption,
				due_post.image_path,
				CASE WHEN due_post.image_path IS NULL THEN 'text' ELSE 'image' END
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
		JOIN public.delivery_payloads AS route ON route.delivery_id = delivery.id AND route.org_id = delivery.org_id
        JOIN public.posts AS post ON post.id = route.post_id AND post.org_id = route.org_id
        JOIN public.whatsapp_senders AS sender ON sender.id = post.sender_id AND sender.org_id = post.org_id
        JOIN public.post_channels AS destination ON destination.id = delivery.post_channel_id AND destination.org_id = delivery.org_id
        WHERE delivery.status = 'scheduled' AND post.status = 'scheduled' AND sender.enabled AND sender.state = 'working'
          AND sender.checked_at > clock_timestamp() - interval '60 seconds' AND route.provider_session_ref = sender.session_ref
          AND runtime.hold_reason IS NULL AND destination.hold_reason IS NULL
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
		payload.message_kind,
		runtime.attempt_count
	FROM claimed_runtime AS runtime
	JOIN public.delivery_payloads AS payload
		ON payload.delivery_id = runtime.delivery_id
		AND payload.org_id = runtime.org_id
	ORDER BY runtime.delivery_id;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_sender_deliveries(
	TEXT,
	INTEGER,
	INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_sender_deliveries(
	TEXT,
	INTEGER,
	INTEGER
) TO service_role;


CREATE OR REPLACE FUNCTION public.update_scheduled_post(
	target_post_id UUID,
	target_edit_key UUID,
	target_expected_updated_at TIMESTAMPTZ,
	post_title TEXT,
	post_caption TEXT,
	target_channel_ids UUID[],
	target_scheduled_at TIMESTAMPTZ,
	target_replacement_image_path TEXT DEFAULT NULL
)
RETURNS TABLE(
	updated_post_id UUID,
	replaced_image_path TEXT,
	post_updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	scheduled_post public.posts%ROWTYPE;
	unique_channel_count INTEGER;
	next_image_path TEXT;
	previous_image_path TEXT;
	next_updated_at TIMESTAMPTZ;
BEGIN
	SELECT post.*
	INTO scheduled_post
	FROM public.posts AS post
	WHERE post.id = target_post_id
		AND post.org_id IN (SELECT public.user_org_ids())
		AND (
			post.created_by = auth.uid()
			OR post.org_id IN (SELECT public.user_admin_org_ids())
		)
	FOR UPDATE;

	IF scheduled_post.id IS NULL THEN
		RAISE EXCEPTION 'The scheduled post is unavailable';
	END IF;

	-- A replay of the most recent completed edit is safe and has no side effects.
	IF scheduled_post.last_edit_key = target_edit_key THEN
		RETURN QUERY
		SELECT scheduled_post.id, NULL::TEXT, scheduled_post.updated_at;
		RETURN;
	END IF;

	IF scheduled_post.status <> 'scheduled' THEN
		RAISE EXCEPTION 'Only scheduled posts can be edited';
	END IF;

	IF EXISTS (
		SELECT 1
		FROM public.post_channels AS post_channel
		JOIN public.deliveries AS delivery
			ON delivery.post_channel_id = post_channel.id
		WHERE post_channel.post_id = scheduled_post.id
			AND post_channel.org_id = scheduled_post.org_id
	) THEN
		RAISE EXCEPTION 'This post can no longer be edited because delivery processing has started';
	END IF;

	IF scheduled_post.updated_at IS DISTINCT FROM target_expected_updated_at THEN
		RAISE EXCEPTION 'This post was changed after the editor was opened';
	END IF;

	IF nullif(trim(post_caption), '') IS NULL
		OR char_length(trim(post_caption)) > 4096 THEN
		RAISE EXCEPTION 'The caption is invalid';
	END IF;

	IF post_title IS NOT NULL AND char_length(trim(post_title)) > 120 THEN
		RAISE EXCEPTION 'The title is invalid';
	END IF;

	IF target_scheduled_at <= now() THEN
		RAISE EXCEPTION 'The scheduled time must be in the future';
	END IF;

	IF coalesce(cardinality(target_channel_ids), 0) = 0 THEN
		RAISE EXCEPTION 'At least one publishing channel is required';
	END IF;

	SELECT count(DISTINCT channel_id)
	INTO unique_channel_count
	FROM unnest(target_channel_ids) AS channel_id;

	IF unique_channel_count <> cardinality(target_channel_ids) THEN
		RAISE EXCEPTION 'Publishing channels must be unique';
	END IF;

	IF (
		SELECT count(*)
		FROM public.channels AS channel
		WHERE channel.id = ANY(target_channel_ids)
			AND channel.org_id = scheduled_post.org_id
			AND channel.platform = 'whatsapp'
			AND channel.is_active = true
			AND channel.is_selected = true
	) <> cardinality(target_channel_ids) THEN
		RAISE EXCEPTION 'One or more publishing channels are unavailable';
	END IF;

	next_image_path := coalesce(
		target_replacement_image_path,
		scheduled_post.image_path
	);

	IF target_replacement_image_path IS NOT NULL AND (
		target_replacement_image_path !~* (
			'^'
			|| scheduled_post.org_id::TEXT
			|| '/'
			|| scheduled_post.id::TEXT
			|| '/edit-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
		)
	) THEN
		RAISE EXCEPTION 'The replacement image path is invalid';
	END IF;

	IF next_image_path IS NOT NULL AND NOT EXISTS (
		SELECT 1
		FROM storage.objects AS object
		WHERE object.bucket_id = 'post-media'
			AND object.name = next_image_path
	) THEN
		RAISE EXCEPTION 'The post image is unavailable';
	END IF;

	previous_image_path := CASE
		WHEN target_replacement_image_path IS NOT NULL
			AND target_replacement_image_path IS DISTINCT FROM scheduled_post.image_path
		THEN scheduled_post.image_path
		ELSE NULL
	END;
	next_updated_at := now();

	UPDATE public.posts
	SET title = nullif(trim(post_title), ''),
		caption = trim(post_caption),
		image_path = next_image_path,
		last_edit_key = target_edit_key,
		updated_at = next_updated_at
	WHERE id = scheduled_post.id;

	DELETE FROM public.post_channels
	WHERE post_id = scheduled_post.id
		AND org_id = scheduled_post.org_id;

	INSERT INTO public.post_channels (
		post_id,
		channel_id,
		org_id,
		scheduled_at
	)
	SELECT
		scheduled_post.id,
		channel_id,
		scheduled_post.org_id,
		target_scheduled_at
	FROM unnest(target_channel_ids) AS channel_id;

	RETURN QUERY
	SELECT scheduled_post.id, previous_image_path, next_updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.update_scheduled_post(
	UUID,
	UUID,
	TIMESTAMPTZ,
	TEXT,
	TEXT,
	UUID[],
	TIMESTAMPTZ,
	TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_scheduled_post(
	UUID,
	UUID,
	TIMESTAMPTZ,
	TEXT,
	TEXT,
	UUID[],
	TIMESTAMPTZ,
	TEXT
) TO authenticated;
