"use server";

import { acceptTeamInvitation, resolveTeamInvitation } from "@/lib/team/server";

export async function reviewInvitation(token: string) { return resolveTeamInvitation(token); }
export async function joinTeam(token: string) { return acceptTeamInvitation(token); }
