-- Global platform privilege is deliberately separate from tenant memberships.
CREATE TABLE private.platform_developers (
 user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), enabled BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE private.developer_support_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES auth.users(id),
 org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 reason TEXT NOT NULL CHECK(char_length(trim(reason)) BETWEEN 8 AND 500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '1 hour',
 closed_at TIMESTAMPTZ
);
CREATE INDEX support_session_lookup ON private.developer_support_sessions(user_id,org_id,expires_at) WHERE closed_at IS NULL;
CREATE TABLE private.access_audit (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), actor_id UUID REFERENCES auth.users(id),
 org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
 action TEXT NOT NULL, target_id UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), detail JSONB NOT NULL DEFAULT '{}'
);
ALTER TABLE private.platform_developers ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.developer_support_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.access_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.platform_developers,private.developer_support_sessions,private.access_audit FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.is_developer(actor UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.platform_developers WHERE user_id=actor AND enabled);
$$;
CREATE FUNCTION private.workspace_role(target_org UUID) RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(CASE WHEN private.is_developer(auth.uid()) AND EXISTS(SELECT 1 FROM private.developer_support_sessions
 WHERE user_id=auth.uid() AND org_id=target_org AND closed_at IS NULL AND expires_at>now()) THEN 'developer' END,(SELECT role FROM public.memberships WHERE user_id=auth.uid() AND org_id=target_org));
$$;
CREATE FUNCTION private.access_org_ids(capability TEXT) RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT org_id FROM public.memberships WHERE user_id=auth.uid() AND
 (capability='read' OR (capability='publish' AND role IN('owner','admin')) OR (capability='owner' AND role='owner'))
 UNION SELECT org_id FROM private.developer_support_sessions WHERE user_id=auth.uid() AND private.is_developer(auth.uid())
 AND closed_at IS NULL AND expires_at>now();
$$;
CREATE OR REPLACE FUNCTION public.user_org_ids() RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT private.access_org_ids('read'); $$;
CREATE OR REPLACE FUNCTION public.user_owner_org_ids() RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT private.access_org_ids('owner'); $$;
CREATE OR REPLACE FUNCTION public.user_publishing_org_ids() RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT private.access_org_ids('publish'); $$;
CREATE FUNCTION public.workspace_role(target_org UUID) RETURNS TEXT LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT private.workspace_role(target_org); $$;
CREATE FUNCTION private.current_developer() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT private.is_developer(auth.uid()); $$;
CREATE FUNCTION public.is_platform_developer() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT private.current_developer(); $$;

-- Hold the authorizing membership/support grant during each tenant mutation.
CREATE FUNCTION private.lock_workspace_access(target_org UUID,capability TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN RAISE EXCEPTION 'workspace_access_denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.memberships WHERE user_id=auth.uid() AND org_id=target_org AND
 (capability='publish' AND role IN('owner','admin') OR capability='owner' AND role='owner') FOR KEY SHARE;
 IF FOUND THEN RETURN; END IF;
 PERFORM 1 FROM private.platform_developers WHERE user_id=auth.uid() AND enabled FOR SHARE;
 IF FOUND THEN
  PERFORM 1 FROM private.developer_support_sessions WHERE user_id=auth.uid() AND org_id=target_org AND closed_at IS NULL AND expires_at>clock_timestamp() FOR SHARE;
  IF FOUND THEN RETURN; END IF;
 END IF;
 RAISE EXCEPTION 'workspace_access_denied' USING ERRCODE='42501';
END; $$;
CREATE OR REPLACE FUNCTION private.guard_organization_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_org UUID;
BEGIN
 IF auth.role() IS DISTINCT FROM 'authenticated' THEN
  IF auth.role()='service_role' OR (session_user IN('postgres','supabase_admin') AND current_setting('role',true) IN('none','postgres','supabase_admin')) THEN
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'organization_write_denied' USING ERRCODE='42501';
 END IF;
 target_org:=CASE WHEN TG_OP='DELETE' THEN OLD.org_id ELSE NEW.org_id END;
 PERFORM private.lock_workspace_access(target_org,CASE WHEN TG_TABLE_NAME='channels' THEN 'owner' ELSE 'publish' END);
 IF TG_OP='UPDATE' AND OLD.org_id IS DISTINCT FROM NEW.org_id THEN RAISE EXCEPTION 'organization_write_denied' USING ERRCODE='42501'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END; $$;
CREATE OR REPLACE FUNCTION private.lock_team_owner(target_org_id UUID) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM private.lock_workspace_access(target_org_id,'owner'); PERFORM 1 FROM public.organizations WHERE id=target_org_id FOR UPDATE; END; $$;
CREATE OR REPLACE FUNCTION private.require_content_publisher(target_org UUID) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM private.lock_workspace_access(target_org,'publish'); END; $$;

CREATE FUNCTION private.developer_workspaces() RETURNS TABLE(id UUID,name TEXT,slug TEXT,timezone TEXT,support_expires_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.is_developer(auth.uid()) THEN RAISE EXCEPTION 'developer_required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT o.id,o.name,o.slug,o.timezone,(SELECT max(s.expires_at) FROM private.developer_support_sessions s
 WHERE s.org_id=o.id AND s.user_id=auth.uid() AND s.closed_at IS NULL AND s.expires_at>now()) FROM public.organizations o ORDER BY o.name;
END; $$;
CREATE FUNCTION private.start_developer_support(target_org UUID,support_reason TEXT) RETURNS TIMESTAMPTZ
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE until_at TIMESTAMPTZ:=clock_timestamp()+interval '1 hour'; session_id UUID;
BEGIN
 IF NOT private.is_developer(auth.uid()) THEN RAISE EXCEPTION 'developer_required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.platform_developers WHERE user_id=auth.uid() AND enabled FOR SHARE;
 IF char_length(trim(support_reason)) NOT BETWEEN 8 AND 500 THEN RAISE EXCEPTION 'support_reason_required'; END IF;
 -- A developer can have only one active workspace at a time.
 UPDATE private.developer_support_sessions SET closed_at=clock_timestamp() WHERE user_id=auth.uid() AND closed_at IS NULL;
 INSERT INTO private.developer_support_sessions(user_id,org_id,reason,expires_at) VALUES(auth.uid(),target_org,trim(support_reason),until_at) RETURNING id INTO session_id;
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id,detail) VALUES(auth.uid(),target_org,'support_started',session_id,jsonb_build_object('reason',trim(support_reason)));
 RETURN until_at;
