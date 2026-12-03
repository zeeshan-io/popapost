ALTER TABLE public.posts DROP CONSTRAINT scheduled_posts_are_complete,
  ADD CONSTRAINT scheduled_posts_are_complete CHECK(status<>'scheduled' OR (
    nullif(trim(caption),'') IS NOT NULL AND (
      nullif(trim(image_path),'') IS NOT NULL OR
      (image_path IS NULL AND content_id IS NOT NULL AND schedule_batch_id IS NOT NULL)
    )
  ));
