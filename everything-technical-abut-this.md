# Everything Technical About PopaPost

> November 23 implementation checkpoint: `popapost-local` has tracked configuration
> and a verified 18-migration chain. Owner-managed Team invitations/removal,
> publishing privileges, RLS, and browser journeys are implemented locally; hosted
> deployment still has the original 17 migrations. Read `docs/PROGRESS.md` and
> `docs/LOCAL_DEVELOPMENT.md` before relying on the historical baseline below.

> November 23, 2026: [Masjid cloud release scope](docs/MASJID_KHADIJAH_CLOUD_RELEASE.md)
> is now authoritative for required behavior, including administrator support.
> Compose now gives WAHA outbound egress while retaining a private API and keeps
> the worker behind the explicit `dispatch` profile for initial startup. Connection
> management, holds, admin UI/authorization, and cloud operation remain unimplemented
> or unverified. The August implementation description below is historical context.
> Multiple senders per organization and future paying tenants are now required.
> Global-session routing is not suitable for that release. See
> [hosting/cost research](docs/WHATSAPP_HOSTING_COST_RESEARCH.md); no deployment or multi-number proof exists yet.

> Last updated: August 28, 2026
> Audience: engineers and AI coding agents
> Scope: verified implementation currently present in this repository
> Note: the filename preserves the requested artifact name; the document title uses the correct spelling

## Status At A Glance

The current repository contains a working local MVP foundation through the
database-backed delivery worker and Schedule UI. Production packaging exists,
but no hosted staging or production deployment has been proven. Step 7 owner-only
self-service connection and outage safety are planned, not implemented.

Last implementation/planning baseline before these handoff documents:
`409363593330b65cac2683ccfb9a63800544992e`.

Always verify the live revision with `git status` and `git log -1` before work.

## Architecture

```mermaid
flowchart LR
    Browser[Operator browser] -->|HTTPS| Caddy[Caddy]
    Caddy --> Web[Next.js web]
    Web -->|authenticated anon client + RLS| Supabase[(Supabase)]
    Web -->|server-only WAHA key| WAHA[WAHA GOWS]
    Worker[Delivery worker] -->|dedicated secret key| Supabase
    Worker -->|private media download| Supabase
    Worker -->|private HTTP| WAHA
    WAHA --> WhatsApp[WhatsApp groups]
```

In local development, web and worker processes run on the host and WAHA is
normally available at `http://127.0.0.1:8888`. In the planned Compose topology,
WAHA is `http://waha:3000` on a private Docker network. The browser never calls
WAHA directly.

## Technology Stack

| Layer | Current technology |
|---|---|
| Monorepo | pnpm 9 workspaces and Turborepo 2 |
| Runtime | Node.js 22 |
| Web | Next.js 15 App Router, React 19, TypeScript 5.7 |
| Styling | Tailwind CSS 4 and shared shadcn-style components |
| Database/Auth/Storage | Supabase: Postgres, Auth, private Storage, RLS, RPCs |
| Time | `@js-temporal/polyfill` 0.5 |
| WhatsApp | WAHA `latest-2026.7.1`, GOWS engine |
| Worker | Node/TypeScript, Supabase JS, esbuild bundle |
| Tests | Vitest in core, adapter, and worker packages |
| Deployment | Docker, Docker Compose, Caddy |
| Domain/DNS | Cloudflare Registrar and Cloudflare DNS |

Package manifests use compatible version ranges; the lockfile is the source for
exact installed dependency versions.

## Repository Structure

```text
apps/web/                    Next.js operator dashboard
packages/core/               Framework-independent domain logic
packages/adapter-whatsapp/   Thin WAHA HTTP adapter
packages/delivery-worker/    Delivery orchestration and executable worker
packages/ui/                 Shared presentational primitives
supabase/migrations/         17 ordered forward migrations
deploy/                      Caddy, Compose, Docker env templates
docs/                        Plans, progress, deployment, operations, research
.github/                     Copilot instructions and resume/grill skills
DESIGN.md                    UI design system
README.md                    Short repository introduction
```

There is currently no `supabase/config.toml`, no checked-in Supabase Edge
Function implementation, and no web test harness. Those absences are important;
do not infer otherwise from older architecture text.

## Workspace Packages

### `@popapost/core`

Files under [packages/core/src](packages/core/src) own reusable domain behavior:

