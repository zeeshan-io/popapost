import { Alert } from "@popapost/ui";
import { loadConnections } from "@/lib/connections/data";
import { ConnectionsManager } from "./connections-manager";
export const dynamic="force-dynamic";
export default async function ConnectionsPage() {
  const data=await loadConnections();
  return <div className="mx-auto w-full max-w-5xl space-y-6">
    <header className="space-y-2 border-b pb-6"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Publishing accounts</p>
      <h1 className="text-2xl font-semibold tracking-tight">WhatsApp numbers</h1>
      <p className="max-w-2xl text-sm text-muted-foreground">Connect your organization’s numbers, approve their groups, and choose a sender for each post.</p></header>
    {data.success?<ConnectionsManager connections={data.connections} groups={data.groups} held={data.held} timezone={data.timezone} canManage={data.canManage}/>:<Alert tone="error">{data.error}</Alert>}
  </div>;
}
