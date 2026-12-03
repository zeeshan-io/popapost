import { Alert } from "@popapost/ui";
import { organizationCapabilities } from "@popapost/core";
import { getCurrentPostContext } from "@/lib/posts/context";
import { loadTeam } from "@/lib/team/server";
import { TeamManager } from "./team-manager";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const current = await getCurrentPostContext();
  if (!current.success) return <Alert tone="error">{current.error}</Alert>;
  const canManage = organizationCapabilities(current.context.role).canManageTeam;
  const team = canManage ? await loadTeam() : null;
  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <header className="space-y-2 border-b pb-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">Organization</p>
      <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
      <p className="max-w-xl text-sm text-muted-foreground">Give each administrator their own sign-in to prepare and schedule posts.</p>
    </header>
    {!canManage ? <section className="rounded-md border bg-card p-6">
      <h2 className="text-base font-semibold">Your access: {current.context.role === "admin" ? "Administrator" : "Member"}</h2>
      <p className="mt-2 text-sm text-muted-foreground">The organization owner manages invitations, team access, and WhatsApp connections.</p>
    </section> : team?.success ? <TeamManager members={team.members} invitations={team.invitations}
      timezone={current.context.timezone} now={Date.now()} canRemove={organizationCapabilities(current.context.role).canManageConnections} />
      : <Alert tone="error">{team && !team.success ? team.error : "The team could not be loaded."}</Alert>}
  </div>;
}
