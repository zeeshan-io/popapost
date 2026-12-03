# Masjid Khadijah cloud scheduling release

Decision recorded: November 23, 2026.

This is the current release scope requested by the owner. It supersedes the
older Step 7 decision to defer additional administrators. It describes work to
build and verify; it is not a claim that these capabilities have shipped.

The owner subsequently requested multiple connected numbers with a sender
chosen per post, and a path to selling Popapost to Rowdah Centre and other
masjids. This supersedes the earlier single-number limit. Both current Vercel
and Supabase plans are Free. See [hosting and growth research](WHATSAPP_HOSTING_COST_RESEARCH.md)
for sourced cost options; no paid provider/plan has been selected.

Budget correction: the owner rejected CA$60-90/month. Prioritize a lean pilot
with free Supabase and cheap/free scheduling. The research now covers Google
free-tier compute and on-demand Cloud Run as well as lower-cost VPS offers.
Paid database tiers and operating add-ons are optional later decisions, not
prerequisites inferred from future sales ambitions.

The owner subsequently confirmed retaining Supabase Free. Google free-tier VM
versus OVH comparison recommends the month-to-month 4 GB OVH server for the
current Docker app and growth headroom; its approximately CA$2/month premium
over Google's IPv4 cost buys more RAM/CPU. No hosting choice has been purchased
or deployed. Scheduling can stay on the VM using the existing worker or local
cron; no Google Cloud Scheduler subscription is required.

Development/launch sequencing: the owner prefers OVH but wants to keep work
free while changes are being made. Build and verify locally using Docker and
isolated local Supabase/test providers; retain hosted Supabase Free. Order the
month-to-month OVH server only when ready for final cloud verification and
launch deployment. There is no authorization to purchase a server now. Account
creation or an unpublished app must not be confused with a free VPS subscription.

## First outcome

Masjid Khadijah prepares its daily WhatsApp group posts in a weekly/monthly
calendar at `https://masjidkhadijah.popapost.com`. Reviewed scheduled posts run
on the cloud while the operator's laptop is off. Scheduling uses
`America/Toronto`, with explicit dates, times, and selected existing groups.

Reuse the existing Next.js dashboard, Supabase project, WAHA GOWS adapter,
private media, database-fenced worker, and Docker packaging. Do not introduce
another bot framework or migrate the app into a different hosting runtime.
Docker continues running on a cloud host rather than on a volunteer's laptop.

Fundraising contacts, incoming-update bots, donation tracking, additional social
channels, and payment collection follow this release. They must not delay the
daily publishing workflow.

## Account and publishing behavior

- One organization per masjid, beginning with Masjid Khadijah. Each organization
  may connect multiple authorized WhatsApp senders. Publishers choose a sender
  per post; a chosen sender's group permissions must be verified.
- Owner manages administrator invitations/removals and number replacement.
  Administrators manage posts and schedules; they receive separate sign-ins.
  These are implementation defaults to keep account control explicit.
- No shared password or manual database promotion of memberships.
- Invitation acceptance must bind the signed-in verified identity, organization,
  expiry, and single-use token. A pending invitation grants no access.
- Removing an administrator revokes organization access at the server/database
  boundaries, including already signed-in sessions. Their scheduled content and
  audit history remain available to the owner for review or cancellation.
- Preserve at least one owner; prevent self-removal that strands the account.
- Scope the Masjid hostname to the intended organization. Knowing the hostname
  or signing up must not grant access or permit a new arbitrary Masjid account.
- Keep JPEG/PNG posters and text-only publishing working. Reuse saved Content
  in reviewed date/time batches; explicit shared times with per-date overrides
  are confirmed. Weekly/monthly planning does not imply infinite recurrence.
- Persist the chosen sender/connection generation with the schedule and delivery
  snapshot. Do not change it because a default sender changed, and never silently
  retry through another number. Isolate every sender, group approval, admin, and
  post by organization before serving another masjid.

## Connection and automation behavior

- Connect, inspect status, reconnect, replace, and disconnect from account settings.
- Pairing requires an authorized person with the phone; autonomous scheduling
  does not imply automatic pairing or permanent immunity to disconnection.
- Keep QR/pairing data transient, unlogged, and unavailable to unauthorized users.
- Replace the global default-session assumption with organization-scoped routing.
- Replacement pauses new dispatch and holds pending work. Pair the new sender,
  fetch groups, explicitly approve destinations, and review held posts. Never
  rematch groups by display name or release old schedules automatically.
- Implement pre-dispatch readiness, connection/destination holds, race-safe
  cancellation/recovery, and owner notifications from the Step 7 safety plan.
- Keep submitted or ambiguous outcomes terminal for automatic resend.
- Record provider acceptance separately from recipient delivery. Preserve the
  existing claim-token fencing and unique destination attempt constraints.
- Define owner/admin publishing authorization in one shared boundary and in
  database policies/RPCs. Test removal, cross-org requests, and invitation races.

## Cloud operation

- One persistent Docker-capable host runs Caddy, web, WAHA, and one supervised
  delivery worker; Supabase stays managed. Host/provider/budget is outstanding.
- Expose the app over HTTPS. WAHA's API remains private with outbound access to
  WhatsApp, persisted session state, and no host-published port.
