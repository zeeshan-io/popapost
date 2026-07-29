# Step 6 - Schedule and MVP Launch Plan

> Status: Implemented locally through production packaging; owner-controlled deployment gates remain
> Planning date: July 28, 2026
> Owners: PopaPost engineering and product owner
> Governing guidance: `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`
> Prerequisite: Steps 1-5 are functionally complete; local continuous delivery is proven but remains tied to the current machine and terminal

## Goal

Ship a small, reliable WhatsApp scheduling MVP on a real HTTPS domain. An
authenticated operator must be able to select approved groups, create or edit
a future post, understand the upcoming schedule in the organization timezone,
and have the post sent without VS Code or a developer laptop remaining open.

The launch target is one beta organization and one self-hosted WAHA session.
Multi-platform adapters, recurrence, drag-and-drop scheduling, and recipient
delivery/read analytics are not launch requirements.

## Recommended Order

1. Establish private source control and a known-good baseline.
2. Implement bounded, read-only Schedule Calendar and Agenda views.
3. Prepare the domain and hosting account in parallel with Schedule work.
4. Deploy the web app, delivery worker, and WAHA on one private Docker network.
5. Complete one controlled production schedule, restart, and recovery proof.
6. Invite the first beta operator only after the runbook and rollback path pass.
7. Add authenticated WAHA acknowledgments after MVP launch unless beta feedback
   makes recipient/device confirmation a launch requirement.

This order keeps the implemented month calendar read-only and defers rich
calendar mutations until the delivery process survives a terminal, process,
or machine restart.

## Definition of Shipped

The WhatsApp MVP is ready for a beta operator when all of the following are
true:

- The application is served from the production domain over HTTPS.
- Supabase Auth redirects and password-reset links use the production domain.
- WAHA is not reachable from the public internet.
- The web app can synchronize groups through the private WAHA network boundary.
- The worker starts automatically after host restart and continuously polls.
- An operator can create, edit, list, and inspect upcoming scheduled posts.
- A controlled post scheduled two minutes ahead is submitted once within the
  expected polling tolerance.
- Restarting the worker and rebooting the host do not create a duplicate send.
- The operator sees Scheduled, Sending, Sent, or Attention required without
  receiving provider identifiers or raw provider errors.
- Logs, browser payloads, source control, and documentation contain no secrets,
  destination identifiers, phone numbers, captions, or signed media URLs.
- Deployment, rollback, WAHA recovery, and worker recovery are documented and
  executable by someone other than the original implementer.

## Principles Applied

### UI development

- `DESIGN.md` remains the visual source of truth. Use semantic Tailwind tokens,
  shared `@popapost/ui` primitives, flat bordered surfaces, and no hardcoded
  colors, gradients, or card shadows.
- Schedule composition and domain-aware presentation stay in `apps/web`.
  Generic primitives enter `packages/ui` only when a second real use proves a
  reusable API.
- Define loading, populated, empty month, query error, out-of-range, and capped
  result states before declaring the page complete.
- Build mobile-first, preserve 44 px touch targets below 768 px, and validate at
  390 px and desktop widths.
- Time and status must remain textual and semantic. Color is supporting
  information, never the only signal.

### Backend development

- Next.js owns authentication, request context, and server-side query
  composition. Pure month/time boundaries and schedule grouping belong in
  `@popapost/core` only when they are framework-independent.
- Use the authenticated Supabase server client for Schedule reads. RLS remains
  active, and every query also filters the resolved `org_id` explicitly.
- Select only the fields needed for the agenda. Never expose Storage paths,
  submission keys, WAHA destination identifiers, provider message IDs, or raw
  runtime failures.
- Delivery transitions remain database-fenced and worker-owned. The Schedule
  page does not create, claim, retry, cancel, or mark a delivery.
- WAHA calls remain in `@popapost/adapter-whatsapp`; the browser never calls
  WAHA and never receives its API key.
- Service-role credentials belong only to the delivery worker. The production
  web container must not receive them.

### Supabase

- Use organization-local time only for display and range selection. Persisted
  and queried instants remain UTC `TIMESTAMPTZ` values.
- Derive a local month as a half-open UTC range: `[monthStart, nextMonthStart)`.
  This prevents end-of-month and daylight-saving boundary errors.
- Do not add a migration speculatively. Inspect the current query plan with a
  realistic organization/month range first; add an `(org_id, scheduled_at)`
  index only if the evidence justifies it.
