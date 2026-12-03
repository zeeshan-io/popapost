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
INSERT INTO public.whatsapp_senders(id,org_id,label,state,ever_working,checked_at,accepted_by,policy_version) VALUES
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Synthetic main','working',true,now(),'20000000-0000-4000-8000-000000000001','2026-11-23-v1');
INSERT INTO public.channels (id, org_id, platform, name, external_id, is_selected, sender_id) VALUES
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'whatsapp', 'Synthetic group', '100000000001@g.us', true, '70000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'whatsapp', 'Unapproved synthetic group', '100000000002@g.us', false, '70000000-0000-4000-8000-000000000001');
INSERT INTO public.posts (id, org_id, created_by, image_path) VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/image.jpg'),
  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', NULL);
INSERT INTO storage.objects (bucket_id, name) VALUES ('post-media',
  '10000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/image.jpg');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_temp.check_true((SELECT count(*) = 2 FROM public.list_organization_team('10000000-0000-4000-8000-000000000001')), 'owner lists own team');
SELECT pg_temp.expect_error($q$SELECT * FROM public.list_organization_team('10000000-0000-4000-8000-000000000002')$q$, '42501');
SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001',
  ' Admin@Example.invalid ', encode(sha256(convert_to(repeat('a', 64), 'UTF8')), 'hex'));
SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001',
  'admin@example.invalid', encode(sha256(convert_to(repeat('a', 64), 'UTF8')), 'hex'));
SELECT pg_temp.check_true((SELECT count(*) = 1 FROM public.team_audit WHERE action = 'invited'), 'create retries do not duplicate invitations or audit');
SELECT pg_temp.expect_error($q$SELECT token_hash FROM public.team_invitations$q$, '42501');
SELECT pg_temp.expect_error($q$UPDATE public.memberships SET role = 'owner' WHERE role = 'member'$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000009',
  'admin@example.invalid', repeat('b', 64))$q$, 'team_pending_invitation');
SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004',
  'unverified@example.invalid', encode(sha256(convert_to(repeat('d', 64), 'UTF8')), 'hex'));
SELECT pg_temp.expect_error($q$SELECT public.remove_team_administrator('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001')$q$, 'team_owner_protected');

SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('a',64))$q$, 'team_invitation_unavailable');
SELECT pg_temp.expect_error($q$SELECT * FROM public.resolve_team_invitation(repeat('a',64))$q$, 'team_invitation_unavailable');
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('d',64))$q$, 'team_email_verification_required');

SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT pg_temp.check_true((SELECT organization_name = 'Synthetic Masjid' FROM public.resolve_team_invitation(repeat('a',64))), 'matching verified email reviews invitation');
SELECT public.accept_team_invitation(repeat('a',64));
SELECT public.accept_team_invitation(repeat('a',64));
SELECT pg_temp.check_true((SELECT count(*) = 1 FROM public.memberships WHERE user_id = auth.uid() AND role = 'admin'), 'accept retries create one admin');
SELECT pg_temp.check_true((SELECT count(*) = 0 FROM public.team_invitations), 'admin cannot read invitation inventory');
SELECT pg_temp.check_true((SELECT count(*) = 0 FROM public.team_audit), 'admin cannot read team audit');
SELECT pg_temp.check_true((SELECT count(*) = 1 FROM public.channels), 'admin sees approved groups only');
SELECT pg_temp.expect_error($q$SELECT * FROM public.list_organization_team('10000000-0000-4000-8000-000000000001')$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000008', 'wrong@example.invalid', repeat('f',64))$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT public.revoke_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004')$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT public.remove_team_administrator('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001')$q$, '42501');
SELECT pg_temp.expect_error($q$INSERT INTO public.memberships (user_id, org_id, role) VALUES ('20000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','admin')$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT public.sync_whatsapp_channels('10000000-0000-4000-8000-000000000001', '[{"jid":"100000000003@g.us","name":"Unapproved"}]')$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT public.set_whatsapp_channel_selected('40000000-0000-4000-8000-000000000001', false)$q$, '42501');
SELECT public.finalize_post('50000000-0000-4000-8000-000000000001', 'Synthetic announcement', 'Synthetic caption', ARRAY['40000000-0000-4000-8000-000000000001']::UUID[], now() + interval '1 day');
SELECT pg_temp.check_true((SELECT status = 'scheduled' FROM public.posts WHERE id = '50000000-0000-4000-8000-000000000001'), 'admin schedules to approved group');
SELECT pg_temp.expect_error($q$SELECT public.create_organization('Another organization','invalid-second-org')$q$, 'already belongs');

SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT pg_temp.expect_error($q$SELECT * FROM public.prepare_post_draft('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001')$q$, '42501');
SELECT pg_temp.expect_error($q$UPDATE public.posts SET caption = 'Denied member write' WHERE id = '50000000-0000-4000-8000-000000000005'$q$, '42501');
SELECT pg_temp.expect_error($q$INSERT INTO storage.objects(bucket_id,name) VALUES ('post-media','10000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000005/image.jpg')$q$, '42501');

SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT pg_temp.check_true((SELECT count(*) = 0 FROM public.posts), 'cross-organization reads stay isolated');
SELECT pg_temp.expect_error($q$SELECT public.finalize_post('50000000-0000-4000-8000-000000000001',NULL,'Denied',ARRAY['40000000-0000-4000-8000-000000000001']::UUID[],now()+interval '1 day')$q$, 'unavailable');

SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT public.revoke_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004');
SELECT public.revoke_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004');
SELECT public.remove_team_administrator('10000000-0000-4000-8000-000000000001', (SELECT id FROM public.memberships WHERE user_id = '20000000-0000-4000-8000-000000000002'));
SELECT pg_temp.check_true((SELECT count(*) = 1 FROM public.team_audit WHERE action = 'removed'), 'removal recorded once');
SELECT pg_temp.check_true((SELECT status = 'scheduled' FROM public.posts WHERE id = '50000000-0000-4000-8000-000000000001'), 'removal preserves organization schedules');

-- Reuse the same identity claims: revocation must not depend on refreshing JWTs.
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT pg_temp.check_true((SELECT count(*) = 0 FROM public.posts), 'removed admin cannot read posts');
SELECT pg_temp.check_true((SELECT count(*) = 0 FROM public.channels), 'removed admin cannot read channels');
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('a',64))$q$, 'team_invitation_unavailable');
SELECT pg_temp.expect_error($q$SELECT * FROM public.prepare_post_draft('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002')$q$, 'Not authorized');
SELECT pg_temp.expect_error($q$SELECT public.finalize_post('50000000-0000-4000-8000-000000000001',NULL,'Denied',ARRAY['40000000-0000-4000-8000-000000000001']::UUID[],now()+interval '1 day')$q$, 'unavailable');

RESET ROLE;
-- Exercise expiry and revocation with a verified identity, rather than allowing
-- an unverified-email denial to mask either rule.
UPDATE auth.users SET email_confirmed_at = now() WHERE id = '20000000-0000-4000-8000-000000000004';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('d',64))$q$, 'team_invitation_unavailable');
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT * FROM public.create_team_invitation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000006',
  'wrong@example.invalid', encode(sha256(convert_to(repeat('e', 64), 'UTF8')), 'hex'));
RESET ROLE;
UPDATE public.team_invitations SET expires_at = now() - interval '1 second' WHERE id = '60000000-0000-4000-8000-000000000006';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('e',64))$q$, 'team_invitation_unavailable');
SELECT pg_temp.expect_error($q$SELECT * FROM public.resolve_team_invitation(repeat('e',64))$q$, 'team_invitation_unavailable');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.expect_error($q$SELECT public.accept_team_invitation(repeat('a',64))$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT * FROM public.list_organization_team('10000000-0000-4000-8000-000000000001')$q$, '42501');
SELECT pg_temp.expect_error($q$SELECT email FROM public.team_invitations$q$, '42501');

ROLLBACK;
SELECT 'Team access, publication, isolation, replay, and revocation checks passed.' AS result;
