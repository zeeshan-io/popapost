import {
  POST_IMAGE_MAX_BYTES,
  hasJpegSignature,
  isUuid,
  validatePublication,
} from "@popapost/core";
import { getCurrentPostContext } from "./context";
import type { PostEditFormInput, UpdateScheduledPostResult } from "./types";
import { verifyPublishingChannels } from "./verify-channels";

interface UpdatedPostRow {
  updated_post_id: string;
  replaced_image_path: string | null;
  post_updated_at: string;
}

function isReplacementPath(
  value: string,
  orgId: string,
  postId: string
): boolean {
  const parts = value.split("/");
  if (parts.length !== 3 || parts[0] !== orgId || parts[1] !== postId) {
    return false;
  }

  const filename = parts[2] ?? "";
  return (
    filename.startsWith("edit-") &&
    filename.endsWith(".jpg") &&
    isUuid(filename.slice(5, -4))
  );
}

function editFailure(message: string): UpdateScheduledPostResult {
  if (message.includes("changed after the editor")) {
    return {
      success: false,
      error: "This post was updated elsewhere. Reload the editor before saving again.",
    };
  }
  if (message.includes("delivery processing") || message.includes("Only scheduled")) {
    return {
      success: false,
      error: "This post can no longer be edited because delivery processing has started or its status changed.",
    };
  }
  if (message.includes("scheduled time")) {
    return {
      success: false,
      error: "Review the highlighted fields and try again.",
      fieldErrors: { schedule: "Choose a future date and time." },
    };
  }
  if (message.includes("publishing channel")) {
    return {
      success: false,
      error: "One or more publishing groups are no longer available.",
      fieldErrors: { channels: "Refresh the page and choose active publishing groups." },
    };
  }
  return { success: false, error: "The scheduled post could not be updated." };
}

export async function updateScheduledPost(
  postId: string,
  input: PostEditFormInput,
  replacementImagePath: string | null
): Promise<UpdateScheduledPostResult> {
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

  if (!isUuid(postId) || !isUuid(input.editKey)) {
    return { success: false, error: "The post edit request is invalid." };
  }

  if (!(await verifyPublishingChannels(supabase, context.orgId, validation.value.channelIds, input.senderId))) {
    return {
      success: false,
      error: "One or more publishing groups are no longer available.",
      fieldErrors: { channels: "Refresh the page and choose active publishing groups." },
    };
  }

  if (
    replacementImagePath &&
    !isReplacementPath(replacementImagePath, context.orgId, postId)
  ) {
    return { success: false, error: "The replacement image location is invalid." };
  }

  if (replacementImagePath) {
    const { data: image, error: imageError } = await supabase.storage
      .from("post-media")
      .download(replacementImagePath);

    if (imageError || !image) {
      return {
        success: false,
        error: "The replacement JPEG upload was not found.",
        fieldErrors: { image: "Choose the replacement JPEG again." },
      };
    }

    const bytes = new Uint8Array(await image.arrayBuffer());
    if (bytes.length > POST_IMAGE_MAX_BYTES || !hasJpegSignature(bytes)) {
      await supabase.storage.from("post-media").remove([replacementImagePath]);
      return {
        success: false,
        error: "The uploaded replacement is not a valid JPEG.",
        fieldErrors: { image: "Choose a valid JPEG image that is 6 MB or smaller." },
      };
    }
  }

  const { data, error } = await supabase.rpc("update_scheduled_post", {
    target_post_id: postId,
    target_edit_key: input.editKey,
    target_expected_updated_at: input.expectedUpdatedAt,
    post_title: validation.value.title,
    post_caption: validation.value.caption,
    target_channel_ids: validation.value.channelIds,
    target_scheduled_at: validation.value.scheduledAt,
    target_replacement_image_path: replacementImagePath,
  });
  const updated = (data?.[0] ?? null) as UpdatedPostRow | null;

  if (error || !updated) {
    console.error("Scheduled post update failed", { code: error?.code });
    return editFailure(error?.message ?? "");
  }

  if (
    updated.replaced_image_path &&
    updated.replaced_image_path !== replacementImagePath &&
    updated.replaced_image_path.startsWith(`${context.orgId}/${postId}/`)
  ) {
    const { error: cleanupError } = await supabase.storage
      .from("post-media")
      .remove([updated.replaced_image_path]);
    if (cleanupError) {
      console.error("Replaced post media cleanup failed", { name: cleanupError.name });
    }
  }

  return {
    success: true,
    postId: updated.updated_post_id,
    updatedAt: updated.post_updated_at,
  };
}