- `types.ts`: organization, membership, channel, post, post-channel, and delivery types.
- `publication.ts`: publication limits and JPEG signature validation.
- `validation.ts`: title, caption, media, channel, and timezone-aware schedule validation.
- `post-list.ts`: finalized status guards and schedule summaries.
- `delivery.ts`: delivery transitions, failure classes, retries, backoff, and aggregates.
- `schedule.ts`: strict month parsing, timezone ranges, date helpers, and 42-day calendar shape.

This package must not import Next.js, React, Supabase, browser APIs, WAHA, or UI
styling. It uses Vitest for focused tests.

### `@popapost/adapter-whatsapp`

[packages/adapter-whatsapp/src](packages/adapter-whatsapp/src) owns provider HTTP:

- `client.ts`: authenticated fetch wrapper, base URL normalization, timeout handling.
- `groups.ts`: GOWS group discovery, response normalization, identity validation,
  deduplication, participant counts, and fallback names.
- `send.ts`: image submission and required provider message-ID validation.

The adapter is thin. It knows WAHA shapes but not Next.js request context,
Supabase, organization authorization, schedules, or delivery retry policy.

### `@popapost/delivery-worker`

[packages/delivery-worker/src](packages/delivery-worker/src) owns executable delivery:

- `index.ts`: runtime-neutral orchestration over injected ports.
- `ports.ts`: Supabase delivery/media ports and WAHA sender adapter.
- `runner.ts`: environment parsing and dependency assembly.
- `run-once.ts`: one bounded invocation.
- `run-continuous.ts`: serial polling with graceful shutdown.
- `scripts/fake-waha-server.ts`: local provider substitute.

The worker requires a dedicated `SUPABASE_SECRET_KEY`; it has no fallback to the
legacy JWT service-role variable. It must never be imported into browser code.

### `@popapost/ui`

[packages/ui/src](packages/ui/src) contains presentational components only:

- Button, Input, Label, Textarea, Checkbox, Dialog, and Alert primitives.
- `MonthCalendar`, a data-agnostic accessible 42-day grid.
- `cn`, the shared class-name utility.

Page composition and data access stay in `apps/web`. UI rules are governed by
[DESIGN.md](DESIGN.md).

### `@popapost/web`

The web app owns framework-specific request context, authenticated Supabase
clients, server-side orchestration, route revalidation, and page composition.
It consumes domain behavior and UI primitives from workspace packages.

## Implemented Routes

| Route | Current behavior |
|---|---|
| `/` | Entry/redirect surface |
| `/login` | Email/password sign-in and reset initiation |
| `/reset-password` | Password reset completion |
| `/auth/callback` | Supabase Auth callback |
| `/onboarding` | Atomic organization plus owner membership creation |
| `/dashboard` | Finalized Posts list, filters, pagination, status presentation |
| `/dashboard/channels` | Group sync, search, approve, and remove publishing groups |
| `/dashboard/posts/new` | Create and schedule a post with private JPEG media |
| `/dashboard/posts/[postId]/edit` | Edit scheduled work before any delivery exists |
| `/dashboard/schedule` | URL-backed Calendar and Agenda views |
| `/api/health` | Exact JSON health contract with `no-store` caching |

There is no Team route and no Connections/Settings self-service route yet.

## Current Web Workflows

### Authentication and onboarding

Middleware refreshes Supabase sessions. Protected dashboard layout verifies the
user and requires at least one membership. `create_organization` atomically
creates an organization and an owner membership. The MVP supports one
organization per user.

### Channel discovery and selection

The current flow is an earlier implementation that:

1. authenticates the user server-side;
2. accepts existing owner or admin roles;
3. calls WAHA from the server using private configuration;
4. normalizes GOWS group results in the adapter;
5. calls `sync_whatsapp_channels` to reconcile persisted channels;
6. lets an owner/admin set `is_selected` through an authorized RPC.

The Step 7 plan will replace permanent full-inventory persistence with short-lived
candidates and owner-only approval. Existing owner/admin checks are accepted
compatibility debt, not the authorization pattern for new connection features.

### Post creation

The create flow deliberately separates media upload from atomic finalization:

1. Resolve authenticated user, organization, and timezone server-side.
2. Validate the complete candidate in `@popapost/core`.
3. Call `prepare_post_draft` idempotently.
4. Upload the JPEG through a short-lived private Storage mechanism.
5. Download and revalidate bytes server-side, including JPEG signature and size.
6. Verify selected destination IDs belong to the organization.
7. Call `finalize_post` to persist the scheduled post and destinations atomically.

