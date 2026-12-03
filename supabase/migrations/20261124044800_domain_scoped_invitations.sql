-- Tenant web origins must not resolve or accept another organization's invite.
CREATE FUNCTION private.resolve_team_invitation_for_org(invitation_token TEXT,target_org UUID)
RETURNS TABLE(organization_name TEXT,email TEXT,expires_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE invitation public.team_invitations%ROWTYPE;
BEGIN
 invitation:=private.invitation_for_actor(invitation_token);
 IF target_org IS NULL OR invitation.org_id<>target_org THEN RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT * FROM public.resolve_team_invitation(invitation_token);
END; $$;
CREATE FUNCTION private.accept_team_invitation_for_org(invitation_token TEXT,target_org UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE invitation public.team_invitations%ROWTYPE;
BEGIN
 invitation:=private.invitation_for_actor(invitation_token);
 IF target_org IS NULL OR invitation.org_id<>target_org THEN RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE='42501'; END IF;
 RETURN public.accept_team_invitation(invitation_token);
END; $$;
REVOKE ALL ON FUNCTION private.resolve_team_invitation_for_org(TEXT,UUID),private.accept_team_invitation_for_org(TEXT,UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.resolve_team_invitation_for_org(TEXT,UUID),private.accept_team_invitation_for_org(TEXT,UUID) TO authenticated;
CREATE FUNCTION public.resolve_team_invitation_for_org(invitation_token TEXT,target_org UUID)
RETURNS TABLE(organization_name TEXT,email TEXT,expires_at TIMESTAMPTZ)
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM private.resolve_team_invitation_for_org(invitation_token,target_org); $$;
CREATE FUNCTION public.accept_team_invitation_for_org(invitation_token TEXT,target_org UUID)
RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.accept_team_invitation_for_org(invitation_token,target_org); $$;
REVOKE ALL ON FUNCTION public.resolve_team_invitation_for_org(TEXT,UUID),public.accept_team_invitation_for_org(TEXT,UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_team_invitation_for_org(TEXT,UUID),public.accept_team_invitation_for_org(TEXT,UUID) TO authenticated;
