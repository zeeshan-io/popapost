-- Owner-managed administrators. Invitations never send email or store raw tokens.
-- Apply only after the complete baseline has passed an isolated reset.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.user_owner_org_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT org_id FROM public.memberships WHERE user_id = auth.uid() AND role = 'owner';
$$;
CREATE FUNCTION public.user_publishing_org_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT org_id FROM public.memberships WHERE user_id = auth.uid() AND role IN ('owner', 'admin');
$$;
CREATE OR REPLACE FUNCTION public.user_admin_org_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.user_publishing_org_ids();
$$;
REVOKE ALL ON FUNCTION public.user_owner_org_ids(), public.user_publishing_org_ids(), public.user_admin_org_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_owner_org_ids(), public.user_publishing_org_ids(), public.user_admin_org_ids() TO authenticated, service_role;

DROP POLICY "admins_can_manage_memberships" ON public.memberships;
REVOKE INSERT, UPDATE, DELETE ON public.memberships FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.memberships TO authenticated;

DROP POLICY "owners_can_update_org" ON public.organizations;
CREATE POLICY "owners_can_update_org" ON public.organizations FOR UPDATE TO authenticated
  USING (id IN (SELECT public.user_owner_org_ids())) WITH CHECK (id IN (SELECT public.user_owner_org_ids()));
DROP POLICY "admins_can_manage_channels" ON public.channels;
CREATE POLICY "owners_can_manage_channels" ON public.channels FOR ALL TO authenticated
  USING (org_id IN (SELECT public.user_owner_org_ids())) WITH CHECK (org_id IN (SELECT public.user_owner_org_ids()));
DROP POLICY "members_can_view_selected_channels" ON public.channels;
CREATE POLICY "members_can_view_selected_channels" ON public.channels FOR SELECT TO authenticated USING (
  org_id IN (SELECT public.user_owner_org_ids()) OR (is_selected AND org_id IN (SELECT public.user_org_ids()))
);

-- Lock the live membership until an authorized mutation completes. Removal waits
-- for an already-authorized write; a write starting after removal fails closed.
CREATE FUNCTION private.guard_organization_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_org UUID; allowed_role TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    IF auth.role() = 'service_role' OR (session_user IN ('postgres', 'supabase_admin')
      AND current_setting('role', true) IN ('none', 'postgres', 'supabase_admin')) THEN
      IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;
    RAISE EXCEPTION 'organization_write_denied' USING ERRCODE = '42501';
  END IF;
  target_org := CASE WHEN TG_OP = 'DELETE' THEN OLD.org_id ELSE NEW.org_id END;
  SELECT role INTO allowed_role FROM public.memberships
    WHERE org_id = target_org AND user_id = auth.uid() FOR KEY SHARE;
  IF allowed_role IS NULL OR allowed_role NOT IN ('owner', 'admin')
    OR (TG_TABLE_NAME = 'channels' AND allowed_role <> 'owner') THEN
    RAISE EXCEPTION 'organization_write_denied' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.org_id IS DISTINCT FROM NEW.org_id THEN
    RAISE EXCEPTION 'organization_write_denied' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_organization_write() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER posts_require_publisher BEFORE INSERT OR UPDATE OR DELETE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION private.guard_organization_write();
CREATE TRIGGER post_channels_require_publisher BEFORE INSERT OR UPDATE OR DELETE ON public.post_channels
  FOR EACH ROW EXECUTE FUNCTION private.guard_organization_write();
CREATE TRIGGER channels_require_owner BEFORE INSERT OR UPDATE OR DELETE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION private.guard_organization_write();

-- Legacy member-authored drafts must not grant unsupported publishing users a
-- media write path. Restrictive policies compose with existing object checks.
CREATE POLICY "post_media_upload_requires_publisher" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id <> 'post-media' OR (storage.foldername(name))[1] IN (
    SELECT org_id::TEXT FROM public.user_publishing_org_ids() org_id
  ));
