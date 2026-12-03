-- Reusable content and explicit, reviewed posting occurrences. No infinite
-- recurrence or global sender fallback is introduced.
CREATE TABLE public.content_items (
  id UUID PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  caption TEXT NOT NULL CHECK (char_length(trim(caption)) BETWEEN 1 AND 4096),
  category TEXT NOT NULL CHECK (category IN ('program','event','announcement','other')),
  asset_post_id UUID,
  image_path TEXT,
  archived_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  updated_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_save_key UUID,
  last_save_hash TEXT,
  UNIQUE(id,org_id),
  FOREIGN KEY(asset_post_id,org_id) REFERENCES public.posts(id,org_id),
  CHECK ((asset_post_id IS NULL)=(image_path IS NULL))
);
CREATE INDEX content_items_org_updated ON public.content_items(org_id,archived_at,updated_at DESC,id);
CREATE INDEX content_items_asset ON public.content_items(asset_post_id,org_id);
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_items FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,org_id,title,caption,category,asset_post_id,image_path,archived_at,created_by,updated_by,created_at,updated_at) ON public.content_items TO authenticated;
GRANT ALL ON public.content_items TO service_role;
CREATE POLICY "publishers_read_content" ON public.content_items FOR SELECT TO authenticated
  USING(org_id IN(SELECT public.user_publishing_org_ids()));

CREATE TABLE public.schedule_batches (
  id UUID PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  content_id UUID NOT NULL,
  content_version TIMESTAMPTZ NOT NULL,
  sender_id UUID NOT NULL,
  request_hash TEXT NOT NULL,
  occurrence_count INTEGER NOT NULL,
  destination_count INTEGER NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(id,org_id),
  FOREIGN KEY(content_id,org_id) REFERENCES public.content_items(id,org_id),
  FOREIGN KEY(sender_id,org_id) REFERENCES public.whatsapp_senders(id,org_id)
);
CREATE INDEX schedule_batches_org_created ON public.schedule_batches(org_id,created_at DESC);
ALTER TABLE public.schedule_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schedule_batches FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,org_id,content_id,content_version,sender_id,occurrence_count,destination_count,created_by,created_at) ON public.schedule_batches TO authenticated;
GRANT ALL ON public.schedule_batches TO service_role;
CREATE POLICY "publishers_read_batches" ON public.schedule_batches FOR SELECT TO authenticated
  USING(org_id IN(SELECT public.user_publishing_org_ids()));

ALTER TABLE public.posts ADD COLUMN content_id UUID,ADD COLUMN schedule_batch_id UUID,
  ADD CONSTRAINT posts_content_org_fk FOREIGN KEY(content_id,org_id) REFERENCES public.content_items(id,org_id),
  ADD CONSTRAINT posts_batch_org_fk FOREIGN KEY(schedule_batch_id,org_id) REFERENCES public.schedule_batches(id,org_id);
CREATE INDEX posts_schedule_batch ON public.posts(schedule_batch_id,org_id);
ALTER TABLE public.post_channels ADD COLUMN content_id UUID,ADD COLUMN is_canceled BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT post_channels_content_org_fk FOREIGN KEY(content_id,org_id) REFERENCES public.content_items(id,org_id);
CREATE UNIQUE INDEX unique_reviewed_content_slot ON public.post_channels(org_id,content_id,channel_id,scheduled_at)
  WHERE content_id IS NOT NULL AND NOT is_canceled;

