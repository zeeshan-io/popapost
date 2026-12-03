-- Native PNG content posters, retaining immutable JPEG paths and sender fences.
UPDATE storage.buckets SET allowed_mime_types=ARRAY['image/jpeg','image/png']::TEXT[] WHERE id='post-media';
DROP POLICY "members_can_upload_own_post_media" ON storage.objects;
CREATE POLICY "members_can_upload_own_post_media" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id='post-media' AND array_length(storage.foldername(name),1)=2
  AND storage.filename(name) IN('image.jpg','image.png')
  AND EXISTS(SELECT 1 FROM public.posts p WHERE p.org_id::TEXT=(storage.foldername(name))[1]
    AND p.id::TEXT=(storage.foldername(name))[2] AND p.created_by=auth.uid() AND p.status='draft' AND p.image_path=name)
);
CREATE FUNCTION private.prepare_content_asset(target_org UUID,request_id UUID,image_mime_type TEXT)
RETURNS TABLE(post_id UUID,image_path TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE draft public.posts%ROWTYPE; target_path TEXT;
BEGIN
  PERFORM private.require_content_publisher(target_org);
  IF request_id IS NULL OR image_mime_type IS NULL OR image_mime_type NOT IN('image/jpeg','image/png') THEN RAISE EXCEPTION 'invalid_content_asset' USING ERRCODE='22023'; END IF;
  INSERT INTO public.posts(org_id,status,created_by,submission_key) VALUES(target_org,'draft',auth.uid(),request_id)
    ON CONFLICT(org_id,submission_key) DO NOTHING;
  SELECT * INTO draft FROM public.posts p WHERE p.org_id=target_org AND p.submission_key=request_id AND p.created_by=auth.uid() AND p.status='draft' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'content_asset_unavailable' USING ERRCODE='42501'; END IF;
  target_path:=target_org::TEXT||'/'||draft.id::TEXT||CASE WHEN image_mime_type='image/png' THEN '/image.png' ELSE '/image.jpg' END;
  IF draft.image_path IS NOT NULL AND draft.image_path<>target_path THEN RAISE EXCEPTION 'content_asset_format_changed' USING ERRCODE='22023'; END IF;
  UPDATE public.posts p SET image_path=target_path,updated_at=clock_timestamp() WHERE p.id=draft.id AND p.image_path IS NULL;
  RETURN QUERY SELECT draft.id,target_path;
END; $$;
REVOKE ALL ON FUNCTION private.prepare_content_asset(UUID,UUID,TEXT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.prepare_content_asset(UUID,UUID,TEXT) TO authenticated;
CREATE FUNCTION public.prepare_content_asset(target_org UUID,request_id UUID,image_mime_type TEXT)
RETURNS TABLE(post_id UUID,image_path TEXT) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT * FROM private.prepare_content_asset(target_org,request_id,image_mime_type);
$$;
REVOKE ALL ON FUNCTION public.prepare_content_asset(UUID,UUID,TEXT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_content_asset(UUID,UUID,TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION private.save_library_content(target_org UUID,target_id UUID,request_id UUID,expected_version TIMESTAMPTZ,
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
        AND p.image_path=asset_path AND p.image_path IN(target_org::TEXT||'/'||p.id::TEXT||'/image.jpg',target_org::TEXT||'/'||p.id::TEXT||'/image.png')),false)) THEN
    RAISE EXCEPTION 'content_image_unavailable' USING ERRCODE='22023'; END IF;
  changed_at:=clock_timestamp();
  INSERT INTO public.content_items(id,org_id,title,caption,category,asset_post_id,image_path,created_by,updated_by,updated_at,last_save_key,last_save_hash)
    VALUES(target_id,target_org,trim(content_title),trim(content_caption),content_category,asset_id,asset_path,auth.uid(),auth.uid(),changed_at,request_id,fingerprint)
    ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,caption=EXCLUDED.caption,category=EXCLUDED.category,
      asset_post_id=EXCLUDED.asset_post_id,image_path=EXCLUDED.image_path,updated_by=auth.uid(),updated_at=changed_at,last_save_key=request_id,last_save_hash=fingerprint;
  RETURN QUERY SELECT target_id,changed_at;
END; $$;
