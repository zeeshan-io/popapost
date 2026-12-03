import { InviteReview } from "./invite-review";
import type {ResolvingMetadata} from 'next';
import {invitationMetadata} from '@/lib/access/invitation-metadata';
export async function generateMetadata(_:unknown,parent:ResolvingMetadata){return invitationMetadata('/invite',parent);}

export default function InvitationPage() {
  return <main className="flex min-h-screen items-center justify-center p-4">
    <section className="w-full max-w-md space-y-6 rounded-md border bg-card p-6">
      <header className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Popapost</p>
        <h1 className="text-2xl font-semibold tracking-tight">Join your organization</h1></header>
      <InviteReview />
    </section>
  </main>;
}
