import { createClient } from "@/lib/supabase/server";
import type { CurrentPostContext } from "./types";

export async function getCurrentPostContext(): Promise<
  | { success: true; context: CurrentPostContext; supabase: Awaited<ReturnType<typeof createClient>> }
  | { success: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Your session expired. Sign in and try again." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("org_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership) {
    return { success: false, error: "Your organization could not be resolved." };
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("timezone")
    .eq("id", membership.org_id)
    .single();

  if (organizationError || !organization) {
    return { success: false, error: "Your organization timezone could not be resolved." };
  }

  return {
    success: true,
    context: {
      userId: user.id,
      orgId: membership.org_id,
      timezone: organization.timezone,
      role: membership.role,
    },
    supabase,
  };
}