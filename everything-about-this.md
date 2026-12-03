# Everything About PopaPost

> November 23, 2026 scope update: the owner's first release is daily WhatsApp
> scheduling on `masjidkhadijah.popapost.com`, running in the cloud, with number
> replacement and owner-managed administrators. The
> [current release scope](docs/MASJID_KHADIJAH_CLOUD_RELEASE.md) supersedes older
> owner-only/deferred-Team decisions below. These new capabilities have not shipped.
> Multiple connected numbers with sender selection per post and future paying
> masjid customers are also required; this supersedes the old single-number limit.
> [Cost research](docs/WHATSAPP_HOSTING_COST_RESEARCH.md) records options without a purchase decision.
>
> November 23 implementation checkpoint: owner-managed Team invitations/removal
> and administrator publishing are verified locally, including desktop/mobile
> signup, scheduling, and existing-session revocation. The team migration is not
> hosted. See [current progress](docs/PROGRESS.md) and [local testing](docs/LOCAL_DEVELOPMENT.md).

> Last updated: August 28, 2026
> Audience: founders, operators, product collaborators, engineers, and AI agents
> Purpose: explain why PopaPost exists, how it evolved, what has been built, and what direction is approved

## Executive Summary

PopaPost is a multi-tenant publishing scheduler for non-profits and community
organizations. Its long-term idea is simple: create an announcement once and
publish it wherever the audience already is. The MVP is intentionally narrower:
an organization owner creates a post, selects approved existing WhatsApp groups,
chooses an organization-local time, and lets a controlled worker submit the post
through a privately hosted WhatsApp connection.

The riskiest assumptions have been proven locally. WAHA can discover and send an
image with a caption to an existing WhatsApp group, future scheduling can trigger
that path, and the current database-backed worker can submit due destinations
without blindly resending accepted or ambiguous work. The operator dashboard now
supports onboarding, channel selection, post creation, post listing, scheduled
post editing, and calendar/agenda views.

The product is not production-ready yet. Owner-only self-service WhatsApp
connection, privacy-minimizing group approval, outage holds, recovery actions,
monitoring, alerts, hosted staging, and restart/reboot proofs remain.

## The Problem

Non-profits often publish the same event or announcement repeatedly across
WhatsApp groups, websites, social networks, and mobile channels. This work is
manual, easy to forget, difficult to audit, and often depends on one volunteer.

The first problem selected for proof was unusually specific and high-risk:

> Can software schedule an image and caption into a long-existing WhatsApp group
> without recreating that group or moving its members?

The official Meta Groups API does not fit this use case. It does not provide
general control over existing consumer or WhatsApp Business app groups. PopaPost
therefore uses WAHA as an unofficial linked-device integration, isolated behind
an adapter so it can be replaced later.

## Product Thesis

PopaPost should behave like a controlled publishing system, not a chat bot.

- Operators author publication intent once.
- Organizations explicitly approve destinations.
- Scheduling is durable and organization-timezone aware.
- Provider-specific details stay behind adapters.
- Delivery attempts have conservative, auditable states.
- A provider accepting a message is not presented as recipient read confirmation.
- Privacy is minimized: PopaPost should store only what outbound publishing needs.
- Operational recovery must not create duplicate messages.

## Intended Users

The initial audience is small community and non-profit organizations, including:

- mosques and other religious institutions;
- food banks and mutual-aid groups;
- youth clubs and sports organizations;
- community associations;
- volunteer-led organizations with recurring announcements.

The first beta is deliberately small: one organization first, then at most one
additional organization before capacity and operational assumptions are reviewed.

## MVP Experience

The intended complete MVP flow is:

1. An organization owner signs in and creates one organization.
2. The owner accepts the WhatsApp connection policy.
3. The owner connects an organization-owned WhatsApp Business number.
4. The owner explicitly fetches visible groups.
5. The owner approves only the groups that may receive PopaPost publications.
6. The owner creates a post with an optional title, required caption, and JPEG.
7. The owner selects approved groups and a future organization-local time.
8. PopaPost materializes one logical delivery per destination when due.
9. The worker submits each destination through the private WAHA service.
10. The dashboard displays Scheduled, Sending, Sent, or Attention required.
11. Connection outages hold due work for explicit owner review rather than
    automatically sending it after recovery.