The browser never receives an elevated Supabase key or WAHA key.

### Scheduled-post editing

`update_scheduled_post` locks the parent post and rejects changes when the post
is no longer scheduled or any delivery already exists. Due materialization locks
the same post row, making edit versus delivery startup deterministic.

### Posts and Schedule reads

The Posts list uses bounded organization-scoped queries, a 20-row page size,
strict URL filtering, and no provider data. The Schedule read uses a half-open
organization-local month translated to UTC and at most 200 destination rows,
followed by bounded post, selected-channel, and delivery reads. It does not use
N+1 queries.

## Current Database Model

All tenant-owned application tables include `org_id` directly or are protected
through organization-linked composite relationships. RLS is enabled on exposed
tenant tables. Worker-only delivery snapshot/runtime tables are revoked from
public, anonymous, and authenticated roles and granted to `service_role`.

### Primary tables

| Table | Purpose |
|---|---|
| `organizations` | Tenant root, name, slug, timezone |
| `memberships` | User-to-organization relationship and legacy role value |
| `channels` | Provider destinations, activity, selection, private metadata |
| `posts` | Publication content, media path, status, creator, idempotency fields |
| `post_channels` | One destination and scheduled instant per post |
| `deliveries` | One logical attempt row per post destination |
| `delivery_payloads` | Immutable worker send snapshot |
| `delivery_runtime` | Attempt, retry, claim, lease, dispatch, and failure metadata |
| `waha_session_send_slots` | Cross-worker send interval coordination per org/session |

### Delivery status and failure class

Database delivery statuses are:

```text
scheduled -> claimed -> submitted -> delivered
                    \-> failed -> scheduled (only when safely retryable)
```

Failure classes are separate from status:

- `retryable_pre_submit`;
- `terminal_pre_submit`;
- `ambiguous_post_dispatch`.

`ambiguous_post_dispatch` is a failure class, not a delivery status. It is
terminal for automatic processing.

### Ordered migration history

Never edit an applied migration. Add forward-only migrations with the Supabase CLI.

1. `20260726000001_initial_schema.sql`: organizations, memberships, channels,
   posts, post channels, deliveries, indexes, initial RLS.
2. `20260726000002_create_organization_rpc.sql`: atomic organization onboarding.
3. `20260727000001_fix_rls_recursion.sql`: non-recursive membership helpers/policies.
4. `20260727110532_sync_whatsapp_channels.sql`: unique provider identity and sync RPC.
5. `20260727144322_harden_whatsapp_channel_sync.sql`: sync boundary validation.
6. `20260727153555_select_business_channels.sql`: selected destinations and mutation RPC.
7. `20260727155501_protect_discovered_channels.sql`: selected-group read privacy.
8. `20260728015312_harden_post_tenancy.sql`: creator and composite tenant integrity.
9. `20260728015320_create_post_media_workflow.sql`: private Storage and post RPCs.
10. `20260728032130_edit_scheduled_posts.sql`: race-safe scheduled editing.
11. `20260728114725_materialize_and_claim_deliveries.sql`: snapshots, runtime, claims.
12. `20260728115353_fence_delivery_outcomes.sql`: dispatch/outcome/reconciliation fences.
13. `20260728115512_preserve_dispatch_audit.sql`: dispatch audit preservation.
14. `20260728120957_coordinate_waha_send_slots.sql`: three-second session coordination.
15. `20260728121633_defer_claimed_delivery.sql`: safe pre-dispatch claim deferral.
16. `20260728123000_isolate_invalid_due_destinations.sql`: isolate invalid due work.
17. `20260728194507_finalize_sent_posts.sql`: atomically finalize fully submitted posts.

The current repository lacks `supabase/config.toml`. Before new Step 7 schema
work, initialize local Supabase and prove the full chain resets from empty state.

## RLS And RPC Rules

- Never use an inline subquery against `memberships` inside a policy on
  `memberships`; it caused infinite recursion.
- Existing helpers such as `user_org_ids()` and `user_admin_org_ids()` avoid that
  recursion. New Step 7 operations need an owner-only helper.
- Client-supplied `org_id` is never sufficient authorization. Resolve current
  identity and enforce membership at server and database boundaries.