- If a migration is required, create it with the Supabase CLI, review tenancy
  and privileges, apply locally, verify, deploy remotely, and record each state
  separately.

## Scope Decisions for Schedule

### Included in the MVP

- `/dashboard/schedule` as server-rendered monthly Calendar and Agenda views.
- Strictly validated `month`, `view`, and current-month `day` URL state.
- Previous month, Today, and Next month navigation.
- Organization timezone shown near the agenda heading.
- A stable six-week month grid with compact mobile counts, capped desktop
  summaries, keyboard navigation, and a selected-day agenda.
- Entries grouped by organization-local date and ordered by instant.
- Safe post title/caption excerpt, local time, approved group names, destination
  count, and derived operator status.
- An Edit link only when the existing authoritative edit rules say the post is
  still editable; the database RPC remains the final race-safe guard.
- Create Post as the primary empty-state action.
- Bounded reads with an exact count and an explicit capped-results state rather
  than silent truncation.

The initial bound is 200 destination rows per month. Read them in
`scheduled_at ASC, id ASC` order with an exact count, then load referenced posts,
channels, and deliveries in one bounded query per table. Group returned rows by
post and schedule instant for presentation. If the month contains more than 200
destinations, show that the agenda is partial; do not claim a complete
post-level destination count for a group cut by the boundary. Pagination or a
dedicated read RPC is a measured follow-up, not implicit unbounded work.

### Explicitly deferred

- Drag-and-drop rescheduling.
- Recurring schedules.
- Week/day calendar layouts and a third-party calendar dependency.
- Inline cancellation, manual force-send, or bulk operations.
- Private image thumbnails or signed media URLs.
- Realtime subscriptions; navigation refresh is sufficient for the beta MVP.
- Recipient read/delivery analytics.

The read-only Calendar and Agenda answer what is going out, when, where, and in
what state without introducing mutation risk into the launch path.

## Target Schedule Read Path

```text
/dashboard/schedule?month=YYYY-MM
  -> resolve authenticated user, organization, role, and timezone
  -> validate month and derive UTC start/end in @popapost/core
  -> query bounded post_channels in range with explicit org_id
  -> query referenced posts, channels, and deliveries by bounded IDs
  -> derive per-post status with existing delivery aggregate helper
  -> group and format entries in the server presentation layer
  -> render semantic agenda, navigation, states, and safe edit links
```

Use explicit ID-scoped queries rather than embedded PostgREST relationships.
The schema now has multiple foreign-key paths, and prior proofs showed that
unqualified embedded relationships can become ambiguous.

The destination query uses `.gte("scheduled_at", start)` and
`.lt("scheduled_at", end)`, never an inclusive end. Previous, Today, and Next
links each emit one validated `month=YYYY-MM` value so navigation cannot drop or
carry malformed state.

## Implementation Sub-steps

### 6A - Source-control and baseline gate

**Implementation**

- Initialize Git and connect the existing private repository before changing
  launch-critical code.
- Review `.gitignore`; exclude `.env*`, Supabase local artifacts, Next.js build
  output, logs, WAHA state, test media, and generated credentials.
- Scan tracked candidates for keys, tokens, phone numbers, provider identifiers,
  and private media before the first push.
- Tag or otherwise record the current known-good baseline after the full test,
  type-check, and production-build gates pass.
- Update the stale root `README.md` so it describes the actual application,
  package layout, and safe local entry points.

**Review and validation**

- No secret or private test artifact is staged.
- The baseline reproduces 58 passing tests, all package type-checks, and the
  production web build.
- The repository can be cloned into a clean directory and installed with the
  pinned pnpm version and lockfile.

**Exit condition**

- There is a private remote, a reviewable baseline commit, and a rollback point.

### 6B - Schedule contract and query evidence

**Implementation**

- Lock the visible fields, status meanings, month URL contract, result cap, and
  empty/error behavior before adding UI.
- Add pure month parsing and timezone boundary helpers to `@popapost/core` if
  the existing Temporal helpers cannot express the contract cleanly.
- Add tests for invalid month values, leap year, year transition, DST boundary,
  half-open range behavior, and input immutability.
- Run an authenticated aggregate baseline and inspect the database query plan
  for the organization/month filter without printing content or identifiers.
- Lock the initial query shape to one capped `post_channels` range read followed
  by one ID-bounded read each for posts, channels, and deliveries. Per-entry
  queries are forbidden.

**Review and validation**

