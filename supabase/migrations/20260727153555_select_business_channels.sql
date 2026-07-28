-- Separate provider discovery from business-approved publishing destinations.
-- Sync continues to maintain the complete inventory while operators explicitly
-- choose which groups appear in the Channels UI and Create Post flow.

ALTER TABLE public.channels
	ADD COLUMN is_selected BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX channels_selected_whatsapp_idx
	ON public.channels (org_id, name)
	WHERE platform = 'whatsapp' AND is_selected = true;

CREATE OR REPLACE FUNCTION public.set_whatsapp_channel_selected(
	target_channel_id UUID,
	selected BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	target_org_id UUID;
BEGIN
	SELECT channel.org_id
	INTO target_org_id
	FROM public.channels AS channel
	WHERE channel.id = target_channel_id
		AND channel.platform = 'whatsapp';

	IF target_org_id IS NULL OR NOT EXISTS (
		SELECT 1
		FROM public.user_admin_org_ids() AS allowed_org(org_id)
		WHERE allowed_org.org_id = target_org_id
	) THEN
		RAISE EXCEPTION 'Not authorized to manage this WhatsApp channel';
	END IF;

	IF selected AND NOT EXISTS (
		SELECT 1
		FROM public.channels AS channel
		WHERE channel.id = target_channel_id
			AND channel.is_active = true
	) THEN
		RAISE EXCEPTION 'Unavailable WhatsApp channels cannot be selected';
	END IF;

	UPDATE public.channels
	SET is_selected = selected,
		updated_at = now()
	WHERE id = target_channel_id
		AND platform = 'whatsapp';
END;
$$;

REVOKE ALL ON FUNCTION public.set_whatsapp_channel_selected(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_whatsapp_channel_selected(UUID, BOOLEAN) TO authenticated;
