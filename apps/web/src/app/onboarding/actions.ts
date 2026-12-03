"use server";

import {currentTenant} from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";

export async function createOrganization(
  _prevState: { error?: string; success?: boolean } | null,
  formData: FormData
): Promise<{ error?: string; success?: boolean }> {
  if((await currentTenant()).kind!=="unbound")return {error:"This workspace is invitation-only. Ask its owner for an invitation."};
  const name = formData.get("name") as string;

  if (!name || name.trim().length < 2) {
    return { error: "Organization name must be at least 2 characters." };
  }

  // Generate slug from name
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  if (slug.length < 2) {
    return { error: "Organization name must contain at least 2 alphanumeric characters." };
  }

  const supabase = await createClient();

  const { error } = await supabase.rpc("create_organization", {
    org_name: name.trim(),
    org_slug: slug,
  });

  if (error) {
    if (error.message.includes("slug already taken")) {
      return { error: "That organization name is already taken. Try a different one." };
    }
    if (error.message.includes("already belongs")) {
      return { error: "You already belong to an organization." };
    }
    return { error: "Failed to create organization. Please try again." };
  }

  return { success: true };
}