- No locale, React, Next.js, Supabase, or WAHA import enters core.
- The query uses explicit `org_id`, UTC range bounds, deterministic ordering,
  and a hard cap with visible overflow handling.
- Existing indexes are retained unless query-plan evidence demonstrates a need
  for the composite schedule index.
- The current partial index on `scheduled_at` can support the range before
  filtering by organization; it does not by itself prove either an acceptable
  plan or a full-table scan. If realistic `EXPLAIN (ANALYZE, BUFFERS)` evidence
  shows unacceptable row filtering or cost, add a partial
  `(org_id, scheduled_at, id)` index in one ordered migration and verify the
  improved plan before Step 6C.

**Exit condition**

- The read contract and query plan are documented, domain tests pass, and any
  required migration is deployed and verified before UI implementation.

### 6C - Secure Schedule read model

**Implementation**

- Add a server-only Schedule query module under `apps/web/src/lib/schedule/`.
- Resolve the current organization and timezone through the established
  authenticated context rather than accepting tenancy from the browser.
- Fetch bounded destination rows first, then only referenced post, selected
  channel-name, and delivery-status rows.
- Derive status through `summarizeDeliveryAggregate`; missing delivery rows are
  Scheduled, current claims are Sending, all accepted destinations are Sent,
  and failures are Attention required.
- Derive `canEdit` from the same conditions used by the Posts surface while
  preserving the edit RPC as the authoritative concurrency check.
- Return safe operator errors and log only bounded internal classifications.

**Review and validation**

- Query count is bounded and contains no per-entry N+1 reads.
- Cross-organization reads return zero under RLS and explicit filters.
- The presentation model contains no media path, external destination ID,
  service-role key, provider message ID, creator identity, or runtime error.
- Schedule and Posts status semantics agree for the same database rows.

**Exit condition**

- Web type-check passes and focused read-model evidence covers populated,
  empty, capped, invalid-month, and query-failure outcomes.

### 6D - Schedule agenda UI

**Implementation**

- Replace the placeholder with a force-dynamic server page and page-local
  Suspense boundary.
- Add URL-based month navigation, timezone context, grouped date sections,
  compact entries, status badges, safe Edit links, and Create Post action.
- Reuse the current post status badge or extract a genuinely shared
  app-specific status presentation without creating duplicate token mappings.
- Add loading skeleton, empty month, load error, and capped-results states.
- Keep the desktop surface dense and scannable; collapse each agenda entry into
  a stable stacked layout on mobile rather than using horizontal overflow.

**Review and validation**

- Review against `DESIGN.md`: semantic tokens, no raw gray utilities, no
  gradients, no card shadows, no nested cards, and correct type scale.
- Accessibility tree has one page heading, real navigation links, date headings,
  `<time>` values, textual statuses, visible focus, and no color-only meaning.
- Authenticated browser coverage passes at 390 px and 1440 px with no document
  overflow, text overlap, stale navigation state, or dead action.
- A production build can complete without corrupting the active development
  output, and the post-build authenticated reload remains styled.

**Exit condition**

- An operator can understand and navigate the real upcoming schedule from
  mobile and desktop without a database or provider identifier being exposed.

### 6E - Production packaging and private topology

**Recommended MVP topology**

```text
Internet
  -> Cloudflare DNS
  -> Caddy HTTPS reverse proxy (public 80/443 only)
  -> Next.js web container

Private Docker network
  -> Next.js web -> WAHA (group synchronization)
  -> delivery worker -> Supabase + WAHA (scheduled sends)
  -> WAHA -> persistent encrypted host volume

Managed Supabase
  -> Auth, Postgres, RLS, private Storage
```

Use one modest VPS for the beta MVP. Co-locating web, worker, and WAHA is the
fastest topology that keeps WAHA private while allowing both server-side group
sync and delivery processing to reach it. Split these services only when load,
availability, or tenant isolation requires it.

**Implementation**

- Add production packaging for the Next.js app and delivery worker using pinned
  lockfile installs and non-root containers where supported.
- Run `next build`/`next start` for web. Do not assume the development `tsx`
  worker entry point is a production artifact: compile it to JavaScript or
  deliberately make every runtime dependency available in its production
  image.
- Add Docker Compose services for Caddy, web, worker, and WAHA with private
  service discovery, health checks, persistent WAHA state, bounded logs, and
  `restart: unless-stopped` or an equivalent supervisor policy.
