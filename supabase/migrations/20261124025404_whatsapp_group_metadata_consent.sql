-- Group metadata is required by GOWS discovery. Incoming message storage
-- remains disabled. Existing connections require explicit owner consent.
ALTER TABLE public.whatsapp_senders
  ADD COLUMN group_metadata_policy TEXT CHECK (group_metadata_policy='2026-11-23-groups-v1'),
  ADD COLUMN group_metadata_accepted_by UUID REFERENCES auth.users(id),
  ADD COLUMN group_metadata_accepted_at TIMESTAMPTZ,
  ADD CONSTRAINT whatsapp_group_metadata_consent_complete CHECK (
    (group_metadata_policy IS NULL AND group_metadata_accepted_by IS NULL AND group_metadata_accepted_at IS NULL)
    OR (group_metadata_policy IS NOT NULL AND group_metadata_accepted_by IS NOT NULL AND group_metadata_accepted_at IS NOT NULL)
  );
GRANT SELECT (group_metadata_accepted_at) ON public.whatsapp_senders TO authenticated;

CREATE FUNCTION public.accept_whatsapp_group_metadata(target_id UUID,accepted_policy TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_org UUID;
BEGIN
  SELECT org_id INTO target_org FROM public.whatsapp_senders WHERE id=target_id;
  PERFORM private.lock_team_owner(target_org);
  IF accepted_policy IS DISTINCT FROM '2026-11-23-groups-v1' THEN
    RAISE EXCEPTION 'group_metadata_policy_required' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.whatsapp_senders WHERE id=target_id AND org_id=target_org AND enabled FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'connection_changed' USING ERRCODE='22023'; END IF;
  UPDATE public.whatsapp_senders SET group_metadata_policy=accepted_policy,
    group_metadata_accepted_by=auth.uid(),group_metadata_accepted_at=clock_timestamp()
    WHERE id=target_id AND org_id=target_org AND group_metadata_accepted_at IS NULL;
END; $$;
REVOKE ALL ON FUNCTION public.accept_whatsapp_group_metadata(UUID,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accept_whatsapp_group_metadata(UUID,TEXT) TO authenticated;
