-- Private, immutable JPEG storage for scheduled publications.
INSERT INTO storage.buckets (
	id,
	name,
	public,
	file_size_limit,
	allowed_mime_types
)
VALUES (
	'post-media',
	'post-media',
	false,
	6291456,
	ARRAY['image/jpeg']::TEXT[]
)
ON CONFLICT (id) DO UPDATE SET
	public = false,
	file_size_limit = EXCLUDED.file_size_limit,
	allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "members_can_read_post_media" ON storage.objects
	FOR SELECT
	TO authenticated
	USING (
		bucket_id = 'post-media'
		AND array_length(storage.foldername(name), 1) = 2
		AND EXISTS (
			SELECT 1
			FROM public.user_org_ids() AS allowed_org(org_id)
			WHERE allowed_org.org_id::TEXT = (storage.foldername(name))[1]
		)
	);

CREATE POLICY "members_can_upload_own_post_media" ON storage.objects
	FOR INSERT
	TO authenticated
	WITH CHECK (
		bucket_id = 'post-media'
		AND array_length(storage.foldername(name), 1) = 2
		AND storage.filename(name) = 'image.jpg'
		AND EXISTS (
			SELECT 1
			FROM public.posts AS post
			WHERE post.org_id::TEXT = (storage.foldername(name))[1]
				AND post.id::TEXT = (storage.foldername(name))[2]
				AND post.created_by = auth.uid()
				AND post.status = 'draft'
		)
	);

CREATE POLICY "members_can_delete_own_post_media" ON storage.objects
	FOR DELETE
	TO authenticated
	USING (
		bucket_id = 'post-media'
		AND array_length(storage.foldername(name), 1) = 2
		AND EXISTS (
			SELECT 1
			FROM public.posts AS post
			WHERE post.org_id::TEXT = (storage.foldername(name))[1]
				AND post.id::TEXT = (storage.foldername(name))[2]
				AND (
					post.created_by = auth.uid()
					OR post.org_id IN (SELECT public.user_admin_org_ids())
				)
		)
	);

CREATE OR REPLACE FUNCTION public.prepare_post_draft(
	target_org_id UUID,
	target_submission_key UUID
)
RETURNS TABLE(post_id UUID, image_path TEXT)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	draft_id UUID;
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM public.user_org_ids() AS allowed_org(org_id)
		WHERE allowed_org.org_id = target_org_id
	) THEN
		RAISE EXCEPTION 'Not authorized to create posts for this organization';
	END IF;

	INSERT INTO public.posts (
		org_id,
		status,
		created_by,
		submission_key
	)
	VALUES (
		target_org_id,
		'draft',
		auth.uid(),
		target_submission_key
	)
	ON CONFLICT (org_id, submission_key) DO NOTHING;

	SELECT post.id
	INTO draft_id
	FROM public.posts AS post
	WHERE post.org_id = target_org_id
		AND post.submission_key = target_submission_key
		AND post.created_by = auth.uid()
		AND post.status = 'draft';

	IF draft_id IS NULL THEN
		RAISE EXCEPTION 'The post draft is unavailable';
	END IF;

	UPDATE public.posts
	SET image_path = target_org_id::TEXT || '/' || draft_id::TEXT || '/image.jpg',
		updated_at = now()
	WHERE id = draft_id;

	RETURN QUERY
	SELECT
		draft_id,
		target_org_id::TEXT || '/' || draft_id::TEXT || '/image.jpg';
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_post(
	target_post_id UUID,
	post_title TEXT,
	post_caption TEXT,
	target_channel_ids UUID[],
	target_scheduled_at TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	draft public.posts%ROWTYPE;
	expected_image_path TEXT;
	unique_channel_count INTEGER;
BEGIN
	SELECT post.*
	INTO draft
	FROM public.posts AS post
	WHERE post.id = target_post_id
		AND post.created_by = auth.uid();

	IF draft.id IS NULL THEN
		RAISE EXCEPTION 'The post draft is unavailable';
	END IF;

	IF draft.status = 'scheduled' THEN
		RETURN draft.id;
	END IF;

	IF draft.status <> 'draft' THEN
		RAISE EXCEPTION 'Only draft posts can be scheduled';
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
			AND channel.org_id = draft.org_id
			AND channel.platform = 'whatsapp'
			AND channel.is_active = true
			AND channel.is_selected = true
	) <> cardinality(target_channel_ids) THEN
		RAISE EXCEPTION 'One or more publishing channels are unavailable';
	END IF;

	expected_image_path := draft.org_id::TEXT || '/' || draft.id::TEXT || '/image.jpg';

	IF draft.image_path IS DISTINCT FROM expected_image_path OR NOT EXISTS (
		SELECT 1
		FROM storage.objects AS object
		WHERE object.bucket_id = 'post-media'
			AND object.name = expected_image_path
	) THEN
		RAISE EXCEPTION 'The post image is unavailable';
	END IF;

	UPDATE public.posts
	SET title = nullif(trim(post_title), ''),
		caption = trim(post_caption),
		status = 'scheduled',
		updated_at = now()
	WHERE id = draft.id;

	INSERT INTO public.post_channels (
		post_id,
		channel_id,
		org_id,
		scheduled_at
	)
	SELECT
		draft.id,
		channel_id,
		draft.org_id,
		target_scheduled_at
	FROM unnest(target_channel_ids) AS channel_id
	ON CONFLICT (post_id, channel_id) DO NOTHING;

	RETURN draft.id;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_post_draft(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prepare_post_draft(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.finalize_post(UUID, TEXT, TEXT, UUID[], TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_post(UUID, TEXT, TEXT, UUID[], TIMESTAMPTZ) TO authenticated;