- Give the worker a dedicated `sb_secret_...` value through
  `SUPABASE_SECRET_KEY`; do not install the legacy JWT-based `service_role` key
  or give either elevated key to web/proxy containers. Give WAHA credentials
  only to server-side web and worker processes that require them.
- Expose only SSH and HTTP/HTTPS at the host firewall. Keep WAHA API/dashboard
  ports private and use an SSH tunnel or private VPN for maintenance.
- Add a minimal web health endpoint that proves process readiness without
  returning environment, tenant, database, or provider details.
- Add a WAHA readiness check that requires the named session to be `WORKING`.
  Starting an existing persisted session may be automated; creating/re-pairing
  a session must remain an explicit operator action.
- Make the production ownership boundary explicit: the continuous delivery
  worker alone polls, reconciles, materializes, and claims due work. No hosted
  Edge Function or `pg_cron` job calls WAHA or competes as a second scheduler.
  Before cutover, inventory remote cron jobs/functions and record that no stale
  delivery trigger is active.
- Use `GET /api/health` as a process-liveness contract returning only
  `{"status":"ok"}` with HTTP 200. Database, tenant, environment, and WAHA
  diagnostics belong in authenticated operational checks, not this public
  endpoint.
- Keep separate root-owned, mode-600 runtime environment files for web and
  worker (or an equivalent secret manager). The web environment may receive
  the public Supabase URL/anon key and server-only WAHA settings needed for
  group sync; only the worker environment receives `SUPABASE_SECRET_KEY`.
  Caddy receives neither.
- Mark the channel synchronization module server-only and verify production
  client assets contain neither the WAHA key nor service-role key.

**Review and validation**

- Container images contain no `.env` file or build-time secret.
- Image history, Compose configuration, container environment-key names, and
  generated client assets prove the service-role key is absent from web/Caddy
  and all WAHA secrets are absent from browser assets. Validation commands must
  compare securely without printing secret values.
- Service logs contain no API key, JID, phone number, caption, signed URL, or
  provider response body.
- WAHA has no public listener, and an external port scan sees only intended
  services.
- Web and worker can reach WAHA only through the private service name.
- Worker process failure causes a restart; WAHA-unavailable periods do not turn
  ambiguous or submitted work into automatic retries.
- The web container can reach WAHA for authorized group synchronization, the
  worker can reach WAHA for delivery, and an external host cannot reach the
  WAHA API or dashboard.

**Exit condition**

- The complete stack runs on a clean staging VPS and survives service restarts.

### 6F - Domain, TLS, and authentication cutover

Domain purchase can proceed in parallel with 6B-6D. Use an organization-owned
registrar account with MFA, renewal enabled, and recovery access documented.
Do not claim a domain is available until the registrar confirms it.

**Implementation**

- Point the selected application hostname to the VPS through Cloudflare DNS.
- Terminate TLS in Caddy and redirect HTTP to HTTPS.
- Configure Supabase Site URL, allowed redirect URLs, OAuth callbacks if used,
  and password-reset links for the production origin.
- Set production environment variables in the host secret mechanism, not in
  source control or Compose YAML.
- Keep the root domain behavior simple for MVP: serve the app directly or
  redirect to the authenticated app hostname. A marketing site is deferred.

**Review and validation**

- Sign-in, sign-out, expired-session handling, callback, and password reset work
  from the production hostname.
- Cookies are secure in HTTPS operation and no development origin is required
  for a production flow.
- TLS renews automatically and the domain account has documented ownership and
  recovery responsibility.

**Exit condition**

- The authenticated app is usable end to end on its permanent HTTPS origin.

### 6G - Production scheduling and recovery proof

**Implementation and evidence**

1. Stop the local continuous worker before enabling the production worker.
2. Confirm the production worker is the only intended active worker boundary.
3. Confirm WAHA is `WORKING`, the approved group remains selected, and the
   private media bucket remains private.
4. Create one clearly marked post for a consenting group two minutes ahead.
5. Prove no delivery exists before due time.
6. Record aggregate-only poll, claim, dispatch, and acceptance timestamps.
7. Prove one logical delivery, attempt 1, released claim, no failure, and one
   operator-visible Sent result.
8. Restart the worker and prove the submitted delivery is not resent.
9. Reboot the host, confirm WAHA session readiness and automatic worker recovery,
   then schedule one final controlled test only if the first reboot proof cannot
   be completed without another send.
10. Exercise one safe pre-dispatch outage and prove recovery without dispatching
    duplicate content.

