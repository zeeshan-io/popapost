-- Validate provider data before reconciling it into organization channels.
-- This replaces the existing function without changing its public contract.

CREATE OR REPLACE FUNCTION public.sync_whatsapp_channels(
	target_org_id UUID,
	discovered_groups JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	synced_count INTEGER;
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM public.user_admin_org_ids() AS allowed_org(org_id)
		WHERE allowed_org.org_id = target_org_id
	) THEN
		RAISE EXCEPTION 'Not authorized to manage channels for this organization';
	END IF;

	IF jsonb_typeof(discovered_groups) IS DISTINCT FROM 'array' THEN
		RAISE EXCEPTION 'Discovered groups must be a JSON array';
	END IF;

	IF EXISTS (
		SELECT 1
		FROM jsonb_to_recordset(discovered_groups) AS group_record(
			jid TEXT,
			name TEXT,
			participant_count INTEGER
		)
		WHERE nullif(trim(group_record.jid), '') IS NULL
			OR trim(group_record.jid) !~ '^[0-9]+(-[0-9]+)?@g[.]us$'
			OR nullif(trim(group_record.name), '') IS NULL
			OR coalesce(group_record.participant_count, 0) < 0
	) THEN
		RAISE EXCEPTION 'Discovered groups contain an invalid WhatsApp group record';
	END IF;

	UPDATE public.channels
	SET is_active = false, updated_at = now()
	WHERE org_id = target_org_id
		AND platform = 'whatsapp'
		AND is_active = true;

	INSERT INTO public.channels (
		org_id,
		platform,
		name,
		external_id,
		metadata,
		is_active,
		updated_at
	)
	SELECT DISTINCT ON (trim(group_record.jid))
		target_org_id,
		'whatsapp',
		trim(group_record.name),
		trim(group_record.jid),
		jsonb_build_object(
			'participant_count',
			greatest(coalesce(group_record.participant_count, 0), 0)
		),
		true,
		now()
	FROM jsonb_to_recordset(discovered_groups) AS group_record(
		jid TEXT,
		name TEXT,
		participant_count INTEGER
	)
	ORDER BY trim(group_record.jid), trim(group_record.name)
	ON CONFLICT (org_id, platform, external_id) WHERE external_id IS NOT NULL
	DO UPDATE SET
		name = EXCLUDED.name,
		metadata = EXCLUDED.metadata,
		is_active = true,
		updated_at = now();

	GET DIAGNOSTICS synced_count = ROW_COUNT;
	RETURN synced_count;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_whatsapp_channels(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_whatsapp_channels(UUID, JSONB) TO authenticated;
