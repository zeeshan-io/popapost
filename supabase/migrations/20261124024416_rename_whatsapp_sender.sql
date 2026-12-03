-- A label is editable display metadata, never a new sender identity.
CREATE FUNCTION public.rename_whatsapp_sender(target_id UUID,new_label TEXT,expected_label TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_org UUID; sender public.whatsapp_senders%ROWTYPE; cleaned TEXT;
BEGIN
  SELECT org_id INTO target_org FROM public.whatsapp_senders WHERE id=target_id;
  PERFORM private.lock_team_owner(target_org);
  SELECT * INTO sender FROM public.whatsapp_senders WHERE id=target_id FOR UPDATE;
  IF NOT FOUND OR NOT sender.enabled THEN RAISE EXCEPTION 'connection_changed' USING ERRCODE='22023'; END IF;
  cleaned:=trim(new_label);
  IF cleaned IS NULL OR char_length(cleaned) NOT BETWEEN 2 AND 80 OR cleaned ~ '[[:cntrl:]@]'
    OR cleaned ~ '[0-9]([[:space:]().+-]*[0-9]){5}' THEN
    RAISE EXCEPTION 'invalid_number_label' USING ERRCODE='22023';
  END IF;
  IF sender.label=cleaned THEN RETURN; END IF;
  IF sender.label IS DISTINCT FROM expected_label THEN RAISE EXCEPTION 'number_label_changed' USING ERRCODE='22023'; END IF;
  -- Do not alter the session ref, observation revision, groups or schedules.
  UPDATE public.whatsapp_senders SET label=cleaned WHERE id=target_id AND org_id=target_org;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'number_label_in_use' USING ERRCODE='22023';
END; $$;
REVOKE ALL ON FUNCTION public.rename_whatsapp_sender(UUID,TEXT,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rename_whatsapp_sender(UUID,TEXT,TEXT) TO authenticated;