The recovery proof must use the normal worker order: reconcile expired claims,
then claim due work. Capture aggregate state before reconciliation and after
claiming; do not mutate runtime rows through an ad hoc proof path.

**Review and validation**

- Do not run evidence-critical terminal commands in parallel.
- Require visible output for every assertion; blank output is not evidence.
- Never resend an already submitted or ambiguous delivery for testing.
- Browser validation covers Schedule, Posts/Sent, Channels, Create, and Edit at
  mobile and desktop widths.
- Full tests, all package type-checks, production builds, migration-history
  comparison, health checks, and external HTTPS checks pass.

**Exit condition**

- The system sends at the scheduled time without a developer session and
  recovers from worker and host restart without duplicate submission.

### 6H - Beta launch and operations closeout

**Implementation**

- Add external uptime monitoring for HTTPS and alerting for worker silence,
  `delivery_worker_failed`, non-zero failed outcomes, and reconciled ambiguous
  outcomes.
- Verify Supabase backup/restore capability and back up the WAHA session volume
  using an encrypted, access-controlled mechanism.
- Complete deployment, rollback, WAHA recovery, worker recovery, and incident
  runbooks.
- Record one named operator for domain, Supabase, VPS, and WhatsApp session
  recovery ownership.
- Invite one beta organization, observe the first real schedules, and defer
  additional tenants until operational evidence is stable.

For beta, alert when HTTPS fails twice consecutively, when no
`delivery_worker_completed` event appears for two minutes, or immediately when
`delivery_worker_failed`, a failed outcome, or an ambiguous reconciliation is
observed. Alert delivery must reach the named operator outside the affected VPS.

**Exit condition**

- A beta operator can use the product without engineering intervention for the
  normal create/schedule/send/status workflow, and engineering can recover the
  system from documented procedures.

## Delivery Acknowledgments After MVP

WAHA HTTP acceptance remains internal delivery state `submitted`; it is not
recipient/device proof. The existing operator label `Sent` means WAHA accepted
every destination. Do not populate `delivered_at` from the send response.

The first post-MVP reliability increment is authenticated `message.ack`
ingestion:

- expose a server-only webhook on the private network or an authenticated public
  route only when WAHA requires it;
- verify HMAC before parsing or mutating state;
- map documented ACK values monotonically and idempotently;
- retain `submitted` for server acceptance and move to `delivered` only on the
  agreed device acknowledgment;
- reject replay, stale, cross-organization, malformed, and out-of-order events;
- never log the provider message ID or webhook body.

This work can follow beta launch because conservative no-resend behavior and
truthful internal state are already in place. It becomes a launch blocker only
if the product promise changes from provider submission to confirmed device
delivery.

## Primary Risks and Implementation Cautions

### Scheduling and UI

- Never derive UTC month bounds with string slicing or fixed offsets. Use
  Temporal with the organization timezone and a half-open interval.
- Never infer Sent from wall-clock time. Reuse delivery aggregates and persisted
  parent status.
- Keep edit-vs-materialization safety in the database lock/RPC. Hiding Edit in
  the UI is convenience, not authorization or concurrency control.
- Do not silently truncate a busy month. Show the cap and a safe next action.
- Do not introduce recurrence or drag-and-drop while the read-only agenda is on
  the launch critical path.

### Tenancy, privacy, and secrets

- Every service-role query must include and verify `org_id`; service role bypasses
  RLS and therefore increases, rather than removes, the need for explicit checks.
- Group names may be shown to authorized operators; provider destination IDs may
  not be serialized to the browser or documentation.
- Keep Supabase service role out of the web container. Keep WAHA credentials out
  of client bundles, browser-visible environment variables, health responses,
  logs, Compose files, and source control.
- Keep private Storage private. Schedule does not need thumbnails.

### Delivery correctness

- Stop the laptop worker before production cutover. Multiple workers are
  database-coordinated, but an unintended local worker could win a production
  claim and route delivery through the wrong operational boundary.
- Never retry `submitted` or ambiguous post-dispatch work.
- Preserve the shared three-second WAHA slot across all workers.
- Treat provider HTTP acceptance as `submitted`; only authenticated documented
  acknowledgment may produce `delivered`.
- Do not guess provider routes or response fields. Validate observed GOWS
  contracts through the adapter.

### Hosting and operations

- Do not expose WAHA publicly for convenience. Use the private Docker network
  and an authenticated maintenance tunnel.
- A healthy container is not necessarily a healthy WhatsApp session. Monitor
  both process health and WAHA `WORKING` state.
