\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.ok(value BOOLEAN,label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END; $$;
CREATE FUNCTION pg_temp.denied(command TEXT,expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$ BEGIN
 BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=expected OR position(expected IN SQLERRM)>0 THEN RETURN; END IF;RAISE EXCEPTION 'Unexpected: %',SQLERRM;END;
 RAISE EXCEPTION 'Expected denial: %',expected;
END; $$;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('23000000-0000-4000-8000-000000000001','planner-owner@example.invalid',now()),('23000000-0000-4000-8000-000000000002','planner-admin@example.invalid',now()),
 ('23000000-0000-4000-8000-000000000003','planner-member@example.invalid',now()),('23000000-0000-4000-8000-000000000004','planner-other@example.invalid',now());
INSERT INTO public.organizations(id,name,slug) VALUES('13000000-0000-4000-8000-000000000001','Synthetic planner','synthetic-planner-proof'),('13000000-0000-4000-8000-000000000002','Other synthetic planner','synthetic-planner-other');
INSERT INTO public.memberships(org_id,user_id,role) VALUES
 ('13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000001','owner'),('13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000002','admin'),
 ('13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000003','member'),('13000000-0000-4000-8000-000000000002','23000000-0000-4000-8000-000000000004','owner');
INSERT INTO public.whatsapp_senders(id,org_id,label,state,checked_at,policy_version,accepted_by) VALUES
 ('73000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000001','Main','working',now(),'2026-11-23-v1','23000000-0000-4000-8000-000000000001'),
 ('73000000-0000-4000-8000-000000000002','13000000-0000-4000-8000-000000000001','Youth','working',now(),'2026-11-23-v1','23000000-0000-4000-8000-000000000001');
INSERT INTO public.channels(id,org_id,sender_id,platform,name,external_id,is_selected) VALUES
 ('43000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','whatsapp','Synthetic group','100000000001@g.us',true),
 ('43000000-0000-4000-8000-000000000002','13000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000002','whatsapp','Synthetic other sender','100000000002@g.us',true);
INSERT INTO public.posts(id,org_id,created_by,image_path) VALUES('53000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000002','13000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001/image.jpg');
INSERT INTO storage.objects(bucket_id,name) VALUES('post-media','13000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001/image.jpg');
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"23000000-0000-4000-8000-000000000002","role":"authenticated"}',true); END; $$;
CREATE TEMP TABLE png_asset AS SELECT * FROM public.prepare_content_asset('13000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000091','image/png');
SELECT pg_temp.ok((SELECT image_path LIKE '%/image.png' FROM png_asset),'native PNG path');
SELECT pg_temp.ok((SELECT a.post_id=b.post_id FROM png_asset a CROSS JOIN public.prepare_content_asset('13000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000091','image/png') b),'asset retry stable');
SELECT pg_temp.denied($q$SELECT * FROM public.prepare_content_asset('13000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000091','image/jpeg')$q$,'content_asset_format_changed');
INSERT INTO storage.objects(bucket_id,name) SELECT 'post-media',image_path FROM png_asset;
SELECT * FROM public.save_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000091','93000000-0000-4000-8000-000000000092',NULL,'Native PNG','PNG caption','event',(SELECT post_id FROM png_asset),(SELECT image_path FROM png_asset));
SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000091','63000000-0000-4000-8000-000000000091',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000091'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '60 days']);
SELECT pg_temp.ok((SELECT image_path=(SELECT image_path FROM png_asset) FROM public.posts WHERE schedule_batch_id='83000000-0000-4000-8000-000000000091'),'PNG snapshot preserved');
SELECT * FROM public.save_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',NULL,'Weekly reminder','Original reviewed message','program',NULL,NULL);
SELECT * FROM public.save_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',NULL,'Weekly reminder','Original reviewed message','program',NULL,NULL);
SELECT * FROM public.save_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000002',NULL,'Poster','Poster message','event','53000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001/image.jpg');
SELECT pg_temp.ok((SELECT count(*)=2 FROM public.content_items WHERE org_id='13000000-0000-4000-8000-000000000001' AND id IN('63000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000002')),'content retry is idempotent');
-- Emulate the Storage API's transaction flag; row-level policies still apply.
SET LOCAL storage.allow_delete_query='true';
DELETE FROM storage.objects WHERE name='13000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001/image.jpg';
SELECT pg_temp.ok(EXISTS(SELECT 1 FROM storage.objects WHERE name='13000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001/image.jpg'),'library asset cannot be deleted');
SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',
 (SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '1 day',date_trunc('minute',now())+interval '2 days']);
SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',
 (SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '2 days',date_trunc('minute',now())+interval '1 day']);
SELECT pg_temp.ok((SELECT count(*)=2 FROM public.posts WHERE schedule_batch_id='83000000-0000-4000-8000-000000000001'),'batch response retry does not create more posts');
SELECT pg_temp.denied($q$SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001',gen_random_uuid(),'63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '1 day'])$q$,'content_already_scheduled');
SELECT pg_temp.denied($q$SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001',gen_random_uuid(),'63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000002']::UUID[],ARRAY[date_trunc('minute',now())+interval '3 days'])$q$,'publishing_groups_unavailable');
CREATE TEMP TABLE old_version AS SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001';
SELECT * FROM public.save_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000003',(SELECT updated_at FROM old_version),'Weekly reminder','New library version','program',NULL,NULL);
SELECT pg_temp.ok((SELECT bool_and(caption='Original reviewed message') FROM public.posts WHERE schedule_batch_id='83000000-0000-4000-8000-000000000001'),'library edits do not rewrite scheduled snapshots');
SELECT pg_temp.denied($q$SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001',gen_random_uuid(),'63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM old_version),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '3 days'])$q$,'content_changed');
SELECT public.archive_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),true);
SELECT pg_temp.denied($q$SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001',gen_random_uuid(),'63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '3 days'])$q$,'content_unavailable');
SELECT pg_temp.ok((SELECT canceled_count=2 FROM public.cancel_content_batch('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001')),'cancel unprocessed batch');
SELECT public.archive_library_content('13000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',(SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),false);
SELECT * FROM public.create_content_schedule('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000002','63000000-0000-4000-8000-000000000001',
 (SELECT updated_at FROM public.content_items WHERE id='63000000-0000-4000-8000-000000000001'),'73000000-0000-4000-8000-000000000001',ARRAY['43000000-0000-4000-8000-000000000001']::UUID[],ARRAY[date_trunc('minute',now())+interval '1 day',date_trunc('minute',now())+interval '2 days']);
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"23000000-0000-4000-8000-000000000003","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT * FROM public.cancel_content_batch('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000002')$q$,'42501');
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.content_items WHERE org_id='13000000-0000-4000-8000-000000000001'),'non-publisher cannot read library');
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"23000000-0000-4000-8000-000000000004","role":"authenticated"}',true); END; $$;
SELECT pg_temp.denied($q$SELECT * FROM public.cancel_content_batch('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000002')$q$,'42501');
RESET ROLE;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true); END; $$;
UPDATE public.post_channels SET scheduled_at='2000-01-01T00:00:00Z' WHERE id=(SELECT pc.id FROM public.post_channels pc JOIN public.posts p ON p.id=pc.post_id WHERE p.schedule_batch_id='83000000-0000-4000-8000-000000000002' ORDER BY pc.id LIMIT 1);
SET LOCAL ROLE service_role;
CREATE TEMP TABLE claimed_text AS SELECT * FROM public.claim_sender_deliveries('planner-proof',1,60);
SELECT pg_temp.ok((SELECT count(*)=1 AND bool_and(post_message_kind='text' AND post_image_path IS NULL) FROM claimed_text),'text snapshot materializes through existing queue');
SELECT public.reserve_waha_send_slot(claimed_delivery_id,claimed_token,15) FROM claimed_text;
SELECT pg_temp.ok((SELECT public.begin_delivery_dispatch(claimed_delivery_id,claimed_token) FROM claimed_text),'text uses fenced final dispatch gate');
SELECT public.record_delivery_submitted(claimed_delivery_id,claimed_token,'synthetic-text-accepted') FROM claimed_text;
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM set_config('request.jwt.claims','{"sub":"23000000-0000-4000-8000-000000000002","role":"authenticated"}',true); END; $$;
SELECT pg_temp.ok((SELECT canceled_count=1 AND retained_count=1 FROM public.cancel_content_batch('13000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000002')),'batch cancellation preserves processed outcomes');
ROLLBACK;
SELECT 'Content ownership, snapshots, batch retries, duplicate slots, cancellation and text dispatch proof passed.' AS result;
