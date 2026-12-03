-- Serialize final grants with removal of the inviter's authorizing role.
CREATE FUNCTION private.lock_invitation_issuer(i private.manual_invitations) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF i.invited_by IS NULL THEN
  PERFORM pg_advisory_xact_lock(7134492);
  IF i.role<>'developer' OR EXISTS(SELECT 1 FROM private.platform_developers WHERE enabled) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
  RETURN;
 END IF;
 PERFORM 1 FROM private.platform_developers WHERE user_id=i.invited_by AND enabled FOR SHARE;
 IF FOUND THEN RETURN; END IF;
 IF i.role='admin' THEN
  PERFORM 1 FROM public.memberships WHERE org_id=i.org_id AND user_id=i.invited_by AND role IN('owner','admin') FOR SHARE;
  IF FOUND THEN RETURN; END IF;
 END IF;
 RAISE EXCEPTION 'invitation_unavailable';
END; $$;
REVOKE ALL ON FUNCTION private.lock_invitation_issuer(private.manual_invitations) FROM PUBLIC,anon,authenticated,service_role;


CREATE OR REPLACE FUNCTION private.complete_manual_invitation(supplied_hash TEXT,supplied_claim UUID) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE;
BEGIN
 SELECT * INTO i FROM private.manual_invitations WHERE token_hash=decode(supplied_hash,'hex') FOR UPDATE;
 IF auth.uid() IS NULL OR i.id IS NULL OR i.status<>'processing' OR i.claim_key IS DISTINCT FROM supplied_claim OR i.auth_user_id<>auth.uid() OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) THEN RAISE EXCEPTION 'invitation_unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND lower(email)=i.email AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 PERFORM private.lock_invitation_issuer(i);
 IF i.org_id IS NOT NULL THEN PERFORM 1 FROM public.organizations WHERE id=i.org_id FOR UPDATE; END IF;
 IF i.role='developer' THEN
  INSERT INTO private.platform_developers(user_id) VALUES(auth.uid()) ON CONFLICT(user_id) DO UPDATE SET enabled=true;
 ELSE
  IF i.role='owner' AND EXISTS(SELECT 1 FROM public.memberships WHERE org_id=i.org_id AND role='owner') THEN RAISE EXCEPTION 'workspace_already_owned'; END IF;
  INSERT INTO public.memberships(user_id,org_id,role) VALUES(auth.uid(),i.org_id,i.role);
 END IF;
 UPDATE private.manual_invitations SET status='accepted',accepted_at=clock_timestamp(),claim_key=NULL WHERE id=i.id;
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id,detail) VALUES(auth.uid(),i.org_id,'invitation_accepted',i.id,jsonb_build_object('role',i.role,'delivery','manual_link'));
 RETURN i.role;
END; $$;

CREATE OR REPLACE FUNCTION private.bind_manual_invitation(target_id UUID,target_user UUID,is_new BOOLEAN) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; u auth.users%ROWTYPE;
BEGIN
 PERFORM private.require_access_broker(); SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 SELECT * INTO u FROM auth.users WHERE id=target_user;
 IF i.id IS NULL OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) OR u.id IS NULL OR lower(u.email)<>i.email THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 IF is_new AND (u.email_confirmed_at IS NOT NULL OR coalesce(u.raw_app_meta_data->>'manual_activation','')<>'true' OR coalesce(u.raw_app_meta_data->>'activation_invitation_id','')<>i.id::TEXT) THEN RAISE EXCEPTION 'account_already_active'; END IF;
 IF i.ready AND (i.auth_user_id IS DISTINCT FROM target_user OR (NOT i.new_account AND is_new)) THEN RAISE EXCEPTION 'invitation_changed'; END IF;
 UPDATE private.manual_invitations SET auth_user_id=target_user,new_account=is_new,ready=true WHERE id=target_id;
END; $$;

CREATE OR REPLACE FUNCTION private.regenerate_manual_invitation(target_id UUID,new_hash TEXT) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE;
BEGIN
 SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 IF i.id IS NULL OR i.status='accepted' OR NOT private.can_issue_invitation(auth.uid(),i.org_id,i.role) OR (private.workspace_role(i.org_id)='admin' AND i.invited_by<>auth.uid()) THEN RAISE EXCEPTION 'invitation_permission_denied'; END IF;
 IF new_hash IS NULL OR new_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invalid_invitation'; END IF;
 UPDATE private.manual_invitations SET token_hash=decode(new_hash,'hex'),status='pending',invited_by=auth.uid(),claim_key=NULL,expires_at=clock_timestamp()+interval '7 days' WHERE id=target_id;
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id) VALUES(auth.uid(),i.org_id,'invitation_regenerated',i.id);
END; $$;