Steps 1 and 6 through 10 are substantially implemented. Steps 2 through 5 and
the outage behavior in step 11 are the next major product work.

## How The Project Evolved

### July 17, 2026: transport proof

- Researched official and unofficial ways to publish to existing WhatsApp groups.
- Confirmed that the linked account must already belong to the target group and
  must have permission to post.
- WEBJS could not authenticate in the corporate environment because browser
  isolation intercepted WhatsApp Web.
- Switched to WAHA's browserless GOWS engine.
- Completed a consented image-and-caption send to an existing group.
- Confirmed one provider response and one visible message with no retry.

### July 24, 2026: scheduling proof

- Ran two future one-shot sends through a local timer.
- Both fired at the intended times and were accepted without duplicates.
- This proved the transport could be triggered later, but also confirmed that a
  process timer is not a durable production scheduler.

### July 26-27, 2026: application foundation

- Created the pnpm/Turborepo monorepo.
- Selected Next.js App Router, React, Tailwind, shared shadcn-style UI, and Supabase.
- Added authentication, organization onboarding, `org_id` tenancy, and RLS.
- Fixed an early recursive RLS policy by moving membership checks into
  security-definer helper functions.
- Added server-only WAHA group discovery and business-selected destinations.

### July 28, 2026: publication and delivery system

- Added private JPEG media upload and atomic post finalization.
- Added read-only Posts views, filters, pagination, and scheduled-post editing.
- Added database-fenced delivery materialization, claims, leases, outcome
  recording, retry classification, and shared WAHA send-slot coordination.
- Added the persistent Node delivery worker and fake-WAHA tests.
- Proved a controlled real provider submission and proved accepted work was not
  reclaimed on a later invocation.
- Added Calendar and Agenda schedule views.
- Built non-root production images and a private Docker Compose topology.

### July 29, 2026: pilot, Git, and credential boundary

- Observed a real scheduled pilot to two approved organization groups.
- Both destinations reached provider acceptance under one worker chain.
- Stopped the worker after the pilot.
- Established the private `zeeshan-io/popapost` GitHub repository and rollback tags.
- Removed the elevated Supabase credential from the web environment.
- Changed the worker to require a dedicated `SUPABASE_SECRET_KEY` with no legacy
  fallback.
- Rotated credentials exposed during local diagnostics and verified the retained
  worker credential through a read-only server-side request.

### August 5-6, 2026: domain and scope reduction

- Purchased `popapost.com` through Cloudflare Registrar and enabled DNSSEC.
- Allocated `staging.popapost.com` to staging and `app.popapost.com` to production.
  No DNS records should exist until real origins exist.
- Chose an owner-only MVP to move faster.
- Deferred Team management, invitations, backup admins, member access,
  configurable roles, and five capability groups.
- Preserved the requirement that new connection and recovery operations enforce
  owner membership at server and database boundaries.

### August 28, 2026: durable handoff

- Consolidated product history, implementation truth, and agent operating
  instructions into the three root-level context documents.
- The next engineering gate remains isolated local Supabase migration testing,
  followed by owner-only self-service WhatsApp connection work.

## What Exists Today

### Operator workflows

- Email/password sign-in and password reset.
- Protected dashboard and organization onboarding.
- Server-side WhatsApp group synchronization.
- Searchable approval/removal of publishing groups.
- Post creation with private JPEG upload, caption, destination selection, review,
  and organization-local scheduling.
- Read-only post list with status filters and pagination.
- Scheduled-post editing until delivery materialization begins.
- Read-only monthly Calendar and Agenda views with URL-persisted state.
- Operator delivery aggregates: Scheduled, Sending, Sent, Attention required.

### Delivery system

