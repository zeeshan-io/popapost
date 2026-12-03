-- Synthetic rollback-only sender, tenancy, hold, and dispatch-fence proof.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.ok(value BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END; $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
  BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF position(expected IN SQLERRM)>0 OR SQLSTATE=expected THEN RETURN; END IF;RAISE EXCEPTION 'Unexpected error: %',SQLERRM;END;
  RAISE EXCEPTION 'Expected denial: %',expected;
END; $$;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('21000000-0000-4000-8000-000000000001','sender-owner@example.invalid',now()),
 ('21000000-0000-4000-8000-000000000002','sender-admin@example.invalid',now()),
 ('21000000-0000-4000-8000-000000000003','sender-other@example.invalid',now());
INSERT INTO public.organizations(id,name,slug) VALUES
 ('11000000-0000-4000-8000-000000000001','Synthetic sender school','sender-proof-one'),
 ('11000000-0000-4000-8000-000000000002','Other synthetic organization','sender-proof-two');
INSERT INTO public.memberships(user_id,org_id,role) VALUES
 ('21000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001','owner'),
 ('21000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000001','admin'),
 ('21000000-0000-4000-8000-000000000003','11000000-0000-4000-8000-000000000002','owner');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','Main','2026-11-23-v1');
SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000002','Youth','2026-11-23-v1');
SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000002','Youth','2026-11-23-v1');
SELECT pg_temp.ok((SELECT count(*)=2 FROM public.whatsapp_senders),'retries preserve two distinct senders');
SELECT pg_temp.denied($q$SELECT session_ref FROM public.whatsapp_senders$q$,'42501');
SELECT pg_temp.denied($q$UPDATE public.whatsapp_senders SET enabled=false$q$,'42501');
SELECT pg_temp.ok(public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000001',0,'working'),'first observation accepted');
SELECT pg_temp.ok(NOT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000001',0,'offline'),'stale observation ignored');
SELECT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000002',0,'working');
CREATE TEMP TABLE chosen_groups(sender UUID,channel UUID);
INSERT INTO chosen_groups VALUES
 ('71000000-0000-4000-8000-000000000001',public.approve_whatsapp_group('71000000-0000-4000-8000-000000000001','100000000001@g.us','Synthetic group',2)),
 ('71000000-0000-4000-8000-000000000002',public.approve_whatsapp_group('71000000-0000-4000-8000-000000000002','100000000001@g.us','Synthetic group',2));
SELECT pg_temp.ok((SELECT count(DISTINCT channel)=2 FROM chosen_groups),'same WhatsApp group has separate sender approvals');
SELECT public.approve_whatsapp_group('71000000-0000-4000-8000-000000000001','100000000001@g.us','Synthetic group',2);
SELECT pg_temp.ok((SELECT count(*)=2 FROM public.channels),'approval retries do not duplicate channels');
SELECT pg_temp.denied($q$UPDATE public.channels SET external_id='100000000002@g.us'$q$,'immutable_channel_identity');
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
SELECT pg_temp.denied($q$SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001',gen_random_uuid(),'Denied','2026-11-23-v1')$q$,'42501');
SELECT pg_temp.denied($q$SELECT * FROM public.whatsapp_sender_runtime('71000000-0000-4000-8000-000000000001')$q$,'42501');
SELECT pg_temp.denied($q$SELECT public.disable_whatsapp_sender('71000000-0000-4000-8000-000000000001')$q$,'42501');
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.whatsapp_senders),'cross-organization sender rows hidden');
SELECT pg_temp.denied($q$SELECT public.approve_whatsapp_group('71000000-0000-4000-8000-000000000001','100000000001@g.us','Denied',2)$q$,'42501');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
INSERT INTO public.posts(id,org_id,created_by,image_path) SELECT ('51000000-0000-4000-8000-'||lpad(n::TEXT,12,'0'))::UUID,
 '11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001',
 '11000000-0000-4000-8000-000000000001/51000000-0000-4000-8000-'||lpad(n::TEXT,12,'0')||'/image.jpg' FROM generate_series(1,3) n;
INSERT INTO storage.objects(bucket_id,name) SELECT 'post-media',image_path FROM public.posts WHERE org_id='11000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT public.finalize_post('51000000-0000-4000-8000-000000000001','Main post','Synthetic caption',ARRAY[(SELECT channel FROM chosen_groups WHERE sender='71000000-0000-4000-8000-000000000001')],now()+interval '1 day');
SELECT public.finalize_post('51000000-0000-4000-8000-000000000002','Youth post','Synthetic caption',ARRAY[(SELECT channel FROM chosen_groups WHERE sender='71000000-0000-4000-8000-000000000002')],now()+interval '1 day');
SELECT pg_temp.denied($q$SELECT public.finalize_post('51000000-0000-4000-8000-000000000003','Mixed','Synthetic',ARRAY(SELECT channel FROM chosen_groups),now()+interval '1 day')$q$,'mixed_post_senders');
SELECT pg_temp.ok((SELECT sender_id='71000000-0000-4000-8000-000000000001' FROM public.posts WHERE id='51000000-0000-4000-8000-000000000001'),'main sender persisted');
SELECT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000002',1,'offline');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
UPDATE public.post_channels SET scheduled_at=now()-interval '1 second' WHERE org_id='11000000-0000-4000-8000-000000000001';
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
SELECT pg_temp.denied($q$SELECT * FROM public.materialize_and_claim_due_deliveries('legacy','default',10,60)$q$,'42501');
CREATE TEMP TABLE claimed AS SELECT * FROM public.claim_sender_deliveries('synthetic-worker',10,60);
SELECT pg_temp.ok((SELECT count(*)=1 FROM claimed),'offline sender does not block ready sender');
SELECT pg_temp.ok((SELECT provider_session_ref=(SELECT session_ref FROM public.whatsapp_senders WHERE id='71000000-0000-4000-8000-000000000001') FROM claimed),'payload uses explicit sender, never a global default');
SELECT pg_temp.ok((SELECT hold_reason='connection_unavailable' FROM public.post_channels WHERE post_id='51000000-0000-4000-8000-000000000002'),'offline due post held before materialization');
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.claim_sender_deliveries('other-worker',10,60)),'second worker cannot duplicate a claim');
SELECT public.reserve_waha_send_slot(claimed_delivery_id,claimed_token,15) IS NOT NULL FROM claimed;
SELECT pg_temp.ok((SELECT public.begin_delivery_dispatch(claimed_delivery_id,claimed_token) FROM claimed),'ready bound sender passes final dispatch gate');
SELECT public.record_delivery_submitted(claimed_delivery_id,claimed_token,'synthetic-message') FROM claimed;
SELECT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000002',2,'working');
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.claim_sender_deliveries('after-recovery',10,60)),'recovery does not automatically release held work');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT pg_temp.denied($q$UPDATE public.posts SET sender_id='71000000-0000-4000-8000-000000000002' WHERE id='51000000-0000-4000-8000-000000000001'$q$,'immutable_delivery_sender');
SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000004','Youth','2026-11-23-v1','71000000-0000-4000-8000-000000000002');
SELECT pg_temp.ok((SELECT sender_id='71000000-0000-4000-8000-000000000002' FROM public.posts WHERE id='51000000-0000-4000-8000-000000000002'),'replacement does not reassign old schedule');
SELECT pg_temp.ok(NOT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000002',4,'working'),'late observation cannot resurrect disabled generation');
SELECT pg_temp.denied($q$SELECT public.recover_whatsapp_post('51000000-0000-4000-8000-000000000002',now()+interval '2 days')$q$,'connection_not_ready');
SELECT public.observe_whatsapp_sender('71000000-0000-4000-8000-000000000004',0,'working');
INSERT INTO chosen_groups VALUES ('71000000-0000-4000-8000-000000000004',public.approve_whatsapp_group('71000000-0000-4000-8000-000000000004','100000000001@g.us','Synthetic group',2));
SELECT * FROM public.update_scheduled_post('51000000-0000-4000-8000-000000000002',gen_random_uuid(),
 (SELECT updated_at FROM public.posts WHERE id='51000000-0000-4000-8000-000000000002'),'Youth reviewed','Synthetic caption',
 ARRAY[(SELECT channel FROM chosen_groups WHERE sender='71000000-0000-4000-8000-000000000004')],now()+interval '1 day',NULL);
SELECT pg_temp.ok((SELECT sender_id='71000000-0000-4000-8000-000000000004' FROM public.posts WHERE id='51000000-0000-4000-8000-000000000002'),'explicit review may rebind an unmaterialized schedule');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
UPDATE public.post_channels SET scheduled_at=now()-interval '1 second' WHERE post_id='51000000-0000-4000-8000-000000000002';
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
CREATE TEMP TABLE next_claim AS SELECT * FROM public.claim_sender_deliveries('before-replacement',10,60);
SELECT pg_temp.ok((SELECT count(*)=1 FROM next_claim),'reviewed replacement can be claimed');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT public.create_whatsapp_sender('11000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000005','Youth','2026-11-23-v1','71000000-0000-4000-8000-000000000004');
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
SELECT pg_temp.ok((SELECT NOT public.begin_delivery_dispatch(claimed_delivery_id,claimed_token) FROM next_claim),'replacement between claim and dispatch is fenced');
SELECT pg_temp.ok((SELECT public.hold_claimed_whatsapp_delivery(claimed_delivery_id,claimed_token,'sender_changed') FROM next_claim),'undispatched claim safely held');
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.claim_sender_deliveries('no-fallback',10,60)),'no automatic fallback to another sender');
ROLLBACK;
SELECT 'Sender isolation, immutable routing, reconnect, outage hold and dispatch fencing passed.' AS result;