- Sensitive worker RPCs explicitly require `auth.role() = 'service_role'` and
  have execution grants revoked from public/anonymous/authenticated roles.
- Existing `admin` and `member` values remain for compatibility, but no supported
  MVP path creates or promotes a non-owner.
- Manual database promotion is unsupported.

## Private Media

- Bucket: `post-media`.
- Visibility: private.
- Accepted media: JPEG only.
- Maximum size: 6 MB.
- Client MIME/size checks are only early feedback.
- Server code downloads and validates actual bytes before finalization/dispatch.
- Object paths are organization/post constrained and replacements are immutable.
- The worker rejects a media path outside the claimed organization prefix.

## Delivery Worker Algorithm

For each bounded invocation:

1. Reconcile expired claims.
2. Return expired pre-dispatch claims to retryable scheduled work.
3. Mark expired post-dispatch claims as terminal ambiguous failures.
4. Materialize due destinations exactly once and claim a bounded batch.
5. Download private media.
6. Classify download failure as retryable pre-submit.
7. Reject empty, oversized, or non-JPEG bytes as terminal pre-submit.
8. Reserve the database-backed session send slot.
9. Defer the claim when the slot is unavailable.
10. Persist dispatch start before calling WAHA.
11. Send the image and caption through the adapter.
12. Require a non-empty provider message ID.
13. Record `submitted` using the current claim token.
14. Classify every error after dispatch start as ambiguous post-dispatch.

The worker processes a batch serially. Claim and outcome mutations are fenced by
delivery ID plus current claim token. The default maximum attempt policy is 3,
with exponential pre-submit backoff beginning at 30 seconds and capped at 15
minutes.

### Aggregate operator status

- no deliveries or all `scheduled`: Scheduled;
- any claimed/incomplete mix without failure: Sending;
- all submitted/delivered: Sent;
- any failed: Attention required.

When all destination deliveries are submitted or delivered,
`record_delivery_submitted` locks and marks the parent post `sent`.

## WAHA Integration

### Proven current behavior

- GOWS is the working engine in this environment.
- WEBJS authentication was blocked by corporate browser isolation.
- Host-facing local endpoint is `http://127.0.0.1:8888`.
- Container-internal endpoint is `http://waha:3000`.
- A recreated/stopped session may require an explicit start.
- Phone-number pairing worked; custom device naming broke pairing.
- GOWS group fields differ from WEBJS documentation.
- Group identities are opaque provider data and must never be constructed from names.
- Frequent group refreshes may trigger provider rate limiting.

### Current limitation

Current web/worker configuration still defaults to the global session name
`default`. The Step 7 connection work must introduce an opaque session reference
per organization and route every discovery/send/status operation through it.

### Planned self-service boundary

- QR primary, pairing-code fallback.
- Pairing data and entered phone number remain transient and unlogged.
- Versioned owner policy acceptance.
- Browser receives sanitized status and opaque discovery tokens, never JIDs.
- Permanent disconnect deletes live session state and writes a tombstone against
  restoring retained backups.

## Deployment Topology

[deploy/compose.yaml](deploy/compose.yaml) defines four services:

| Service | Public exposure | Networks | State |
|---|---|---|---|
| Caddy | TCP 80/443 and UDP 443 | public | Caddy data/config volumes |
| Web | none; exposed internally on 3000 | public + private | stateless |
| Worker | none | private + egress | stateless |
| WAHA | none; exposed internally on 3000 | private + egress | persistent session volume |

The `private` network is internal. The worker bridges private WAHA access and
outbound Supabase access. Caddy waits for the web health check. Container logs
are bounded to three 10 MB files per service.

Current hosting state:

- `popapost.com` is registered through Cloudflare and DNSSEC is enabled.
- `staging.popapost.com` and `app.popapost.com` are allocated but intentionally
  have no records until real origins exist.
- No hosted staging or production host has been proven.
- The August 28 local snapshot had Docker Desktop stopped and zero delivery workers.

Always re-check runtime state; do not treat a snapshot as a live guarantee.

## Environment Boundaries

### Browser-visible web values

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### Server-only web values

- `WAHA_BASE_URL`
- `WAHA_API_KEY`
- `WAHA_SESSION` (current compatibility setting)

The current web code falls back to `http://127.0.0.1:8888` when
`WAHA_BASE_URL` is absent. That fallback is development-only and cannot reach
WAHA from inside the web container. Every Compose deployment must explicitly
set `WAHA_BASE_URL=http://waha:3000` in the web environment.