CREATE FUNCTION private.require_content_publisher(target_org UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN RAISE EXCEPTION 'publisher_required' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.memberships WHERE org_id=target_org AND user_id=auth.uid() AND role IN('owner','admin') FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'publisher_required' USING ERRCODE='42501'; END IF;
END; $$;
REVOKE ALL ON FUNCTION private.require_content_publisher(UUID) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.save_library_content(target_org UUID,target_id UUID,request_id UUID,expected_version TIMESTAMPTZ,
  content_title TEXT,content_caption TEXT,content_category TEXT,asset_id UUID,asset_path TEXT)
RETURNS TABLE(content_id UUID,content_updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE existing public.content_items%ROWTYPE; fingerprint TEXT; changed_at TIMESTAMPTZ;
BEGIN
  PERFORM private.require_content_publisher(target_org);
  IF target_id IS NULL OR request_id IS NULL OR nullif(trim(content_title),'') IS NULL OR char_length(trim(content_title))>120
    OR nullif(trim(content_caption),'') IS NULL OR char_length(trim(content_caption))>4096
    OR content_category IS NULL OR content_category NOT IN('program','event','announcement','other')
    OR (asset_id IS NULL) IS DISTINCT FROM (asset_path IS NULL) THEN RAISE EXCEPTION 'invalid_content' USING ERRCODE='22023'; END IF;
  -- Lock creates and edits, including retries whose response was lost.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_id::TEXT,1));
  SELECT * INTO existing FROM public.content_items WHERE id=target_id FOR UPDATE;
  IF FOUND AND existing.org_id<>target_org THEN RAISE EXCEPTION 'content_unavailable' USING ERRCODE='42501'; END IF;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(trim(content_title),trim(content_caption),content_category,asset_id,asset_path)::TEXT,'UTF8')),'hex');
  IF existing.last_save_key=request_id THEN
    IF existing.last_save_hash IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'content_request_changed' USING ERRCODE='22023'; END IF;
    RETURN QUERY SELECT existing.id,existing.updated_at; RETURN;
  END IF;
  IF (existing.id IS NULL AND expected_version IS NOT NULL) OR (existing.id IS NOT NULL AND existing.updated_at IS DISTINCT FROM expected_version) THEN
    RAISE EXCEPTION 'content_changed' USING ERRCODE='22023'; END IF;
  IF asset_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='post-media' AND o.name=asset_path)
    OR asset_path NOT LIKE target_org::TEXT||'/%' OR NOT coalesce((existing.asset_post_id=asset_id AND existing.image_path=asset_path) OR EXISTS(
      SELECT 1 FROM public.posts p WHERE p.id=asset_id AND p.org_id=target_org AND p.created_by=auth.uid() AND p.status='draft'
        AND p.image_path=asset_path AND p.image_path=target_org::TEXT||'/'||p.id::TEXT||'/image.jpg'),false)) THEN
    RAISE EXCEPTION 'content_image_unavailable' USING ERRCODE='22023'; END IF;
  changed_at:=clock_timestamp();
  INSERT INTO public.content_items(id,org_id,title,caption,category,asset_post_id,image_path,created_by,updated_by,updated_at,last_save_key,last_save_hash)
    VALUES(target_id,target_org,trim(content_title),trim(content_caption),content_category,asset_id,asset_path,auth.uid(),auth.uid(),changed_at,request_id,fingerprint)
    ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,caption=EXCLUDED.caption,category=EXCLUDED.category,
      asset_post_id=EXCLUDED.asset_post_id,image_path=EXCLUDED.image_path,updated_by=auth.uid(),updated_at=changed_at,last_save_key=request_id,last_save_hash=fingerprint;
  RETURN QUERY SELECT target_id,changed_at;
END; $$;