- Startup is infrastructure first. The worker's `dispatch` profile is explicit;
  never start it against the restored pilot queue before reviewing due work.
- Use separate test data/session state for new authorization and connection work.
- Verify process restart, host reboot, volume persistence, backup/restore, TLS,
  authenticated access, and alert delivery before operational use.
- Set Supabase Auth Site URL and allowed callbacks to the correct origin.
- Inspect the Supabase plan before relying on unattended availability. Free
  projects may pause for inactivity; do not promise always-on database operation
  or purchase an upgrade without an approved cost.

## Delivery sequence and acceptance

1. Restore the existing Supabase project and inspect aggregate pilot state without
   starting a worker or changing queued posts.
2. Prove the ordered migration chain on an isolated local database before new
   connection or authorization migrations.
3. Implement organization-scoped connection management and dispatch holds.
4. Implement owner-controlled invitations/removals and administrator publishing.
5. Select the approved cloud host, install private configuration, set DNS/TLS and
   Auth origins, and deploy initially with dispatch inactive.
6. Use a dedicated test sender and approved test group to prove scheduling while
   the laptop is off, including a restart, number replacement, admin removal,
   outage recovery, and no resend after provider acceptance or ambiguity.
7. Review the real pending queue and enable one production worker. Owner-approved
   scheduled publishing then runs unattended; new code deployments remain a
   separate operation.

Remaining inputs: existing cloud infrastructure or approved budget; number/phone
available for pairing; initial administrator identities when invitations are
ready; whether updates require text-only content or recurrence.

Known existing providers are Cloudflare, Vercel Free, and Supabase Free. A new
vendor is optional if Cloudflare Containers is validated. The cost research
compares that option with persistent VPS hosting, managed containers, managed
WhatsApp sessions, and self-hosting the database. Required scope is now multiple
numbers; the initial number count remains to be chosen for the pilot.

## Sources and status

- [Current worker behavior](../packages/delivery-worker/README.md)
- [Existing connection safety plan](STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md)
- [Deployment runbook](DEPLOYMENT.md)
- [Supabase production availability](https://supabase.com/docs/guides/deployment/going-into-prod)
- [WAHA session lifecycle](https://waha.devlike.pro/docs/how-to/sessions/)

Account administration is now implemented and verified locally: owner-managed
invitations/removal, separate admin sign-in/signup, publishing privileges, and
existing-session revocation. See [local testing](LOCAL_DEVELOPMENT.md) and
[progress](PROGRESS.md). Its migration is not hosted. Cloud hosting, number
replacement, connection holds, hostname scoping, and unattended end-to-end
operation remain unimplemented/unverified until their respective acceptance
steps pass. No live send is authorized by local tests or deployment preparation.

November 23 preparation verified: Popapost's existing database is healthy and
Brandmydrip's database is paused. The 17 hosted migrations match the tracked
chain. Read-only SQL found the existing organization and pilot data, with all six
posts sent, all seven deliveries submitted, and no overdue scheduled destinations.
No worker was started. Compose normalization proves outbound WAHA access and
private API topology in configuration only; cloud reachability/reboot/sending
still require the selected host and controlled runtime proof.

## Local sender implementation checkpoint — November 23

Team membership and multiple-sender connection/publishing flows are implemented
locally; hosted pilot migrations are unchanged. Owner controls include policy
consent, private pairing, status, fresh-generation reconnect/replace, disconnect,
cleanup retries, temporary discovery and explicit per-number approvals. Publishers
select one sender; mixed-number destinations are rejected. The worker uses stored
routing, connection/group checks and explicit outage holds/recovery. There is no
automatic fallback or release after reconnect. Submitted/uncertain outcomes do
not retry. See [local testing and phone preview](LOCAL_DEVELOPMENT.md).

Real phone pairing is still a manual verification step. Owner notifications,
hostname/Auth scoping, backup controls and unattended cloud proof remain release
work. This checkpoint does not authorize deployment or message sending.

## November 23 content and UI decision

Content is a reusable library and Schedule plans explicit dates in Month, Week
and Agenda. The owner confirmed shared times with date overrides and both text
and JPEG content, then requested native PNG posters too. Batch review identifies
sender, groups, dates/times and delivery count. Existing schedules retain their
reviewed content; changing a library item only affects new schedules.

Popapost is the primary identity, with Masjid Khadijah shown as its workspace.
Logo design is in the separate user-requested Figma chat; other masjids reuse
the same app with their own workspace name/badge. Hosting is targeted for
November 24; [the launch checklist](LAUNCH_NOVEMBER_24.md) lists remaining gates.


## November 24 public pilot update (supersedes older status above)

The approved Cloudflare Tunnel publishes `masjidkhadijah.popapost.com` from the
laptop. Hosted Supabase has all 27 migrations and a separate empty Masjid tenant;
legacy records are preserved. Auth origins are configured, custom SMTP is absent,
and the supplied owner/admin accounts are not ready until verified invitations
and memberships complete. Dispatch remains paused. See [current progress](PROGRESS.md)
and [the current compute comparison](CLOUDFLARE_CONTAINERS_COMPARISON.md).