### Worker-only values

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `WAHA_BASE_URL`
- `WAHA_API_KEY`
- `WAHA_SESSION`
- `DELIVERY_WORKER_ID`
- `DELIVERY_BATCH_SIZE` (1-25)
- `DELIVERY_POLL_INTERVAL_SECONDS` (5-300)

Real deployment env files are ignored and excluded from Docker build context.
Never put elevated Supabase credentials in `apps/web/.env.local`, a
`NEXT_PUBLIC_*` variable, a tracked example, browser tools, chat, or logs.

## Commands

### Install and develop

```powershell
pnpm install
pnpm dev
```

The web defaults to port 3000. Probe the port first; do not run two development
servers from the same app because they share `.next-dev`.

### Tests and static validation

```powershell
pnpm --filter @popapost/core test
pnpm --filter @popapost/adapter-whatsapp test
pnpm --filter @popapost/delivery-worker test
pnpm type-check
pnpm build
```

The root has no `test` script. `@popapost/web` has no unit-test harness. Use its
type-check, production build, and behavior-scoped browser validation.

The root `lint` task exists, but the web package still uses `next lint`; verify
tool compatibility before treating it as a reliable gate.

### Local Supabase next step

Docker Desktop must be running first. The expected setup is:

```powershell
npx supabase init
npx supabase start
npx supabase db reset
```

Use `npx supabase`, not `pnpm exec supabase`; the CLI is not a workspace dependency.

### Worker

```powershell
pnpm --filter @popapost/delivery-worker run:once
pnpm --filter @popapost/delivery-worker run:continuous
```

Do not run either command casually. Starting the worker can submit overdue
eligible work. First verify target/content, UTC time, one worker boundary, WAHA
readiness, and the absence of competing cron/worker processes.

## Verification Evidence

The August 28 handoff check ran the current test suite and passed 79 tests. The
last full implementation gate also passed all five package type-checks, a
production build, editor diagnostics, Docker image builds, Compose
normalization, authenticated desktop/mobile browser checks, and secret scans.

Proofs include:

- one controlled image/caption submission to an existing consented group;
- two scheduled timer submissions without duplicates;
- fake-WAHA worker lifecycle;
- a real worker/provider acceptance;
- a later worker invocation that did not resend accepted work;
- one July 29 scheduled pilot to two approved groups;
- responsive Calendar/Agenda and Posts workflows at 390px and 1440px.

Re-run the relevant gate after changes. Historical success is not evidence for a
new revision.

## Known Technical Debt And Gaps

- Owner-only self-service connection is not implemented.
- Local Supabase config/reset proof is missing.
- Existing channel/post code still contains historical owner/admin role checks.
- Team/capability migration is intentionally deferred.
- Current channel sync persists full discovered inventory; Step 7D replaces it.
- Current worker sends overdue eligible work when it starts; outage holds are missing.
- Connection monitoring, readiness checks, holds, recovery, and alerts are missing.
- `WAHA_SESSION=default` assumptions remain.
- No web test harness exists.
- Query-plan evidence is unavailable through linked PostgREST and remains a
  staging database task.
- Provider delivery confirmation beyond acceptance is not implemented.
- Hosted deployment, external port scan, backup restore, reboot, and no-resend
  proofs remain.
- One owner creates a single-person incident-recovery dependency.

## Next Technical Slice

1. Start Docker Desktop.
2. Initialize local Supabase config and prove all migrations reset twice.
3. Add a forward-only migration for owner-only connection/session records and
   owner authorization helpers.
4. Add domain types/validation in `@popapost/core` only where reusable.
5. Extend the WAHA adapter with sanitized lifecycle/status/QR/pairing operations.
6. Add server orchestration and thin actions in `apps/web`.
7. Test cross-organization and non-owner denial directly at RPC/server boundaries.
8. Keep pairing payloads, phone data, account identity, and API keys transient.
9. Update progress, operations, and deployment docs with actual evidence.

## Technical Source Precedence

When sources disagree:

1. Current runtime and authoritative persisted state.
2. Current code plus the complete ordered migration chain.
3. [docs/PROGRESS.md](docs/PROGRESS.md).
4. Current implementation plans and runbooks.
5. Historical research and completed-step plans.

See [start-here.md](start-here.md) for the full agent workflow and
[everything-about-this.md](everything-about-this.md) for product history.
