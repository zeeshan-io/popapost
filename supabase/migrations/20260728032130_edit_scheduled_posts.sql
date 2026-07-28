-- Allow an authorized author or organization admin to edit a scheduled post
-- before delivery processing starts. Replacement media remains immutable and
-- each save is guarded by optimistic concurrency plus an idempotency key.

ALTER TABLE public.posts
	ADD COLUMN last_edit_key UUID;

CREATE POLICY "members_can_upload_scheduled_post_edits" ON storage.objects
	FOR INSERT
	TO authenticated
	WITH CHECK (
		bucket_id = 'post-media'
		AND array_length(storage.foldername(name), 1) = 2
		AND storage.filename(name) ~* '^edit-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
		AND EXISTS (
			SELECT 1
			FROM public.posts AS post
			WHERE post.org_id::TEXT = (storage.foldername(name))[1]
				AND post.id::TEXT = (storage.foldername(name))[2]
				AND post.status = 'scheduled'
				AND (
					post.created_by = auth.uid()
					OR post.org_id IN (SELECT public.user_admin_org_ids())
				)
				AND NOT EXISTS (
					SELECT 1
					FROM public.post_channels AS post_channel
					JOIN public.deliveries AS delivery
						ON delivery.post_channel_id = post_channel.id
					WHERE post_channel.post_id = post.id
						AND post_channel.org_id = post.org_id
				)
		)
	);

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

	IF next_image_path IS NULL OR NOT EXISTS (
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
