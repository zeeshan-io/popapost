"use server";

import { revalidatePath } from "next/cache";
import { regenerateTeamInvitation, createTeamInvitation, removeTeamAdministrator, revokeTeamInvitation } from "@/lib/team/server";

export async function createInvitation(input: { id: string; email: string; tokenHash: string }) {
  const result = await createTeamInvitation(input);
  if (result.success) revalidatePath("/dashboard/team");
  return result;
}
export async function revokeInvitation(id: string) {
  const result = await revokeTeamInvitation(id);
  if (result.success) revalidatePath("/dashboard/team");
  return result;
}
export async function removeAdministrator(id: string) {
  const result = await removeTeamAdministrator(id);
  if (result.success) revalidatePath("/dashboard/team");
  return result;
}

export async function replaceInvitation(id:string,tokenHash:string){return regenerateTeamInvitation(id,tokenHash);}
