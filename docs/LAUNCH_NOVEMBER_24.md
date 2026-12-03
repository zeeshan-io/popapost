# November 24 Popapost launch checklist

Target: `https://masjidkhadijah.popapost.com`. The laptop pilot is now published
through the approved Cloudflare Tunnel; Supabase Free is retained.
OVH is the preferred paid host, but no order or server access is recorded.

1. Finish the owner's UI/logo review. Record a reviewed immutable source/image
   revision, then use the existing Docker Compose/Caddy topology. Never publish
   credentials, paired volumes or user media in the public repository.
2. Provision the owner-approved OVH instance and obtain restricted SSH/recovery
   access. Use existing Cloudflare DNS only once the real origin exists. Publish
   HTTPS web only; keep WAHA private and its session volume persistent.
3. Public schema-only backup and hosted migrations 18–27 are complete. The
   legacy records are preserved and the hosted queue is empty. Local
   paired accounts, approved groups and media do not automatically exist there.
   Do not replay local test posts or copy their authorization as production data.
4. Set the server-only `POPAPOST_TENANT_DOMAINS` JSON registry in web.env to map
   the masjid hostname to its real hosted organization UUID. The implemented
   central server boundary fails closed for unknown hosts and wrong-org users;
   onboarding is invitation-only and invitations are scoped to the bound org.
   Local production-mode proof passes. Verify it on the real HTTPS domain before
   inviting admins. Supabase RLS independently scopes data by membership.
5. Configure Auth Site URL, email confirmation, callback/invite/password-reset
   origins and real admin sign-ins. Local auto-confirm is not production proof.
   Apply the Popapost identity and secondary Masjid workspace badge.
6. Deploy web and WAHA with dispatch inactive. Supply separate private web/worker
   environment files, never a global sender override. Re-pair/re-approve each
   intended cloud number/group with its authorized phone available.
7. Prove one owner-reviewed test schedule while the laptop is off, including
   process restart/reboot, persistent pairing, status/history and no duplicate
   after acceptance. Text and PNG have mocked/DB/browser proof locally; their
   real provider round-trip has not yet been tested. Request a bounded live
   test rather than treating fake-provider checks as delivery confirmation.
8. Verify backup/restore, monitoring and the owner's disconnection/held-post
   notification path. Current UI shows holds; external alert delivery is not yet
   operationally verified. Supabase Free can pause; don't promise an uptime SLA.
9. Review the actual pending queue, then enable exactly one supervised worker
   using the explicit `dispatch` profile. Record the revision, aggregate queue
   state, first accepted test and worker health. Follow DEPLOYMENT/OPERATIONS for
   rollback; never reset submitted or ambiguous outcomes for a retry.

Current local proof: 27 migrations applied without reset; two distinct test
numbers and two owner-confirmed JPEG receipts; reusable content and explicit
batch scheduling with Toronto times; private PNG upload and matching send MIME;
Team access and sender/group authorization. Continuous dispatch is OFF. No
server purchase or new WhatsApp send occurred. The named Cloudflare Tunnel/DNS
route and hosted migrations are complete; account delivery awaits custom SMTP. Logo choices are handled in the separate Figma chat. Production-mode hostname
binding and private image checks pass locally; configure their real values on OVH.

See [current progress](PROGRESS.md) for the pilot record and remaining SMTP,
account sign-in, phone approval and unattended-send gates. The public link
currently depends on the laptop and dispatch remains paused.


Manual-link onboarding now replaces the earlier SMTP prerequisite. The first
Developer account is reserved and its activation form is open for the user to
choose a password. The Developer then invites the Masjid Owner from the console;
Owners and Admins can invite further Admins through Team. Public signup remains
disabled and no SMTP/Resend is called. Hosted schema is now 31 migrations; see
[manual account access](MANUAL_ACCOUNT_ACCESS.md) and current PROGRESS for actual
activation status. No unattended WhatsApp sending is enabled by this milestone.
