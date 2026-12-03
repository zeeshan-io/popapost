ALTER TABLE public.organizations ADD COLUMN branding JSONB NOT NULL DEFAULT '{}'::JSONB CHECK(jsonb_typeof(branding)='object');
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('organization-logos','organization-logos',true,512000,ARRAY['image/png','image/jpeg'])
ON CONFLICT(id) DO UPDATE SET public=true,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types;
CREATE POLICY "owners_upload_organization_logos" ON storage.objects FOR INSERT TO authenticated WITH CHECK(
  bucket_id='organization-logos' AND array_length(storage.foldername(name),1)=1
  AND (storage.foldername(name))[1] IN(SELECT org_id::TEXT FROM public.user_owner_org_ids() org_id)
  AND storage.filename(name) ~* '^[0-9a-f-]{36}[.](png|jpg)$'
);
CREATE POLICY "owners_read_organization_logos" ON storage.objects FOR SELECT TO authenticated USING(
  bucket_id='organization-logos' AND (storage.foldername(name))[1] IN(SELECT org_id::TEXT FROM public.user_owner_org_ids() org_id)
);
CREATE POLICY "owners_delete_organization_logos" ON storage.objects FOR DELETE TO authenticated USING(
  bucket_id='organization-logos' AND (storage.foldername(name))[1] IN(SELECT org_id::TEXT FROM public.user_owner_org_ids() org_id)
);
