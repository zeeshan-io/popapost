import { isUuid, organizationCapabilities, validatePublication } from "@popapost/core";
import { getCurrentPostContext } from "./context";
import type {
  PostEditFormInput,
  PreparePostEditMediaResult,
} from "./types";
import { verifyPublishingChannels } from "./verify-channels";

export async function preparePostEditMedia(
  postId: string,
  mediaKey: string,
  input: PostEditFormInput
): Promise<PreparePostEditMediaResult> {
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

  if (!isUuid(postId) || !isUuid(mediaKey) || !isUuid(input.editKey)) {
    return { success: false, error: "The post edit request is invalid." };
  }

  if (!(await verifyPublishingChannels(supabase, context.orgId, validation.value.channelIds, input.senderId))) {
    return {
      success: false,
      error: "One or more publishing groups are no longer available.",
      fieldErrors: { channels: "Refresh the page and choose active publishing groups." },
    };
  }

  const { data: post, error: postError } = await supabase
    .from("posts")
    .select("id, created_by, status, updated_at")
    .eq("id", postId)
    .eq("org_id", context.orgId)
    .maybeSingle();
  const canEdit = organizationCapabilities(context.role).canPublish;

  if (
    postError ||
    !post ||
    !canEdit ||
    post.status !== "scheduled" ||
    post.updated_at !== input.expectedUpdatedAt
  ) {
    return {
      success: false,
      error: "This post changed or is no longer available. Reload the editor and try again.",
    };
  }

  const { data: destinations, error: destinationError } = await supabase
    .from("post_channels")
    .select("id")
    .eq("post_id", postId)
    .eq("org_id", context.orgId);

  if (destinationError || !destinations?.length) {
    return { success: false, error: "The post destinations could not be checked." };
  }

  const { data: deliveries, error: deliveryError } = await supabase
    .from("deliveries")
    .select("id")
    .eq("org_id", context.orgId)
    .in("post_channel_id", destinations.map((destination) => destination.id))
    .limit(1);

  if (deliveryError || (deliveries ?? []).length > 0) {
    return {
      success: false,
      error: deliveryError
        ? "The post edit state could not be checked."
        : "Delivery processing has started, so this post can no longer be edited.",
    };
  }

  const filename = `edit-${mediaKey}.jpg`;
  const folder = `${context.orgId}/${postId}`;
  const imagePath = `${folder}/${filename}`;
  const { data: existingObjects, error: listError } = await supabase.storage
    .from("post-media")
    .list(folder, { search: filename, limit: 1 });

  if (listError) {
    console.error("Post edit media lookup failed", { name: listError.name });
    return { success: false, error: "The private image location could not be checked." };
  }

  if (existingObjects?.some((object) => object.name === filename)) {
    return { success: true, imagePath, uploadRequired: false };
  }

  const { data: signedUpload, error: signedUploadError } = await supabase.storage
    .from("post-media")
    .createSignedUploadUrl(imagePath, { upsert: false });

  if (signedUploadError || !signedUpload) {
    console.error("Signed post edit upload creation failed", {
      name: signedUploadError?.name,
    });
    return { success: false, error: "A private replacement upload could not be prepared." };
  }

  return {
    success: true,
    imagePath,
    uploadRequired: true,
    uploadToken: signedUpload.token,
  };
}