- One logical delivery per post destination.
- Immutable delivery payload snapshots.
- Claim tokens, leases, attempt counts, and fenced outcomes.
- Retry only for classified pre-submit failures within a bounded attempt policy.
- Terminal treatment for invalid media and ambiguous post-dispatch failures.
- A database-backed three-second send interval per organization/session.
- One-shot and continuous worker modes with aggregate-only logs.
- Parent post becomes `sent` only when every destination is submitted or delivered.

### Deployment assets

- Non-root Next.js and worker Docker images.
- Caddy reverse proxy and health endpoint.
- Docker Compose networks that publish only Caddy ports.
- Private WAHA volume and service connectivity.
- Separate proxy, web, worker, and WAHA environment templates.
- Deployment, operations, rollback, and launch checklists.

## What Does Not Exist Yet

- Local Supabase configuration and reproducible local database reset proof.
- Hosted staging origin for `staging.popapost.com`.
- Self-service QR and pairing-code flows.
- Per-organization connection/session records.
- Versioned WhatsApp policy acceptance.
- Opaque per-organization WAHA session routing throughout the app and worker.
- Short-lived group-discovery candidate sessions that keep JIDs out of the browser.
- Connection monitoring and mandatory pre-dispatch readiness checks.
- Outage and destination hold states.
- Owner recovery actions: Send now, Reschedule, Cancel.
- Minimal owner-only Resend alerts.
- Permanent-disconnect tombstones and verified backup expiry behavior.
- Hosted restart, reboot, no-resend, and external network exposure proofs.

## Approved Product Decisions

These decisions should not be reopened without new evidence or a changed
requirement.

| Area | Decision |
|---|---|
| Product name | PopaPost |
| MVP channel | WhatsApp groups only |
| Primary value | Create once, schedule safely, publish to approved existing groups |
| WhatsApp transport | Self-hosted WAHA using GOWS |
| Official status | WAHA is unofficial; restriction and compatibility risk remain |
| Initial tenancy | One organization per user |
| Initial collaboration | Exactly one supported owner/operator per organization |
| Team features | Deferred until an organization needs a second operator |
| Provider acceptance | Stored as `submitted`, not recipient delivery |
| Ambiguous sends | Never automatically retried |
| Media | Private JPEG only, maximum 6 MB |
| Time | Persist UTC; display and schedule in organization timezone |
| Domain | `popapost.com`, Cloudflare Registrar and DNS |
| Hostnames | `staging.popapost.com` and `app.popapost.com` |
| Source control | Private `zeeshan-io/popapost`; public AGPL release considered later |
| Initial hosting | One modest Docker-capable host when hosted pairing is required |

## Privacy And Safety Commitments

### Never expose or document

- Supabase elevated credentials;
- WAHA API keys or dashboard credentials;
- phone numbers or stable phone fingerprints;
- provider group identifiers;
- QR payloads or pairing codes;
- signed Storage URLs;
- private media paths or message content in operational logs;
- incoming chats, messages, contacts, or participant lists.

### Planned persisted connection data

- organization ID;
- opaque random WAHA session reference;
- non-sensitive owner-provided connection label;
- normalized connection state and timestamps;
- consecutive health-check failures and last successful checks;
- policy version, accepting user, and acceptance timestamp;
- deletion tombstone and operational classifications.

### Group discovery policy

Connection success must not automatically fetch groups. The owner explicitly
starts discovery, sees temporary display metadata, and separately approves
publishing groups. Only approved groups remain persisted. Unapproved identifiers
and metadata expire with the discovery session.

## Owner-Only MVP And Accepted Debt

The owner-only decision removes substantial invitation, delegation, and
capability work from the launch path. It is appropriate for the first one or two
organizations, but it creates a real single-person operations dependency.

Existing `admin` and `member` role values and historical role checks remain for
compatibility. The MVP exposes no supported way to create or promote a non-owner.
Manual database promotion is not a workaround. Before any organization requires
a second operator, the project must reopen Team work and add forward-only
capability storage, owner backfill, centralized authorization helpers,
delegation-safe RPC/RLS rules, invitation security, and capability-derived alerts.

## Business And Infrastructure Direction

