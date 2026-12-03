-- Focused rollback-only label ownership and immutable-routing proof.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.ok(value BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END; $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE=expected OR position(expected IN SQLERRM)>0 THEN RETURN; END IF;
    RAISE EXCEPTION 'Unexpected error: %',SQLSTATE;
  END;
  RAISE EXCEPTION 'Expected denial: %',expected;
END; $$;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('22000000-0000-4000-8000-000000000001','rename-owner@example.invalid',now()),
 ('22000000-0000-4000-8000-000000000002','rename-admin@example.invalid',now()),
 ('22000000-0000-4000-8000-000000000003','rename-other@example.invalid',now());
INSERT INTO public.organizations(id,name,slug) VALUES
 ('12000000-0000-4000-8000-000000000001','Synthetic labels','synthetic-label-proof'),
 ('12000000-0000-4000-8000-000000000002','Other synthetic labels','synthetic-label-other');
INSERT INTO public.memberships(org_id,user_id,role) VALUES
 ('12000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','owner'),
 ('12000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000002','admin'),
 ('12000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000003','owner');
INSERT INTO public.whatsapp_senders(id,org_id,label,state,ever_working,checked_at,policy_version,accepted_by) VALUES
 ('72000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000001','Main','working',true,now(),'2026-11-23-v1','22000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000002','12000000-0000-4000-8000-000000000001','Youth','working',true,now(),'2026-11-23-v1','22000000-0000-4000-8000-000000000001');
CREATE TEMP TABLE before_labels AS SELECT * FROM public.whatsapp_senders WHERE id='72000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"22000000-0000-4000-8000-000000000001","role":"authenticated"}',true); END; $$;
SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Main announcements','Main');
SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Main announcements','Main');
SELECT pg_temp.ok((SELECT label='Main announcements' FROM public.whatsapp_senders WHERE id='72000000-0000-4000-8000-000000000001'),'owner label saved and retry succeeds');
SELECT pg_temp.denied($q$SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Stale edit','Main')$q$,'number_label_changed');
SELECT pg_temp.denied($q$SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Youth','Main announcements')$q$,'number_label_in_use');
SELECT pg_temp.denied($q$SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','1234567890','Main announcements')$q$,'invalid_number_label');
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"22000000-0000-4000-8000-000000000002","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Admin edit','Main announcements')$q$,'42501');
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"22000000-0000-4000-8000-000000000003","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT public.rename_whatsapp_sender('72000000-0000-4000-8000-000000000001','Other edit','Main announcements')$q$,'42501');
RESET ROLE;
SELECT pg_temp.ok((SELECT (to_jsonb(s)-'label')=(to_jsonb(b)-'label') FROM public.whatsapp_senders s JOIN before_labels b USING(id)),'every connection field except label preserved');
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"22000000-0000-4000-8000-000000000002","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT public.accept_whatsapp_group_metadata('72000000-0000-4000-8000-000000000001','2026-11-23-groups-v1')$q$,'42501');
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"22000000-0000-4000-8000-000000000001","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT public.accept_whatsapp_group_metadata('72000000-0000-4000-8000-000000000001','wrong-policy')$q$,'group_metadata_policy_required');
SELECT public.accept_whatsapp_group_metadata('72000000-0000-4000-8000-000000000001','2026-11-23-groups-v1');
SELECT pg_temp.ok((SELECT group_metadata_accepted_at IS NOT NULL FROM public.whatsapp_senders WHERE id='72000000-0000-4000-8000-000000000001'),'owner metadata consent recorded');
SELECT public.accept_whatsapp_group_metadata('72000000-0000-4000-8000-000000000001','2026-11-23-groups-v1');
RESET ROLE;
SELECT pg_temp.ok((SELECT (s.session_ref,s.state,s.enabled,s.revision)=(b.session_ref,b.state,b.enabled,b.revision) FROM public.whatsapp_senders s JOIN before_labels b USING(id)),'consent preserves pairing and observation state');
SELECT pg_temp.ok((SELECT group_metadata_accepted_by='22000000-0000-4000-8000-000000000001' FROM public.whatsapp_senders WHERE id='72000000-0000-4000-8000-000000000001'),'consent binds owner identity');
ROLLBACK;
SELECT 'Focused label edit and group consent proof passed.' AS result;