CREATE POLICY "post_media_delete_requires_publisher" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id <> 'post-media' OR (storage.foldername(name))[1] IN (
    SELECT org_id::TEXT FROM public.user_publishing_org_ids() org_id
  ));

CREATE TABLE public.team_invitations (
  id UUID PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (email = lower(trim(email)) AND char_length(email) <= 254 AND email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  token_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  accepted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '7 days',
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK ((status = 'accepted') = (accepted_by IS NOT NULL AND accepted_at IS NOT NULL)),
  CHECK ((status = 'revoked') = (revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX team_pending_email ON public.team_invitations(org_id, email) WHERE status = 'pending';
ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, org_id, email, role, status, invited_by, created_at, expires_at, accepted_by, accepted_at, revoked_at)
  ON public.team_invitations TO authenticated;
GRANT ALL ON public.team_invitations TO service_role;
CREATE POLICY "owners_view_invitations" ON public.team_invitations FOR SELECT TO authenticated
  USING (org_id IN (SELECT public.user_owner_org_ids()));

CREATE TABLE public.team_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES auth.users(id),
  action TEXT NOT NULL CHECK (action IN ('invited', 'revoked', 'joined', 'removed')),
  invitation_id UUID REFERENCES public.team_invitations(id),
  target_user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.team_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.team_audit TO authenticated;
GRANT ALL ON public.team_audit TO service_role;
CREATE POLICY "owners_view_team_audit" ON public.team_audit FOR SELECT TO authenticated
  USING (org_id IN (SELECT public.user_owner_org_ids()));

CREATE FUNCTION private.lock_team_owner(target_org_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.memberships
    WHERE org_id = target_org_id AND user_id = auth.uid() AND role = 'owner') THEN
    RAISE EXCEPTION 'team_owner_required' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.organizations WHERE id = target_org_id FOR UPDATE;
END;
$$;
REVOKE ALL ON FUNCTION private.lock_team_owner(UUID) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.list_organization_team(target_org_id UUID)
RETURNS TABLE (membership_id UUID, user_id UUID, email TEXT, role TEXT, joined_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  RETURN QUERY SELECT m.id, m.user_id, u.email::TEXT, m.role, m.created_at
    FROM public.memberships m JOIN auth.users u ON u.id = m.user_id
    WHERE m.org_id = target_org_id ORDER BY (m.role = 'owner') DESC, m.created_at, m.id;
END;
$$;

CREATE FUNCTION public.create_team_invitation(target_org_id UUID, target_invitation_id UUID, invited_email TEXT, invitation_token_hash TEXT)
RETURNS TABLE (invitation_id UUID, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE normalized_email TEXT := lower(trim(invited_email)); existing public.team_invitations%ROWTYPE;
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  IF target_invitation_id IS NULL OR normalized_email IS NULL OR char_length(normalized_email) > 254
    OR normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR invitation_token_hash IS NULL OR invitation_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'team_invalid_invitation' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO existing FROM public.team_invitations WHERE id = target_invitation_id;
  IF FOUND THEN
    IF existing.org_id <> target_org_id OR existing.email <> normalized_email
      OR existing.token_hash <> decode(invitation_token_hash, 'hex') OR existing.status <> 'pending'
      OR existing.expires_at <= clock_timestamp() THEN
      RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY SELECT existing.id, existing.expires_at; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.memberships m JOIN auth.users u ON u.id = m.user_id
    WHERE m.org_id = target_org_id AND lower(trim(u.email)) = normalized_email) THEN
    RAISE EXCEPTION 'team_already_member' USING ERRCODE = '22023';
  END IF;
  UPDATE public.team_invitations SET status = 'revoked', revoked_at = clock_timestamp()
    WHERE org_id = target_org_id AND status = 'pending' AND team_invitations.expires_at <= clock_timestamp();
  IF EXISTS (SELECT 1 FROM public.team_invitations WHERE org_id = target_org_id AND email = normalized_email AND status = 'pending') THEN
    RAISE EXCEPTION 'team_pending_invitation' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.team_invitations WHERE org_id = target_org_id AND status = 'pending') >= 25 THEN
    RAISE EXCEPTION 'team_invitation_limit' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.team_invitations (id, org_id, email, token_hash, invited_by)
    VALUES (target_invitation_id, target_org_id, normalized_email, decode(invitation_token_hash, 'hex'), auth.uid());
  INSERT INTO public.team_audit (org_id, actor_id, action, invitation_id)
    VALUES (target_org_id, auth.uid(), 'invited', target_invitation_id);
  RETURN QUERY SELECT i.id, i.expires_at FROM public.team_invitations i WHERE i.id = target_invitation_id;
END;
$$;

CREATE FUNCTION private.invitation_for_actor(invitation_token TEXT)
RETURNS public.team_invitations LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.team_invitations%ROWTYPE; actor_email TEXT;
BEGIN
  IF auth.uid() IS NULL OR invitation_token IS NULL OR invitation_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE = '42501';
  END IF;
  SELECT lower(trim(email)) INTO actor_email FROM auth.users
    WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF actor_email IS NULL THEN
    RAISE EXCEPTION 'team_email_verification_required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO invitation FROM public.team_invitations
    WHERE token_hash = sha256(convert_to(invitation_token, 'UTF8'));
  IF invitation.id IS NULL OR invitation.email <> actor_email OR invitation.status = 'revoked'
    OR (invitation.status = 'pending' AND invitation.expires_at <= clock_timestamp())
    OR (invitation.status = 'accepted' AND (invitation.accepted_by <> auth.uid()
      OR NOT EXISTS (SELECT 1 FROM public.memberships WHERE org_id = invitation.org_id AND user_id = auth.uid() AND role = 'admin'))) THEN
    RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE = '42501';
  END IF;
  RETURN invitation;
END;
$$;
REVOKE ALL ON FUNCTION private.invitation_for_actor(TEXT) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.resolve_team_invitation(invitation_token TEXT)
RETURNS TABLE (organization_name TEXT, email TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.team_invitations%ROWTYPE;
BEGIN
  invitation := private.invitation_for_actor(invitation_token);
  RETURN QUERY SELECT o.name, invitation.email, invitation.expires_at
    FROM public.organizations o WHERE o.id = invitation.org_id;
END;
$$;

CREATE FUNCTION public.accept_team_invitation(invitation_token TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.team_invitations%ROWTYPE; target_org UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE = '42501'; END IF;
  -- The same user lock is used by onboarding, preventing simultaneous joins to
  -- different organizations. Owner operations use the same organization lock.
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::TEXT, 0));
  invitation := private.invitation_for_actor(invitation_token);
  target_org := invitation.org_id;
  PERFORM 1 FROM public.organizations WHERE id = target_org FOR UPDATE;
  PERFORM 1 FROM public.team_invitations WHERE id = invitation.id FOR UPDATE;
  invitation := private.invitation_for_actor(invitation_token);
  IF invitation.status = 'accepted' THEN RETURN invitation.org_id; END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'team_already_member' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.memberships (user_id, org_id, role) VALUES (auth.uid(), target_org, 'admin');
  UPDATE public.team_invitations SET status = 'accepted', accepted_by = auth.uid(), accepted_at = clock_timestamp()
    WHERE id = invitation.id;
  INSERT INTO public.team_audit (org_id, actor_id, action, invitation_id, target_user_id)
    VALUES (target_org, auth.uid(), 'joined', invitation.id, auth.uid());
  RETURN target_org;
END;
$$;

CREATE FUNCTION public.revoke_team_invitation(target_org_id UUID, target_invitation_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.team_invitations%ROWTYPE;
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  SELECT * INTO invitation FROM public.team_invitations WHERE id = target_invitation_id AND org_id = target_org_id FOR UPDATE;
  IF invitation.id IS NULL OR invitation.status = 'accepted' THEN
    RAISE EXCEPTION 'team_invitation_unavailable' USING ERRCODE = '22023';
  END IF;
  IF invitation.status = 'revoked' THEN RETURN; END IF;
  UPDATE public.team_invitations SET status = 'revoked', revoked_at = clock_timestamp() WHERE id = invitation.id;
  INSERT INTO public.team_audit (org_id, actor_id, action, invitation_id)
    VALUES (target_org_id, auth.uid(), 'revoked', invitation.id);
END;
$$;

CREATE FUNCTION public.remove_team_administrator(target_org_id UUID, target_membership_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE member public.memberships%ROWTYPE;
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  SELECT * INTO member FROM public.memberships WHERE id = target_membership_id AND org_id = target_org_id FOR UPDATE;
  IF member.id IS NULL THEN RETURN; END IF;
  IF member.role <> 'admin' OR member.user_id = auth.uid() THEN
    RAISE EXCEPTION 'team_owner_protected' USING ERRCODE = '42501';
  END IF;
  UPDATE public.team_invitations SET status = 'revoked', revoked_at = clock_timestamp()
    WHERE org_id = target_org_id AND status = 'pending' AND (email IN (SELECT lower(trim(email)) FROM auth.users WHERE id = member.user_id)
      OR email IN (SELECT email FROM public.team_invitations WHERE org_id = target_org_id AND accepted_by = member.user_id));
  DELETE FROM public.memberships WHERE id = member.id;
  INSERT INTO public.team_audit (org_id, actor_id, action, target_user_id)
    VALUES (target_org_id, auth.uid(), 'removed', member.user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_organization(org_name TEXT, org_slug TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE new_org_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'organization_auth_required' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::TEXT, 0));
  IF org_name IS NULL OR length(trim(org_name)) < 2 THEN RAISE EXCEPTION 'Organization name must be at least 2 characters'; END IF;
  IF org_slug IS NULL OR length(trim(org_slug)) < 2 THEN RAISE EXCEPTION 'Organization slug must be at least 2 characters'; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE slug = org_slug) THEN RAISE EXCEPTION 'Organization slug already taken'; END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'User already belongs to an organization'; END IF;
  INSERT INTO public.organizations (name, slug) VALUES (trim(org_name), org_slug) RETURNING id INTO new_org_id;
  INSERT INTO public.memberships (user_id, org_id, role) VALUES (auth.uid(), new_org_id, 'owner');
  RETURN new_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_organization_team(UUID), public.create_team_invitation(UUID, UUID, TEXT, TEXT),
  public.resolve_team_invitation(TEXT), public.accept_team_invitation(TEXT), public.revoke_team_invitation(UUID, UUID),
  public.remove_team_administrator(UUID, UUID), public.create_organization(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_organization_team(UUID), public.create_team_invitation(UUID, UUID, TEXT, TEXT),
  public.resolve_team_invitation(TEXT), public.accept_team_invitation(TEXT), public.revoke_team_invitation(UUID, UUID),
  public.remove_team_administrator(UUID, UUID), public.create_organization(TEXT, TEXT) TO authenticated;


-- Existing group-management RPCs must reject non-owners explicitly.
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
		FROM public.user_owner_org_ids() AS allowed_org(org_id)
		WHERE allowed_org.org_id = target_org_id
	) THEN
		RAISE EXCEPTION 'Not authorized to manage channels for this organization' USING ERRCODE = '42501';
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
		FROM public.user_owner_org_ids() AS allowed_org(org_id)
		WHERE allowed_org.org_id = target_org_id
	) THEN
		RAISE EXCEPTION 'Not authorized to manage this WhatsApp channel' USING ERRCODE = '42501';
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
