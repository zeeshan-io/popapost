-- Align publication persistence with the Create Post domain contract.
-- Existing tables are empty, so constraints can be introduced without a data migration.

ALTER TABLE public.posts
	ADD COLUMN submission_key UUID NOT NULL DEFAULT gen_random_uuid(),
	ADD CONSTRAINT posts_org_submission_key_unique UNIQUE (org_id, submission_key),
	ADD CONSTRAINT posts_id_org_unique UNIQUE (id, org_id),
	ADD CONSTRAINT posts_title_length CHECK (title IS NULL OR char_length(title) <= 120),
	ADD CONSTRAINT posts_caption_length CHECK (caption IS NULL OR char_length(caption) <= 4096),
	ADD CONSTRAINT scheduled_posts_are_complete CHECK (
		status <> 'scheduled'
		OR (
			nullif(trim(caption), '') IS NOT NULL
			AND nullif(trim(image_path), '') IS NOT NULL
		)
	);

ALTER TABLE public.channels
	ADD CONSTRAINT channels_id_org_unique UNIQUE (id, org_id);

ALTER TABLE public.post_channels
	ALTER COLUMN scheduled_at SET NOT NULL,
	ADD CONSTRAINT post_channels_post_org_fk
		FOREIGN KEY (post_id, org_id)
		REFERENCES public.posts(id, org_id)
		ON DELETE CASCADE,
	ADD CONSTRAINT post_channels_channel_org_fk
		FOREIGN KEY (channel_id, org_id)
		REFERENCES public.channels(id, org_id)
		ON DELETE CASCADE;

DROP POLICY IF EXISTS "members_can_create_posts" ON public.posts;
CREATE POLICY "members_can_create_own_drafts" ON public.posts
	FOR INSERT
	WITH CHECK (
		org_id IN (SELECT public.user_org_ids())
		AND created_by = auth.uid()
		AND status = 'draft'
	);

DROP POLICY IF EXISTS "members_can_update_own_posts" ON public.posts;
CREATE POLICY "members_can_update_own_posts" ON public.posts
	FOR UPDATE
	USING (
		org_id IN (SELECT public.user_org_ids())
		AND (
			created_by = auth.uid()
			OR org_id IN (SELECT public.user_admin_org_ids())
		)
	)
	WITH CHECK (
		org_id IN (SELECT public.user_org_ids())
		AND (
			created_by = auth.uid()
			OR org_id IN (SELECT public.user_admin_org_ids())
		)
	);

DROP POLICY IF EXISTS "members_can_manage_post_channels" ON public.post_channels;

CREATE POLICY "members_can_create_own_post_channels" ON public.post_channels
	FOR INSERT
	WITH CHECK (
		org_id IN (SELECT public.user_org_ids())
		AND EXISTS (
			SELECT 1
			FROM public.posts AS post
			WHERE post.id = post_id
				AND post.org_id = org_id
				AND (
					post.created_by = auth.uid()
					OR post.org_id IN (SELECT public.user_admin_org_ids())
				)
		)
		AND EXISTS (
			SELECT 1
			FROM public.channels AS channel
			WHERE channel.id = channel_id
				AND channel.org_id = org_id
				AND channel.platform = 'whatsapp'
				AND channel.is_active = true
				AND channel.is_selected = true
		)
	);

CREATE POLICY "members_can_delete_own_post_channels" ON public.post_channels
	FOR DELETE
	USING (
		org_id IN (SELECT public.user_org_ids())
		AND EXISTS (
			SELECT 1
			FROM public.posts AS post
			WHERE post.id = post_id
				AND post.org_id = org_id
				AND (
					post.created_by = auth.uid()
					OR post.org_id IN (SELECT public.user_admin_org_ids())
				)
		)
	);