CREATE FUNCTION private.archive_library_content(target_org UUID,target_id UUID,expected_version TIMESTAMPTZ,archived BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item public.content_items%ROWTYPE;
BEGIN
  PERFORM private.require_content_publisher(target_org);
  SELECT * INTO item FROM public.content_items WHERE id=target_id AND org_id=target_org FOR UPDATE;
  IF NOT FOUND OR archived IS NULL THEN RAISE EXCEPTION 'content_unavailable' USING ERRCODE='22023'; END IF;
  IF (item.archived_at IS NOT NULL)=archived THEN RETURN; END IF;
  IF item.updated_at IS DISTINCT FROM expected_version THEN RAISE EXCEPTION 'content_changed' USING ERRCODE='22023'; END IF;
  UPDATE public.content_items SET archived_at=CASE WHEN archived THEN clock_timestamp() ELSE NULL END,updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=target_id;
END; $$;

CREATE FUNCTION private.create_content_schedule(target_org UUID,request_id UUID,target_content UUID,expected_version TIMESTAMPTZ,
  target_sender UUID,target_channels UUID[],target_times TIMESTAMPTZ[])
RETURNS TABLE(batch_id UUID,occurrence_count INTEGER,destination_count INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item public.content_items%ROWTYPE; prior public.schedule_batches%ROWTYPE; fingerprint TEXT; moment TIMESTAMPTZ; post_id UUID;
BEGIN
  PERFORM private.require_content_publisher(target_org);
  IF request_id IS NULL OR target_content IS NULL OR target_sender IS NULL OR expected_version IS NULL
    OR coalesce(cardinality(target_channels),0) NOT BETWEEN 1 AND 50 OR coalesce(cardinality(target_times),0) NOT BETWEEN 1 AND 93
    OR cardinality(target_channels)*cardinality(target_times)>1000
    OR (SELECT count(DISTINCT x) FROM unnest(target_channels) x)<>cardinality(target_channels)
    OR (SELECT count(DISTINCT x) FROM unnest(target_times) x)<>cardinality(target_times) THEN RAISE EXCEPTION 'invalid_schedule_batch' USING ERRCODE='22023'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_org::TEXT,2));
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(target_content,expected_version,target_sender,
    (SELECT jsonb_agg(x ORDER BY x) FROM unnest(target_channels) x),(SELECT jsonb_agg(x ORDER BY x) FROM unnest(target_times) x))::TEXT,'UTF8')),'hex');
  SELECT * INTO prior FROM public.schedule_batches WHERE id=request_id;
  IF FOUND THEN
    IF prior.org_id<>target_org OR prior.request_hash<>fingerprint THEN RAISE EXCEPTION 'schedule_request_changed' USING ERRCODE='22023'; END IF;
    RETURN QUERY SELECT prior.id,prior.occurrence_count,prior.destination_count; RETURN;
  END IF;
  IF EXISTS(SELECT 1 FROM unnest(target_times) x WHERE x<=clock_timestamp() OR x IS DISTINCT FROM date_trunc('minute',x)) THEN RAISE EXCEPTION 'schedule_must_be_future' USING ERRCODE='22023'; END IF;
  SELECT * INTO item FROM public.content_items WHERE id=target_content AND org_id=target_org AND archived_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'content_unavailable' USING ERRCODE='22023'; END IF;
  IF item.updated_at IS DISTINCT FROM expected_version THEN RAISE EXCEPTION 'content_changed' USING ERRCODE='22023'; END IF;
  IF item.image_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='post-media' AND name=item.image_path) THEN RAISE EXCEPTION 'content_image_unavailable' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.whatsapp_senders WHERE id=target_sender AND org_id=target_org AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'publishing_sender_unavailable' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.channels WHERE id=ANY(target_channels) AND org_id=target_org AND sender_id=target_sender AND platform='whatsapp' AND is_selected AND is_active FOR SHARE;
  IF (SELECT count(*) FROM public.channels WHERE id=ANY(target_channels) AND org_id=target_org AND sender_id=target_sender AND platform='whatsapp' AND is_selected AND is_active)<>cardinality(target_channels) THEN
    RAISE EXCEPTION 'publishing_groups_unavailable' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.post_channels pc WHERE pc.org_id=target_org AND pc.content_id=target_content
    AND pc.channel_id=ANY(target_channels) AND pc.scheduled_at=ANY(target_times) AND NOT pc.is_canceled) THEN
    RAISE EXCEPTION 'content_already_scheduled' USING ERRCODE='22023'; END IF;
  INSERT INTO public.schedule_batches(id,org_id,content_id,content_version,sender_id,request_hash,occurrence_count,destination_count,created_by)
    VALUES(request_id,target_org,target_content,expected_version,target_sender,fingerprint,cardinality(target_times),cardinality(target_channels)*cardinality(target_times),auth.uid());
  FOREACH moment IN ARRAY target_times LOOP
    INSERT INTO public.posts(org_id,title,caption,image_path,created_by,status,content_id,schedule_batch_id)
      VALUES(target_org,item.title,item.caption,item.image_path,auth.uid(),'scheduled',target_content,request_id) RETURNING id INTO post_id;
    INSERT INTO public.post_channels(post_id,org_id,channel_id,scheduled_at,content_id)
      SELECT post_id,target_org,x,moment,target_content FROM unnest(target_channels) x;
  END LOOP;
  RETURN QUERY SELECT request_id,cardinality(target_times),cardinality(target_channels)*cardinality(target_times);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'content_already_scheduled' USING ERRCODE='22023';
END; $$;

