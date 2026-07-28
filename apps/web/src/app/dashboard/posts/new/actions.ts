"use server";

import { revalidatePath } from "next/cache";
import { finalizePost } from "@/lib/posts/finalize-post";
import { preparePostUpload } from "@/lib/posts/prepare-post-upload";
import type { PostFormInput } from "@/lib/posts/types";

export async function preparePostUploadAction(input: PostFormInput) {
  return preparePostUpload(input);
}

export async function finalizePostAction(postId: string, input: PostFormInput) {
  const result = await finalizePost(postId, input);
  if (result.success) {
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/posts/new");
    revalidatePath("/dashboard/schedule");
  }
  return result;
}