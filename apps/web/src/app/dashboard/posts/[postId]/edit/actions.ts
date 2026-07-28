"use server";

import { revalidatePath } from "next/cache";
import { preparePostEditMedia } from "@/lib/posts/prepare-post-edit-media";
import type { PostEditFormInput } from "@/lib/posts/types";
import { updateScheduledPost } from "@/lib/posts/update-scheduled-post";

export async function preparePostEditMediaAction(
  postId: string,
  mediaKey: string,
  input: PostEditFormInput
) {
  return preparePostEditMedia(postId, mediaKey, input);
}

export async function updateScheduledPostAction(
  postId: string,
  input: PostEditFormInput,
  replacementImagePath: string | null
) {
  const result = await updateScheduledPost(postId, input, replacementImagePath);
  if (result.success) {
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/schedule");
  }
  return result;
}