CREATE FUNCTION private.cancel_content_batch(target_org UUID,target_batch UUID)
RETURNS TABLE(canceled_count INTEGER,retained_count INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item public.posts%ROWTYPE; canceled INTEGER:=0; retained INTEGER:=0;
BEGIN
  PERFORM private.require_content_publisher(target_org);
  PERFORM 1 FROM public.schedule_batches WHERE id=target_batch AND org_id=target_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'batch_unavailable' USING ERRCODE='22023'; END IF;
  FOR item IN SELECT * FROM public.posts WHERE org_id=target_org AND schedule_batch_id=target_batch ORDER BY id FOR UPDATE LOOP
    IF item.status='scheduled' AND NOT EXISTS(SELECT 1 FROM public.deliveries d JOIN public.post_channels pc ON pc.id=d.post_channel_id AND pc.org_id=d.org_id WHERE pc.post_id=item.id) THEN
      UPDATE public.posts SET status='canceled',updated_at=clock_timestamp() WHERE id=item.id; canceled:=canceled+1;
    ELSIF item.status<>'canceled' THEN retained:=retained+1; END IF;
  END LOOP;
  RETURN QUERY SELECT canceled,retained;
END; $$;

-- Safe RPC wrappers: elevated implementations live outside exposed schemas.
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON FUNCTION private.save_library_content(UUID,UUID,UUID,TIMESTAMPTZ,TEXT,TEXT,TEXT,UUID,TEXT),private.archive_library_content(UUID,UUID,TIMESTAMPTZ,BOOLEAN),
  private.create_content_schedule(UUID,UUID,UUID,TIMESTAMPTZ,UUID,UUID[],TIMESTAMPTZ[]),private.cancel_content_batch(UUID,UUID) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.save_library_content(UUID,UUID,UUID,TIMESTAMPTZ,TEXT,TEXT,TEXT,UUID,TEXT),private.archive_library_content(UUID,UUID,TIMESTAMPTZ,BOOLEAN),
  private.create_content_schedule(UUID,UUID,UUID,TIMESTAMPTZ,UUID,UUID[],TIMESTAMPTZ[]),private.cancel_content_batch(UUID,UUID) TO authenticated;
CREATE FUNCTION public.save_library_content(target_org UUID,target_id UUID,request_id UUID,expected_version TIMESTAMPTZ,content_title TEXT,content_caption TEXT,content_category TEXT,asset_id UUID,asset_path TEXT)
RETURNS TABLE(content_id UUID,content_updated_at TIMESTAMPTZ) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM private.save_library_content(target_org,target_id,request_id,expected_version,content_title,content_caption,content_category,asset_id,asset_path); $$;
CREATE FUNCTION public.archive_library_content(target_org UUID,target_id UUID,expected_version TIMESTAMPTZ,archived BOOLEAN)
RETURNS VOID LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.archive_library_content(target_org,target_id,expected_version,archived); $$;
CREATE FUNCTION public.create_content_schedule(target_org UUID,request_id UUID,target_content UUID,expected_version TIMESTAMPTZ,target_sender UUID,target_channels UUID[],target_times TIMESTAMPTZ[])
RETURNS TABLE(batch_id UUID,occurrence_count INTEGER,destination_count INTEGER) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM private.create_content_schedule(target_org,request_id,target_content,expected_version,target_sender,target_channels,target_times); $$;
CREATE FUNCTION public.cancel_content_batch(target_org UUID,target_batch UUID)
RETURNS TABLE(canceled_count INTEGER,retained_count INTEGER) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM private.cancel_content_batch(target_org,target_batch); $$;
REVOKE ALL ON FUNCTION public.save_library_content(UUID,UUID,UUID,TIMESTAMPTZ,TEXT,TEXT,TEXT,UUID,TEXT),public.archive_library_content(UUID,UUID,TIMESTAMPTZ,BOOLEAN),
  public.create_content_schedule(UUID,UUID,UUID,TIMESTAMPTZ,UUID,UUID[],TIMESTAMPTZ[]),public.cancel_content_batch(UUID,UUID) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_library_content(UUID,UUID,UUID,TIMESTAMPTZ,TEXT,TEXT,TEXT,UUID,TEXT),public.archive_library_content(UUID,UUID,TIMESTAMPTZ,BOOLEAN),
  public.create_content_schedule(UUID,UUID,UUID,TIMESTAMPTZ,UUID,UUID[],TIMESTAMPTZ[]),public.cancel_content_batch(UUID,UUID) TO authenticated;

CREATE OR REPLACE FUNCTION private.bind_post_sender()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_sender UUID; parent public.posts%ROWTYPE;
BEGIN
  SELECT * INTO parent FROM public.posts WHERE id=NEW.post_id AND org_id=NEW.org_id FOR UPDATE;
  NEW.content_id:=parent.content_id; NEW.is_canceled:=parent.status='canceled';
  SELECT sender_id INTO target_sender FROM public.channels WHERE id=NEW.channel_id AND org_id=NEW.org_id AND is_active AND is_selected;
  IF target_sender IS NULL OR NOT EXISTS(SELECT 1 FROM public.whatsapp_senders WHERE id=target_sender AND org_id=NEW.org_id AND enabled) THEN RAISE EXCEPTION 'publishing_sender_unavailable' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.post_channels WHERE post_id=parent.id AND org_id=parent.org_id AND id<>NEW.id) AND parent.sender_id IS DISTINCT FROM target_sender THEN RAISE EXCEPTION 'mixed_post_senders' USING ERRCODE='22023'; END IF;
  IF parent.sender_id IS DISTINCT FROM target_sender THEN
    IF EXISTS(SELECT 1 FROM public.delivery_payloads WHERE post_id=parent.id AND org_id=parent.org_id) THEN RAISE EXCEPTION 'immutable_delivery_sender' USING ERRCODE='22023'; END IF;
    UPDATE public.posts SET sender_id=target_sender WHERE id=parent.id;
  END IF;
  RETURN NEW;