- Persistent WAHA state still needs an explicit restore and re-pairing runbook.
- Use bounded log retention so media/provider failures cannot exhaust the host.
- Test restart and reboot before beta launch, not after the first outage.
- Keep deploy and rollback image versions immutable. Database migrations remain
  forward-only and must be compatible with the previous application version
  during cutover where practical.

## Documentation Protocol

Keep documentation lightweight but mandatory:

### `docs/PROGRESS.md` - current truth

Before each sub-step, mark it In progress and state the exact intended scope.
After implementation and review, append one concise block with:

- **Status:** Not started, In progress, Blocked, or Complete.
- **Implemented:** files, migrations, configuration, and explicit exclusions.
- **Reviewed:** correctness, tenancy, security, privacy, concurrency,
  accessibility, responsive behavior, and operational findings.
- **Validated:** exact test counts, type-check/build result, migration state,
  browser widths, and aggregate runtime evidence.
- **Incidents:** symptom, root cause, repair, and prevention.
- **Known limitations:** accepted risk, owner, and follow-up.
- **Next action:** one exact executable next step.

### Decision records - choices that are expensive to reverse

Create short records under `docs/decisions/` for:

- the single-VPS/private-Docker-network production topology;
- the meaning of Sent versus submitted/delivered;
- the Schedule agenda scope and deferred calendar mutations.

Each record should contain context, decision, alternatives considered,
consequences, date, and status. Do not use decision records for routine progress.

### Operational runbooks - procedures that must work under pressure

Create or update:

- `docs/DEPLOYMENT.md` for prerequisites, configuration names, deploy, smoke
  test, rollback, and migration order. It must include immutable image/version
  selection, remote migration-history verification, service-role separation,
  and the command sequence for returning to the previous application image;
- `docs/OPERATIONS.md` for health checks, worker silence, WAHA reconnect,
  ambiguous delivery handling, backups, and host reboot recovery. Every incident
  section must state the symptom, safe checks, recovery command, no-resend guard,
  escalation condition, and evidence to record after recovery.

Use environment-variable names but never values. Commands must avoid printing
secrets or provider identifiers.

### Repository memory - durable lessons only

Update `/memories/repo/local-development.md` only after an unexpected behavior
produces a reusable prevention rule. Ordinary progress belongs in
`docs/PROGRESS.md`. Never store secrets, captions, phone numbers, destination
identifiers, signed URLs, or webhook bodies in memory.

### Root README - onboarding truth

Update `README.md` at the source-control baseline and again at launch. It should
briefly explain the product, architecture, prerequisites, safe local commands,
documentation map, and where deployment/operations instructions live. It must
not become a duplicate progress log.

## Review Cadence

Every implementation sub-step follows the same gate:

1. Record the sub-step as In progress.
2. Make the smallest owning change.
3. Run the narrowest behavior test immediately.
4. Conduct a focused code review for that sub-step.
5. Fix review findings and rerun the focused test.
6. Run the broader package/type/build/browser gate appropriate to the risk.
7. Record evidence, incidents, limitations, and one next action.

Do not combine implementation, deployment, and runtime verification into one
claim. Record them as separate states so a created file is never mistaken for a
working production capability.

## Fast-MVP Estimate

Assuming domain/VPS access is available and WAHA pairs normally:

| Work | Focused engineering time | Launch gate |
|---|---:|---|
| Source control and baseline | 0.5 day | Required before more launch-critical code |
| Schedule contract, read model, and agenda | 1-1.5 days | Required |
| Production packaging and staging deployment | 1-1.5 days | Required |
| Domain/auth cutover and recovery proof | 0.5-1 day | Required |
| Runbooks and beta closeout | 0.5 day | Required |
| WAHA acknowledgment ingestion | 1-1.5 days | Post-MVP unless product promise changes |

The realistic target is approximately four focused engineering days for a
single-organization beta, plus external delay for domain DNS, VPS provisioning,
and WhatsApp pairing. The estimate assumes no rich calendar, recurrence,
multi-region availability, or multi-platform delivery is added to the MVP.

## Exact Next Action

Provision the organization-owned domain and clean VPS, restore access to the
private GitHub repository, and execute `docs/DEPLOYMENT.md`. Before beta access,
capture staging query-plan evidence, domain/TLS/Auth checks, private WAHA
readiness, one controlled two-minute production send, and worker/host restart
proof without resending submitted or ambiguous work.