import {
  POST_IMAGE_MAX_BYTES,
  hasJpegSignature,
  validatePublication,
} from "@popapost/core";
import { getCurrentPostContext } from "./context";
import type { FinalizePostResult, PostFormInput } from "./types";
import { verifyPublishingChannels } from "./verify-channels";

interface DraftRow {
  id: string;
  org_id: string;
  created_by: string;
  image_path: string | null;
  status: string;
}

export async function finalizePost(
  postId: string,
  input: PostFormInput
): Promise<FinalizePostResult> {
  const current = await getCurrentPostContext({ requirePublishing: true });
  if (!current.success) return current;

  const { context, supabase } = current;
  const validation = validatePublication({ ...input, timezone: context.timezone });
  if (!validation.success) {
    return {
      success: false,
      error: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  if (!(await verifyPublishingChannels(supabase, context.orgId, validation.value.channelIds, input.senderId))) {
    return {
      success: false,
      error: "One or more publishing groups are no longer available.",
      fieldErrors: { channels: "Refresh the page and choose active publishing groups." },
    };
  }

  const { data: draftData, error: draftError } = await supabase
    .from("posts")
    .select("id, org_id, created_by, image_path, status")
    .eq("id", postId)
    .eq("org_id", context.orgId)
    .eq("created_by", context.userId)
    .single();
  const draft = draftData as DraftRow | null;

  if (draftError || !draft?.image_path) {
    return { success: false, error: "The post draft is unavailable." };
  }

  if (draft.status !== "scheduled") {
    const { data: image, error: imageError } = await supabase.storage
      .from("post-media")
      .download(draft.image_path);

    if (imageError || !image) {
      return {
        success: false,
        error: "The JPEG upload was not found. Choose the image again.",
        fieldErrors: { image: "The private JPEG upload is missing." },
      };
    }

    const bytes = new Uint8Array(await image.arrayBuffer());
    if (bytes.length > POST_IMAGE_MAX_BYTES || !hasJpegSignature(bytes)) {
      await supabase.storage.from("post-media").remove([draft.image_path]);
      return {
        success: false,
        error: "The uploaded file is not a valid JPEG.",
        fieldErrors: { image: "Choose a valid JPEG image that is 6 MB or smaller." },
      };
    }
  }

  const { data: finalizedPostId, error } = await supabase.rpc("finalize_post", {
    target_post_id: postId,
    post_title: validation.value.title,
    post_caption: validation.value.caption,
    target_channel_ids: validation.value.channelIds,
    target_scheduled_at: validation.value.scheduledAt,
  });

  if (error || typeof finalizedPostId !== "string") {
    console.error("Post finalization failed", { code: error?.code });
    return { success: false, error: "The post could not be scheduled." };
  }

  return { success: true, postId: finalizedPostId };
}
