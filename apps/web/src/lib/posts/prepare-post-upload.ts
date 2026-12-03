import { validatePublication } from "@popapost/core";
import { getCurrentPostContext } from "./context";
import type { PostFormInput, PreparePostResult } from "./types";
import { verifyPublishingChannels } from "./verify-channels";

interface PreparedDraftRow {
  post_id: string;
  image_path: string;
}

export async function preparePostUpload(
  input: PostFormInput
): Promise<PreparePostResult> {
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

  const { data, error } = await supabase.rpc("prepare_post_draft", {
    target_org_id: context.orgId,
    target_submission_key: input.submissionKey,
  });
  const draft = (data?.[0] ?? null) as PreparedDraftRow | null;

  if (error || !draft) {
    console.error("Post draft preparation failed", { code: error?.code });
    return { success: false, error: "The post draft could not be prepared." };
  }

  const folder = `${context.orgId}/${draft.post_id}`;
  const { data: existingObjects, error: listError } = await supabase.storage
    .from("post-media")
    .list(folder, { search: "image.jpg", limit: 1 });

  if (listError) {
    console.error("Post media lookup failed", { name: listError.name });
    return { success: false, error: "The private image location could not be checked." };
  }

  if (existingObjects?.some((object) => object.name === "image.jpg")) {
    return {
      success: true,
      postId: draft.post_id,
      imagePath: draft.image_path,
      uploadRequired: false,
    };
  }

  const { data: signedUpload, error: signedUploadError } = await supabase.storage
    .from("post-media")
    .createSignedUploadUrl(draft.image_path, { upsert: false });

  if (signedUploadError || !signedUpload) {
    console.error("Signed post upload creation failed", { name: signedUploadError?.name });
    return { success: false, error: "A private image upload could not be prepared." };
  }

  return {
    success: true,
    postId: draft.post_id,
    imagePath: draft.image_path,
    uploadRequired: true,
    uploadToken: signedUpload.token,
  };
}