END; $$;
CREATE FUNCTION private.end_developer_support() RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.is_developer(auth.uid()) THEN RAISE EXCEPTION 'developer_required' USING ERRCODE='42501'; END IF;
 WITH closed AS(UPDATE private.developer_support_sessions SET closed_at=clock_timestamp() WHERE user_id=auth.uid() AND closed_at IS NULL RETURNING org_id,id)
 INSERT INTO private.access_audit(actor_id,org_id,action,target_id) SELECT auth.uid(),org_id,'support_ended',id FROM closed;
END; $$;
CREATE FUNCTION private.create_client_workspace(workspace_name TEXT,workspace_slug TEXT) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_id UUID;
BEGIN
 IF NOT private.is_developer(auth.uid()) THEN RAISE EXCEPTION 'developer_required' USING ERRCODE='42501'; END IF;
 IF char_length(trim(workspace_name)) NOT BETWEEN 2 AND 120 OR workspace_slug!~'^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(workspace_slug)>63 THEN RAISE EXCEPTION 'invalid_workspace'; END IF;
 INSERT INTO public.organizations(name,slug,timezone) VALUES(trim(workspace_name),workspace_slug,'America/Toronto') RETURNING id INTO target_id;
 INSERT INTO private.access_audit(actor_id,org_id,action) VALUES(auth.uid(),target_id,'workspace_created'); RETURN target_id;
END; $$;
CREATE FUNCTION public.developer_workspaces() RETURNS TABLE(id UUID,name TEXT,slug TEXT,timezone TEXT,support_expires_at TIMESTAMPTZ) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM private.developer_workspaces(); $$;
CREATE FUNCTION public.start_developer_support(target_org UUID,support_reason TEXT) RETURNS TIMESTAMPTZ LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.start_developer_support(target_org,support_reason); $$;
CREATE FUNCTION public.end_developer_support() RETURNS VOID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.end_developer_support(); $$;
CREATE FUNCTION public.create_client_workspace(workspace_name TEXT,workspace_slug TEXT) RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.create_client_workspace(workspace_name,workspace_slug); $$;

-- Record developer mutations without storing message contents, credentials or tokens.
CREATE FUNCTION private.audit_developer_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE row_data JSONB; target_org UUID;
BEGIN
 IF auth.uid() IS NOT NULL AND private.is_developer(auth.uid()) THEN
  row_data:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  target_org:=(row_data->>'org_id')::UUID;
  IF target_org IS NULL AND TG_TABLE_NAME='organizations' THEN target_org:=(row_data->>'id')::UUID; END IF;
  INSERT INTO private.access_audit(actor_id,org_id,action,target_id,detail) VALUES(auth.uid(),target_org,'support_mutation',(row_data->>'id')::UUID,jsonb_build_object('table',TG_TABLE_NAME,'operation',TG_OP));
 END IF;
 RETURN NULL;
END; $$;
DO $$ DECLARE t TEXT; BEGIN FOREACH t IN ARRAY ARRAY['organizations','memberships','posts','post_channels','channels','content_items','schedule_batches','whatsapp_senders'] LOOP
 EXECUTE format('CREATE TRIGGER developer_change_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.audit_developer_change()',t);
END LOOP; END; $$;

REVOKE ALL ON FUNCTION private.is_developer(UUID),private.workspace_role(UUID),private.access_org_ids(TEXT),private.current_developer(),private.lock_workspace_access(UUID,TEXT),private.developer_workspaces(),private.start_developer_support(UUID,TEXT),private.end_developer_support(),private.create_client_workspace(TEXT,TEXT),private.audit_developer_change() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.workspace_role(UUID),private.access_org_ids(TEXT),private.current_developer(),private.developer_workspaces(),private.start_developer_support(UUID,TEXT),private.end_developer_support(),private.create_client_workspace(TEXT,TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.workspace_role(UUID),public.is_platform_developer(),public.developer_workspaces(),public.start_developer_support(UUID,TEXT),public.end_developer_support(),public.create_client_workspace(TEXT,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workspace_role(UUID),public.is_platform_developer(),public.developer_workspaces(),public.start_developer_support(UUID,TEXT),public.end_developer_support(),public.create_client_workspace(TEXT,TEXT) TO authenticated;