- Keep costs low until hosted WhatsApp pairing is required.
- Develop schema, adapter, and privacy behavior locally first.
- Use Cloudflare for the domain, DNSSEC, and eventual proxied application records.
- Do not create placeholder DNS records.
- Use one Docker-capable host for the first hosted staging stack.
- Keep WAHA and the worker private; only Caddy receives public traffic.
- Do not create public `waha` or `worker` hostnames.
- Keep `app.popapost.com` without an origin until staging passes all launch gates.

## Next Direction

1. Finish Cloudflare account operations: auto-renewal, phishing-resistant MFA,
   recovery codes, a second recovery administrator, and documented ownership.
2. Start Docker Desktop.
3. Initialize tracked local Supabase configuration.
4. Prove all 17 migrations reset cleanly in an isolated local database.
5. Implement owner-only connection/session records and policy acceptance.
6. Extend the WAHA adapter for sanitized session lifecycle, QR, and pairing code.
7. Replace new `default` session assumptions with opaque per-organization routing.
8. Add focused authorization and privacy tests.
9. Provision low-cost hosted staging before the first HTTPS pairing proof.
10. Continue group approval, outage holds, recovery, alerts, and end-to-end proofs.

## Deferred Ideas

- Team management, invitations, backup admins, members, and configurable roles.
- Multiple organizations per user and organization switching.
- Ownership transfer, user groups, and bulk invitations.
- Multiple WhatsApp numbers per organization.
- Dedicated WAHA container per organization.
- Drag-and-drop rescheduling and recurrence.
- Incoming WhatsApp inbox or conversation history.
- Recipient read/delivery claims beyond proven provider acceptance.
- Instagram, Facebook, website, mobile-app, Forms, and Payments adapters.
- Stripe Connect and other payment workflows.
- Independent web scaling or a split web/worker hosting topology.

## Known Risks

- WAHA is an unofficial WhatsApp integration and may break or trigger account
  restrictions.
- One owner means no in-product backup operator during an incident.
- Starting a stopped worker after posts become overdue currently submits eligible
  overdue work on its next poll; the planned readiness/hold system must change
  that behavior before production beta.
- Hosted Supabase cannot reach a WAHA instance bound to laptop loopback.
- The current global `default` WAHA session assumption must be removed before
  multi-organization onboarding.
- Provider acceptance is not device delivery or a read receipt.
- Hosted staging, backup restoration, restart, and reboot behavior remain unproven.

## Glossary

| Term | Meaning |
|---|---|
| Publication/Post | Content intent created by an operator |
| Channel | An organization-approved destination, currently a WhatsApp group |
| Post channel | One scheduled destination attached to a post |
| Delivery | One provider submission attempt for one post channel |
| Submitted | WAHA accepted the request; recipient delivery is not proven |
| Ambiguous | Dispatch began but a definitive provider outcome was not safely recorded |
| WAHA | Self-hosted HTTP bridge to a linked WhatsApp account |
| GOWS | The browserless WAHA engine proven in this environment |
| RLS | Supabase/Postgres Row Level Security |
| Claim token | Lease credential fencing one worker's delivery mutation rights |

## Canonical References

- [start-here.md](start-here.md): operational entry point for a new AI agent.
- [everything-technical-abut-this.md](everything-technical-abut-this.md): current technical implementation.
- [docs/PROGRESS.md](docs/PROGRESS.md): detailed implementation and validation record.
- [docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md](docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md): approved next product plan.
- [docs/MVP_DEPLOYMENT_CHECKLIST.md](docs/MVP_DEPLOYMENT_CHECKLIST.md): ordered launch gates.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): deployment and rollback procedure.
- [docs/OPERATIONS.md](docs/OPERATIONS.md): incident and recovery procedures.
- [docs/POC_Plan.md](docs/POC_Plan.md): original WAHA and scheduling proof evidence.
- [docs/Initial_Research.md](docs/Initial_Research.md): historical provider research; not current implementation truth.
- [DESIGN.md](DESIGN.md): UI design system.

When documents disagree, current runtime and persisted state win, followed by
current code plus the complete migration chain, then `docs/PROGRESS.md`, then
current plans, and finally historical research.
