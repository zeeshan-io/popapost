-- Auth reserves accounts with an inaccessible random password hash. Recognize only
-- unactivated identities bound to this exact invitation; never a confirmed user.
CREATE OR REPLACE FUNCTION private.bind_manual_invitation(target_id UUID,target_user UUID,is_new BOOLEAN) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; u auth.users%ROWTYPE;
BEGIN
 PERFORM private.require_access_broker(); SELECT * INTO i FROM private.manual_invitations WHERE id=target_id FOR UPDATE;
 SELECT * INTO u FROM auth.users WHERE id=target_user;
 IF i.id IS NULL OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i) OR u.id IS NULL OR lower(u.email)<>i.email THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 IF is_new AND (u.email_confirmed_at IS NOT NULL OR coalesce(u.raw_app_meta_data->>'manual_activation','')<>'true' OR coalesce(u.raw_app_meta_data->>'activation_invitation_id','')<>i.id::TEXT) THEN RAISE EXCEPTION 'account_already_active'; END IF;
 IF i.ready AND (i.auth_user_id IS DISTINCT FROM target_user OR i.new_account IS DISTINCT FROM is_new) THEN RAISE EXCEPTION 'invitation_changed'; END IF;
 UPDATE private.manual_invitations SET auth_user_id=target_user,new_account=is_new,ready=true WHERE id=target_id;
END; $$;

CREATE OR REPLACE FUNCTION private.inspect_manual_invitation(supplied_hash TEXT,target_org UUID) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i private.manual_invitations%ROWTYPE; account_active BOOLEAN; can_activate BOOLEAN;
BEGIN
 PERFORM private.require_access_broker();
 IF supplied_hash IS NULL OR supplied_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT * INTO i FROM private.manual_invitations WHERE token_hash=decode(supplied_hash,'hex');
 IF i.id IS NULL OR NOT i.ready OR i.status<>'pending' OR i.expires_at<=now() OR NOT private.inviter_still_authorized(i)
 OR (i.role<>'developer' AND i.org_id IS DISTINCT FROM target_org) THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
 SELECT email_confirmed_at IS NOT NULL, email_confirmed_at IS NULL AND coalesce(raw_app_meta_data->>'manual_activation','')='true' AND coalesce(raw_app_meta_data->>'activation_invitation_id','')=i.id::TEXT INTO account_active,can_activate FROM auth.users WHERE id=i.auth_user_id AND lower(email)=i.email;
 RETURN jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'org_id',i.org_id,'user_id',i.auth_user_id,'new_account',i.new_account AND coalesce(can_activate,false),'account_active',account_active,
 'organization_name',coalesce((SELECT name FROM public.organizations WHERE id=i.org_id),'Popapost'),'expires_at',i.expires_at);
END; $$;
