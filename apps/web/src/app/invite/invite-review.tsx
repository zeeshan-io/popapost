"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@popapost/ui";
import { isInvitationToken } from "@popapost/core";
import { createClient } from "@/lib/supabase/client";
import { LoginForm } from "../login/login-form";
import { joinTeam, reviewInvitation } from "./actions";

export function InviteReview() {
  const router = useRouter();
  const token = useRef("");
  const [stage, setStage] = useState<"loading" | "signin" | "review" | "error">("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invitation, setInvitation] = useState<{ organization_name: string; email: string; expires_at: string } | null>(null);

  async function review() {
    const requestToken = token.current;
    setStage("loading"); setError("");
    try {
      const result = await reviewInvitation(requestToken);
      if (token.current !== requestToken) return;
      if (!result.success) { setError(result.error); setStage("error"); return; }
      setInvitation(result.invitation); setStage("review");
    } catch { if (token.current === requestToken) { setError("The invitation could not be reviewed. Try again."); setStage("error"); } }
  }

  useEffect(() => {
    // The bearer token stays in memory. Fragments are never sent in HTTP URLs;
    // remove it from the address bar before rendering sign-in or making reads.
    let active = true;
    function consumeLink() {
      const incoming = window.location.hash.slice(1);
      if (incoming || !token.current) token.current = incoming;
      window.history.replaceState(window.history.state, "", "/invite");
      if (!isInvitationToken(token.current)) { setError("Open the full invitation link shared by your organization owner."); setStage("error"); return; }
      const requestToken = token.current;
      setInvitation(null); setError(""); setStage("loading");
      createClient().auth.getUser().then(({ data: { user } }) => {
        if (!active || token.current !== requestToken) return;
        if (user) void review(); else setStage("signin");
      }).catch(() => { if (active && token.current === requestToken) { setError("Your sign-in could not be checked. Reopen the invitation and try again."); setStage("error"); } });
    }
    consumeLink();
    window.addEventListener("hashchange", consumeLink);
    return () => { active = false; window.removeEventListener("hashchange", consumeLink); };
  }, []);

  async function accept() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await joinTeam(token.current);
      if (!result.success) { setError(result.error); return; }
      token.current = ""; router.replace("/dashboard"); router.refresh();
    } catch { setError("Joining could not be confirmed. Try again; accepting twice will not create duplicate access."); }
    finally { setBusy(false); }
  }

  async function switchAccount() {
    setBusy(true);
    try {
      const { error: signOutError } = await createClient().auth.signOut();
      if (signOutError) { setError("Sign-out failed. Try again."); return; }
      setError(""); setInvitation(null); setStage("signin");
    } catch { setError("Sign-out failed. Try again."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    {error && <Alert tone="error">{error}</Alert>}
    {stage === "loading" ? <p role="status" className="text-sm text-muted-foreground">Checking your invitation…</p>
      : stage === "signin" ? <>
        <p className="text-sm text-muted-foreground">Sign in with the email address your owner invited. If your account is not activated yet, ask your owner to arrange activation, then reopen this team invitation.</p>
        <LoginForm onSignedIn={() => void review()} />
      </> : stage === "review" && invitation ? <>
        <div className="space-y-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Organization</p><p className="mt-1 font-medium">{invitation.organization_name}</p></div>
          <div><p className="text-xs text-muted-foreground">Invited email</p><p className="mt-1 break-all font-medium">{invitation.email}</p></div>
          <div><p className="text-xs text-muted-foreground">Access</p><p className="mt-1 font-medium">Administrator</p></div>
        </div>
        <p className="text-sm text-muted-foreground">You can prepare and schedule posts. The organization owner manages team access and WhatsApp connections.</p>
        <Button size="mobile" disabled={busy} onClick={() => void accept()} className="w-full">{busy ? "Joining…" : "Accept invitation"}</Button>
        <Button size="mobile" variant="ghost" disabled={busy} onClick={() => void switchAccount()}>Use another account</Button>
      </> : <div className="flex flex-wrap gap-3">
        {isInvitationToken(token.current) && <Button size="mobile" variant="secondary" disabled={busy} onClick={() => void review()}>Try again</Button>}
        <Button size="mobile" variant="ghost" disabled={busy} onClick={() => void switchAccount()}>Use the invited account</Button>
      </div>}
  </div>;
}
