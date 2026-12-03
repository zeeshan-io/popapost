-- Manually delivered, hashed, expiring credentials. No SMTP is called.
CREATE TABLE private.manual_invitations (
 id UUID PRIMARY KEY, org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
 email TEXT NOT NULL CHECK(email=lower(trim(email)) AND char_length(email)<=254 AND email~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 role TEXT NOT NULL CHECK(role IN('developer','owner','admin')), token_hash BYTEA NOT NULL UNIQUE CHECK(octet_length(token_hash)=32),
 invited_by UUID REFERENCES auth.users(id), auth_user_id UUID REFERENCES auth.users(id), new_account BOOLEAN NOT NULL DEFAULT false,
 ready BOOLEAN NOT NULL DEFAULT false, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','processing','accepted','revoked')),
 claim_key UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '7 days', accepted_at TIMESTAMPTZ,
 CHECK((role='developer')=(org_id IS NULL))
);
CREATE UNIQUE INDEX manual_pending_email ON private.manual_invitations(coalesce(org_id,'00000000-0000-0000-0000-000000000000'::UUID),email) WHERE status IN('pending','processing');
ALTER TABLE private.manual_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.manual_invitations FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.can_issue_invitation(actor UUID,target_org UUID,invited_role TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN private.is_developer(actor) THEN invited_role IN('owner','admin','developer')
 ELSE invited_role='admin' AND EXISTS(SELECT 1 FROM public.memberships WHERE user_id=actor AND org_id=target_org AND role IN('owner','admin')) END;
$$;
CREATE FUNCTION private.inviter_still_authorized(invitation private.manual_invitations) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN invitation.invited_by IS NULL THEN invitation.role='developer' AND NOT EXISTS(SELECT 1 FROM private.platform_developers WHERE enabled)
 ELSE private.can_issue_invitation(invitation.invited_by,invitation.org_id,invitation.role) END;
$$;
CREATE FUNCTION private.create_manual_invitation(target_org UUID,target_id UUID,invited_email TEXT,invitation_hash TEXT,invited_role TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE existing private.manual_invitations%ROWTYPE; normalized TEXT:=lower(trim(invited_email));
BEGIN
 IF NOT private.can_issue_invitation(auth.uid(),target_org,invited_role) THEN RAISE EXCEPTION 'invitation_permission_denied' USING ERRCODE='42501'; END IF;
 IF invitation_hash IS NULL OR invitation_hash!~'^[0-9a-f]{64}$' OR target_id IS NULL OR normalized IS NULL THEN RAISE EXCEPTION 'invalid_invitation'; END IF;
 IF invited_role='developer' OR private.is_developer(auth.uid()) THEN PERFORM 1 FROM private.platform_developers WHERE user_id=auth.uid() AND enabled FOR SHARE;
 ELSE PERFORM private.lock_workspace_access(target_org,'publish'); END IF;
 IF target_org IS NOT NULL THEN PERFORM 1 FROM public.organizations WHERE id=target_org FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'workspace_unavailable'; END IF; END IF;
 SELECT * INTO existing FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 IF FOUND THEN
  IF existing.org_id IS NOT DISTINCT FROM target_org AND existing.email=normalized AND existing.role=invited_role AND existing.token_hash=decode(invitation_hash,'hex') AND existing.invited_by=auth.uid() AND existing.status='pending' THEN RETURN target_id; END IF;
  RAISE EXCEPTION 'invitation_unavailable';
 END IF;
 IF EXISTS(SELECT 1 FROM public.memberships m JOIN auth.users u ON u.id=m.user_id WHERE m.org_id=target_org AND lower(u.email)=normalized) THEN RAISE EXCEPTION 'team_already_member'; END IF;
 UPDATE private.manual_invitations SET status='revoked' WHERE org_id IS NOT DISTINCT FROM target_org AND status IN('pending','processing') AND expires_at<=now();
 IF (SELECT count(*) FROM private.manual_invitations WHERE org_id IS NOT DISTINCT FROM target_org AND status IN('pending','processing'))>=25 THEN RAISE EXCEPTION 'team_invitation_limit'; END IF;
 INSERT INTO private.manual_invitations(id,org_id,email,role,token_hash,invited_by) VALUES(target_id,target_org,normalized,invited_role,decode(invitation_hash,'hex'),auth.uid());
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id,detail) VALUES(auth.uid(),target_org,'invitation_created',target_id,jsonb_build_object('role',invited_role)); RETURN target_id;
END; $$;
CREATE FUNCTION private.manual_team_snapshot(target_org UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.lock_workspace_access(target_org,'publish');
 RETURN jsonb_build_object('members',coalesce((SELECT jsonb_agg(jsonb_build_object('membership_id',m.id,'user_id',m.user_id,'email',u.email,'role',m.role,'joined_at',m.created_at) ORDER BY m.created_at) FROM public.memberships m JOIN auth.users u ON u.id=m.user_id WHERE m.org_id=target_org),'[]'::JSONB),
 'invitations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role,'expires_at',expires_at,'ready',ready) ORDER BY created_at DESC) FROM private.manual_invitations WHERE org_id=target_org AND status IN('pending','processing')),'[]'::JSONB));
END; $$;
CREATE FUNCTION private.revoke_manual_invitation(target_id UUID) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE;
BEGIN
 SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF NOT private.can_issue_invitation(auth.uid(),i.org_id,i.role) OR (NOT private.is_developer(auth.uid()) AND private.workspace_role(i.org_id)='admin' AND i.invited_by<>auth.uid()) THEN RAISE EXCEPTION 'invitation_permission_denied' USING ERRCODE='42501'; END IF;
 IF i.status='accepted' THEN RAISE EXCEPTION 'invitation_already_used'; END IF;
 UPDATE private.manual_invitations SET status='revoked' WHERE id=target_id;
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id) VALUES(auth.uid(),i.org_id,'invitation_revoked',i.id);
END; $$;

CREATE FUNCTION private.regenerate_manual_invitation(target_id UUID,new_hash TEXT) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE;
BEGIN
 SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 IF i.id IS NULL OR i.status='accepted' OR NOT private.can_issue_invitation(auth.uid(),i.org_id,i.role) OR (private.workspace_role(i.org_id)='admin' AND i.invited_by<>auth.uid()) THEN RAISE EXCEPTION 'invitation_permission_denied'; END IF;
 IF new_hash IS NULL OR new_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invalid_invitation'; END IF;
 UPDATE private.manual_invitations SET token_hash=decode(new_hash,'hex'),status='pending',claim_key=NULL,expires_at=clock_timestamp()+interval '7 days' WHERE id=target_id;
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id) VALUES(auth.uid(),i.org_id,'invitation_regenerated',i.id);
END; $$;
CREATE FUNCTION public.regenerate_manual_invitation(target_id UUID,new_hash TEXT) RETURNS VOID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.regenerate_manual_invitation(target_id,new_hash); $$;
REVOKE ALL ON FUNCTION private.regenerate_manual_invitation(UUID,TEXT),public.regenerate_manual_invitation(UUID,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.regenerate_manual_invitation(UUID,TEXT),public.regenerate_manual_invitation(UUID,TEXT) TO authenticated;

-- These functions are callable ONLY by the credential broker, never public clients.
CREATE FUNCTION private.require_access_broker() RETURNS VOID LANGUAGE plpgsql SET search_path='' AS $$
BEGIN IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'broker_required' USING ERRCODE='42501'; END IF; END; $$;
CREATE FUNCTION private.invitation_preparation(target_id UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; account RECORD;
BEGIN
 PERFORM private.require_access_broker(); SELECT * INTO i FROM private.manual_invitations WHERE id=target_id;
 IF i.id IS NULL OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT id,email_confirmed_at IS NOT NULL AS activated,coalesce(raw_app_meta_data->>'manual_activation','')='true' AS managed,raw_app_meta_data->>'activation_invitation_id' AS managed_invitation INTO account FROM auth.users WHERE lower(email)=i.email;
 RETURN jsonb_build_object('id',i.id,'email',i.email,'org_id',i.org_id,'role',i.role,'account_id',account.id,'activated',account.activated,'managed',account.managed,'managed_invitation',account.managed_invitation,'ready',i.ready);
END; $$;
CREATE FUNCTION private.bind_manual_invitation(target_id UUID,target_user UUID,is_new BOOLEAN) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; u auth.users%ROWTYPE;
BEGIN
 PERFORM private.require_access_broker(); SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 SELECT * INTO u FROM auth.users WHERE id=target_user;
 IF i.id IS NULL OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) OR u.id IS NULL OR lower(u.email)<>i.email THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 IF is_new AND (u.email_confirmed_at IS NOT NULL OR coalesce(u.encrypted_password,'')<>'' OR coalesce(u.raw_app_meta_data->>'manual_activation','')<>'true' OR coalesce(u.raw_app_meta_data->>'activation_invitation_id','')<>i.id::TEXT) THEN RAISE EXCEPTION 'account_already_active'; END IF;
 IF i.ready AND (i.auth_user_id IS DISTINCT FROM target_user OR i.new_account IS DISTINCT FROM is_new) THEN RAISE EXCEPTION 'invitation_changed'; END IF;
 UPDATE private.manual_invitations SET auth_user_id=target_user,new_account=is_new,ready=true WHERE id=target_id;
END; $$;
CREATE FUNCTION private.inspect_manual_invitation(supplied_hash TEXT,target_org UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; account_active BOOLEAN; can_activate BOOLEAN;
BEGIN
 PERFORM private.require_access_broker();
 IF supplied_hash IS NULL OR supplied_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT * INTO i FROM private.manual_invitations WHERE token_hash=decode(supplied_hash,'hex');
 IF i.id IS NULL OR NOT i.ready OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i)
 OR (i.role<>'developer' AND i.org_id IS DISTINCT FROM target_org) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT email_confirmed_at IS NOT NULL, email_confirmed_at IS NULL AND coalesce(encrypted_password,'')='' AND coalesce(raw_app_meta_data->>'manual_activation','')='true' AND coalesce(raw_app_meta_data->>'activation_invitation_id','')=i.id::TEXT INTO account_active,can_activate FROM auth.users WHERE id=i.auth_user_id AND lower(email)=i.email;
 RETURN jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'org_id',i.org_id,'user_id',i.auth_user_id,'new_account',i.new_account AND coalesce(can_activate,false),'account_active',account_active,
 'organization_name',coalesce((SELECT name FROM public.organizations WHERE id=i.org_id),'Popapost'),'expires_at',i.expires_at);
END; $$;
CREATE FUNCTION private.claim_manual_invitation(supplied_hash TEXT,target_org UUID,invited_email TEXT) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; claim UUID:=gen_random_uuid(); unused JSONB;
BEGIN
 PERFORM private.require_access_broker();
 IF supplied_hash IS NULL OR supplied_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT * INTO i FROM private.manual_invitations WHERE token_hash=decode(supplied_hash,'hex') FOR UPDATE;
 unused:=private.inspect_manual_invitation(supplied_hash,target_org);
 IF lower(trim(invited_email)) IS DISTINCT FROM i.email THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 UPDATE private.manual_invitations SET status='processing',claim_key=claim WHERE id=i.id;
 RETURN claim;
END; $$;
CREATE FUNCTION private.complete_manual_invitation(supplied_hash TEXT,supplied_claim UUID) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE;
BEGIN
 SELECT * INTO i FROM private.manual_invitations WHERE token_hash=decode(supplied_hash,'hex') FOR UPDATE;
 IF auth.uid() IS NULL OR i.id IS NULL OR i.status<>'processing' OR i.claim_key IS DISTINCT FROM supplied_claim OR i.auth_user_id<>auth.uid() OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) THEN RAISE EXCEPTION 'invitation_unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND lower(email)=i.email AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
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
CREATE FUNCTION private.bootstrap_developer_invitation(target_id UUID,invited_email TEXT,invitation_hash TEXT) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.require_access_broker();
 IF EXISTS(SELECT 1 FROM private.platform_developers WHERE enabled) THEN RAISE EXCEPTION 'developer_already_initialized'; END IF;
 IF invitation_hash IS NULL OR invitation_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invalid_invitation'; END IF;
 INSERT INTO private.manual_invitations(id,email,role,token_hash) VALUES(target_id,lower(trim(invited_email)),'developer',decode(invitation_hash,'hex'));
 RETURN target_id;
END; $$;

CREATE FUNCTION public.create_manual_invitation(target_org UUID,target_id UUID,invited_email TEXT,invitation_hash TEXT,invited_role TEXT DEFAULT 'admin') RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.create_manual_invitation(target_org,target_id,invited_email,invitation_hash,invited_role); $$;
CREATE FUNCTION public.manual_team_snapshot(target_org UUID) RETURNS JSONB LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.manual_team_snapshot(target_org); $$;
CREATE FUNCTION public.revoke_manual_invitation(target_id UUID) RETURNS VOID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.revoke_manual_invitation(target_id); $$;
CREATE FUNCTION public.complete_manual_invitation(supplied_hash TEXT,supplied_claim UUID) RETURNS TEXT LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.complete_manual_invitation(supplied_hash,supplied_claim); $$;
CREATE FUNCTION public.invitation_preparation(target_id UUID) RETURNS JSONB LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.invitation_preparation(target_id); $$;
CREATE FUNCTION public.bind_manual_invitation(target_id UUID,target_user UUID,is_new BOOLEAN) RETURNS VOID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.bind_manual_invitation(target_id,target_user,is_new); $$;
CREATE FUNCTION public.inspect_manual_invitation(supplied_hash TEXT,target_org UUID) RETURNS JSONB LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.inspect_manual_invitation(supplied_hash,target_org); $$;
CREATE FUNCTION public.claim_manual_invitation(supplied_hash TEXT,target_org UUID,invited_email TEXT) RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.claim_manual_invitation(supplied_hash,target_org,invited_email); $$;
CREATE FUNCTION public.bootstrap_developer_invitation(target_id UUID,invited_email TEXT,invitation_hash TEXT) RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.bootstrap_developer_invitation(target_id,invited_email,invitation_hash); $$;

-- Explicitly close every new definer/wrapper before granting individual callers.
REVOKE ALL ON FUNCTION private.can_issue_invitation(UUID,UUID,TEXT),private.inviter_still_authorized(private.manual_invitations),private.create_manual_invitation(UUID,UUID,TEXT,TEXT,TEXT),private.manual_team_snapshot(UUID),private.revoke_manual_invitation(UUID),private.require_access_broker(),private.invitation_preparation(UUID),private.bind_manual_invitation(UUID,UUID,BOOLEAN),private.inspect_manual_invitation(TEXT,UUID),private.claim_manual_invitation(TEXT,UUID,TEXT),private.complete_manual_invitation(TEXT,UUID),private.bootstrap_developer_invitation(UUID,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.create_manual_invitation(UUID,UUID,TEXT,TEXT,TEXT),public.manual_team_snapshot(UUID),public.revoke_manual_invitation(UUID),public.complete_manual_invitation(TEXT,UUID),public.invitation_preparation(UUID),public.bind_manual_invitation(UUID,UUID,BOOLEAN),public.inspect_manual_invitation(TEXT,UUID),public.claim_manual_invitation(TEXT,UUID,TEXT),public.bootstrap_developer_invitation(UUID,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.create_manual_invitation(UUID,UUID,TEXT,TEXT,TEXT),private.manual_team_snapshot(UUID),private.revoke_manual_invitation(UUID),private.complete_manual_invitation(TEXT,UUID),public.create_manual_invitation(UUID,UUID,TEXT,TEXT,TEXT),public.manual_team_snapshot(UUID),public.revoke_manual_invitation(UUID),public.complete_manual_invitation(TEXT,UUID) TO authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT EXECUTE ON FUNCTION private.invitation_preparation(UUID),private.bind_manual_invitation(UUID,UUID,BOOLEAN),private.inspect_manual_invitation(TEXT,UUID),private.claim_manual_invitation(TEXT,UUID,TEXT),private.bootstrap_developer_invitation(UUID,TEXT,TEXT),public.invitation_preparation(UUID),public.bind_manual_invitation(UUID,UUID,BOOLEAN),public.inspect_manual_invitation(TEXT,UUID),public.claim_manual_invitation(TEXT,UUID,TEXT),public.bootstrap_developer_invitation(UUID,TEXT,TEXT) TO service_role;
