"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {buildActivationLink} from "@/lib/access/invitation-link.mjs";
import { Alert, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label } from "@popapost/ui";
import type { TeamInvitation, TeamMember } from "@/lib/team/server";
import { createInvitation, removeAdministrator, revokeInvitation, replaceInvitation } from "./actions";

function hex(bytes: Uint8Array) { return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join(""); }

export function TeamManager({ members, invitations, timezone, now, canRemove=true }: {
  members: TeamMember[]; invitations: TeamInvitation[]; timezone: string; now: number; canRemove?:boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [link, setLink] = useState("");
  const [remove, setRemove] = useState<TeamMember | null>(null);
  const draft = useRef<{ id: string; email: string; token: string; tokenHash: string } | null>(null);
  const date = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!draft.current || draft.current.email !== normalizedEmail) {
        const token = hex(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
        draft.current = { id: crypto.randomUUID(), email: normalizedEmail, token, tokenHash };
      }
      const request = draft.current;
      const result = await createInvitation({ id: request.id, email: request.email, tokenHash: request.tokenHash });
      if (!result.success) { setMessage({ error: true, text: result.error }); return; }
      setLink(buildActivationLink(window.location.origin,request.token));
      setMessage({ error: false, text: `Invitation created for ${request.email}. It expires ${date(result.expiresAt)} (${timezone}). Copy the link and share it with that person.` });
      draft.current = null; setEmail(""); router.refresh();
    } catch { setMessage({ error: true, text: "The invitation could not be created. Try again; retries reuse the same request." }); }
    finally { setBusy(false); }
  }

  async function change(kind: "revoke" | "remove", id: string) {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const result = kind === "revoke" ? await revokeInvitation(id) : await removeAdministrator(id);
      if (!result.success) { setMessage({ error: true, text: result.error }); return; }
      setLink(""); setRemove(null);
      setMessage({ error: false, text: kind === "revoke" ? "Invitation revoked." : "Administrator access removed. Existing organization schedules are preserved." });
      router.refresh();
    } catch { setMessage({ error: true, text: "The team could not be updated. Refresh and try again." }); }
    finally { setBusy(false); }
  }

  async function replace(id:string){
    if(busy)return;setBusy(true);setMessage(null);
    try{const token=hex(crypto.getRandomValues(new Uint8Array(32)));const tokenHash=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))));
      const result=await replaceInvitation(id,tokenHash);
      if(result.success){setLink(buildActivationLink(window.location.origin,token));setMessage({error:false,text:"Replacement link ready. The previous link no longer works."});router.refresh();}
      else setMessage({error:true,text:result.error});
    }catch{setMessage({error:true,text:"The replacement could not be confirmed. Try again."});}finally{setBusy(false);}
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setMessage({ error: false, text: "Invitation link copied. Share it only with the invited administrator." }); }
    catch { setMessage({ error: true, text: "Copy was unavailable. Select and copy the invitation link below." }); }
  }

  return <div className="space-y-6">
    {message && <Alert className="break-words" tone={message.error ? "error" : "success"}>{message.text}</Alert>}
    <section className="rounded-md border bg-card p-4 sm:p-6">
      <h2 className="text-base font-semibold">Invite an administrator</h2>
      <p className="mt-1 max-w-xl text-sm text-muted-foreground">Owners and administrators can invite other administrators. The owner manages WhatsApp numbers and removes access.</p>
      <form onSubmit={invite} className="mt-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2"><Label htmlFor="invite-email">Administrator email</Label>
          <Input id="invite-email" type="email" autoComplete="email" maxLength={254} required value={email} disabled={busy}
            onChange={event => { setEmail(event.target.value); draft.current = null; }} placeholder="admin@example.org" className="min-h-11" /></div>
        <Button type="submit" size="mobile" disabled={busy}>{busy ? "Please wait…" : "Create invitation"}</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Links expire in seven days and work once. Share the private link directly with the invited person. New users choose a password; existing users sign in. No email is sent.</p>
      {link && <div className="mt-4 space-y-2 rounded-md border bg-muted/30 p-3">
        <Label htmlFor="invitation-link">New invitation link</Label>
        <div className="flex flex-col gap-2 sm:flex-row"><Input id="invitation-link" type="password" readOnly value={link} className="min-h-11" onFocus={event => event.target.select()} />
          <Button variant="secondary" size="mobile" onClick={() => void copy()}>Copy link</Button></div>
        <p className="text-xs text-muted-foreground">Copy this link before leaving. To replace a lost link, revoke the invitation and create a new one.</p>
      </div>}
    </section>
    <section className="overflow-hidden rounded-md border bg-card">
      <div className="border-b px-4 py-3"><h2 className="text-base font-semibold">Team members</h2></div>
      <ul className="divide-y">{members.map(member => <li key={member.membership_id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><p className="break-all text-sm font-medium">{member.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">{member.role === "owner" ? "Owner" : member.role === "admin" ? "Administrator" : "Member"}</p></div>
        {member.role === "admin" && canRemove ? <Button variant="secondary" size="mobile" disabled={busy} onClick={() => setRemove(member)} aria-label={`Remove ${member.email}`}>Remove access</Button>
          : member.role === "owner" ? <span className="text-xs text-muted-foreground">Owner access is protected</span> : null}
      </li>)}</ul>
    </section>
    <section className="overflow-hidden rounded-md border bg-card">
      <div className="border-b px-4 py-3"><h2 className="text-base font-semibold">Pending invitations</h2></div>
      {!invitations.length ? <p className="p-6 text-sm text-muted-foreground">No pending invitations.</p> : <ul className="divide-y">{invitations.map(invitation => <li key={invitation.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><p className="break-all text-sm font-medium">{invitation.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">{new Date(invitation.expires_at).getTime() <= now ? "Expired" : "Expires"} · {date(invitation.expires_at)} ({timezone})</p></div>
        <Button variant="secondary" size="mobile" disabled={busy} onClick={()=>void replace(invitation.id)}>Replace link</Button>
        <Button variant="secondary" size="mobile" disabled={busy} onClick={() => void change("revoke", invitation.id)} aria-label={`Revoke invitation for ${invitation.email}`}>Revoke</Button>
      </li>)}</ul>}
    </section>
    <Dialog open={!!remove} onOpenChange={open => { if (!open && !busy) setRemove(null); }}>
      <DialogContent className="[&>button]:h-11 [&>button]:w-11"><DialogHeader className="pr-12"><DialogTitle>Remove administrator access?</DialogTitle>
        <DialogDescription className="break-words">{remove?.email} will lose access to this organization. Existing scheduled posts will stay in the organization’s schedule.</DialogDescription></DialogHeader>
        <div className="mt-5 flex flex-wrap justify-end gap-3"><Button variant="secondary" size="mobile" disabled={busy} onClick={() => setRemove(null)}>Keep access</Button>
          <Button variant="destructive" size="mobile" disabled={busy || !remove} onClick={() => remove && void change("remove", remove.membership_id)}>{busy ? "Removing…" : "Remove access"}</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
