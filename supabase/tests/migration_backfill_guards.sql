\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
DO $$ BEGIN
 BEGIN UPDATE public.posts SET content_id=content_id WHERE id=(SELECT id FROM public.posts LIMIT 1);
 EXCEPTION WHEN insufficient_privilege THEN RETURN;
 END;
 RAISE EXCEPTION 'Publisher guard did not reject missing actor';
END; $$;
ALTER TABLE public.posts DISABLE TRIGGER posts_require_publisher;
ALTER TABLE public.post_channels DISABLE TRIGGER post_channels_require_publisher;
UPDATE public.posts SET content_id=content_id;
UPDATE public.post_channels SET content_id=content_id;
ALTER TABLE public.post_channels ENABLE TRIGGER post_channels_require_publisher;
ALTER TABLE public.posts ENABLE TRIGGER posts_require_publisher;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgname IN('posts_require_publisher','post_channels_require_publisher') AND tgenabled<>'O') THEN RAISE EXCEPTION 'Guard was not restored'; END IF;
 BEGIN UPDATE public.posts SET content_id=content_id WHERE id=(SELECT id FROM public.posts LIMIT 1);
 EXCEPTION WHEN insufficient_privilege THEN RETURN;
 END;
 RAISE EXCEPTION 'Publisher guard was left bypassed';
END; $$;
ROLLBACK;
SELECT 'Migration metadata backfill and restored publisher guards passed.';
