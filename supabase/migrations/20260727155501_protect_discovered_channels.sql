-- Unselected discovery inventory can contain personal WhatsApp group metadata.
-- Only organization owners/admins may browse it; members see approved channels.

DROP POLICY IF EXISTS "members_can_view_channels" ON public.channels;

CREATE POLICY "members_can_view_selected_channels" ON public.channels
	FOR SELECT
	USING (
		org_id IN (SELECT public.user_admin_org_ids())
		OR (
			is_selected = true
			AND org_id IN (SELECT public.user_org_ids())
		)
	);