END; $$;
CREATE FUNCTION private.reflect_post_cancellation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN UPDATE public.post_channels SET is_canceled=NEW.status='canceled' WHERE post_id=NEW.id AND org_id=NEW.org_id; END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.reflect_post_cancellation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER reflect_post_cancellation AFTER UPDATE OF status ON public.posts FOR EACH ROW EXECUTE FUNCTION private.reflect_post_cancellation();

-- An occurrence image may be shared by the library and other occurrences.
CREATE POLICY "preserve_referenced_content_media" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING(
  bucket_id<>'post-media' OR (NOT EXISTS(SELECT 1 FROM public.content_items c WHERE c.org_id::TEXT=(storage.foldername(name))[1] AND c.image_path=name)
    AND NOT EXISTS(SELECT 1 FROM public.posts p WHERE p.org_id::TEXT=(storage.foldername(name))[1] AND p.image_path=name AND p.status<>'draft'))
);

-- Bring the existing authored content into the library without changing sends.
INSERT INTO public.content_items(id,org_id,title,caption,category,asset_post_id,image_path,created_by,updated_by,created_at,updated_at)
SELECT gen_random_uuid(),p.org_id,left(coalesce(nullif(trim(p.title),''),trim(p.caption)),120),trim(p.caption),'announcement',p.id,p.image_path,p.created_by,p.created_by,p.created_at,p.updated_at
FROM public.posts p WHERE p.status<>'draft' AND char_length(trim(p.caption)) BETWEEN 1 AND 4096 AND p.image_path IS NOT NULL
  AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='post-media' AND o.name=p.image_path);
-- CLI migrations use a temporary login role, not an end-user identity. Hold
-- the DDL lock and suspend only publisher guards for this metadata backfill;
-- all ordinary application writes remain blocked until they are restored.
ALTER TABLE public.posts DISABLE TRIGGER posts_require_publisher;
ALTER TABLE public.post_channels DISABLE TRIGGER post_channels_require_publisher;
UPDATE public.posts p SET content_id=c.id FROM public.content_items c WHERE c.asset_post_id=p.id AND p.content_id IS NULL;
UPDATE public.post_channels pc SET content_id=p.content_id,is_canceled=p.status='canceled' FROM public.posts p WHERE pc.post_id=p.id AND pc.org_id=p.org_id;

ALTER TABLE public.post_channels ENABLE TRIGGER post_channels_require_publisher;
ALTER TABLE public.posts ENABLE TRIGGER posts_require_publisher;
