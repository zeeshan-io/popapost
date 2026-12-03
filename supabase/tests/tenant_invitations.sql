-- Synthetic, rollback-only proof against a real isolated Supabase database.
\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.check_true(value BOOLEAN, label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', label; END IF; END; $$;
CREATE FUNCTION pg_temp.expect_error(command TEXT, expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    IF position(expected IN SQLERRM) > 0 OR SQLSTATE = expected THEN RETURN; END IF;
    RAISE EXCEPTION 'Unexpected failure: % (expected %)', SQLERRM, expected;
  END;
  RAISE EXCEPTION 'Expected denial: %', expected;
END; $$;

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  ('20000000-0000-4000-8000-000000000001', 'owner@example.invalid', now()),
  ('20000000-0000-4000-8000-000000000002', 'admin@example.invalid', now()),
  ('20000000-0000-4000-8000-000000000003', 'other@example.invalid', now()),
  ('20000000-0000-4000-8000-000000000004', 'unverified@example.invalid', NULL),
  ('20000000-0000-4000-8000-000000000005', 'member@example.invalid', now()),
  ('20000000-0000-4000-8000-000000000006', 'wrong@example.invalid', now());
INSERT INTO public.organizations (id, name, slug) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Synthetic Masjid', 'synthetic-team-a'),
  ('10000000-0000-4000-8000-000000000002', 'Other Synthetic Masjid', 'synthetic-team-b');
INSERT INTO public.memberships (id, org_id, user_id, role) VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'owner'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'owner'),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 'member');

SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}',true); END; $$;
SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','admin@example.invalid',encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'));
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}',true); END; $$;
SELECT pg_temp.expect_error($q$SELECT * FROM public.resolve_team_invitation_for_org(repeat('a',64),'10000000-0000-4000-8000-000000000002')$q$,'42501');
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation_for_org(repeat('a',64),'10000000-0000-4000-8000-000000000002')$q$,'42501');
SELECT pg_temp.check_true((SELECT count(*)=0 FROM public.memberships WHERE user_id=auth.uid()),'wrong domain does not grant membership');
SELECT pg_temp.check_true((SELECT organization_name='Synthetic Masjid' FROM public.resolve_team_invitation_for_org(repeat('a',64),'10000000-0000-4000-8000-000000000001')),'matching domain resolves verified invitation');
SELECT public.accept_team_invitation_for_org(repeat('a',64),'10000000-0000-4000-8000-000000000001');
SELECT public.accept_team_invitation_for_org(repeat('a',64),'10000000-0000-4000-8000-000000000001');
SELECT pg_temp.check_true((SELECT count(*)=1 FROM public.memberships WHERE user_id=auth.uid()),'matching domain acceptance is idempotent');
ROLLBACK;
SELECT 'Domain-scoped invitation proof passed.';
