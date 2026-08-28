# PopaPost Implementation Progress

> Single source of truth for implementation status. Update after each sub-step, review, migration, build, and runtime verification.

**Last updated:** August 28, 2026
**Current phase:** Step 7A complete; Step 7C preparation
**Current focus:** Establish isolated local Supabase migration testing, then implement owner-only self-service WhatsApp connection safety without touching pilot data

## Phase 1 Plan

| Step | Scope | Implementation | Build/type-check | Runtime verification |
|---|---|---|---|---|
| 1 | Organization onboarding | Complete | Passed | Passed |
| 2 | WhatsApp Channels discovery and sync | Complete | Passed | Passed |
| 3 | Create Post flow | Complete | Passed | Passed |
| 4 | Posts list and post states | Complete | Passed | Passed |
| 4E | Edit scheduled posts before delivery starts | Complete | Passed | Passed |
| 5 | WhatsApp delivery orchestration and scheduling worker | Complete locally | Core/adapter/worker/web checks passed | Fake end-to-end and controlled real timing proof passed |
| 6 | Schedule view and MVP launch | In progress | Schedule and production images pass | Local runtime passed; domain/VPS production proof blocked externally |
| 7 | Owner-only self-service WhatsApp and outage safety | Planned and approved | Not started | Required before first production beta send |

## Completed

### Foundation

- Next.js App Router application in a pnpm/Turborepo monorepo.
- Supabase browser, server, and middleware clients.
- Email/password authentication, password reset, protected dashboard routes.
- Organization-scoped schema with RLS and `org_id` tenancy.
- Verdant design tokens and UI rules documented in `DESIGN.md`.
- WAHA GOWS delivery and local scheduling proofs completed.

### Step 1 — Organization onboarding

- Atomic `create_organization` RPC creates an organization and owner membership.
- Onboarding form, authentication guard, membership guard, and dashboard redirect.
- Fixed recursive membership RLS policies using security-definer helper functions.
- Browser-tested organization creation and dashboard access.

### Step 2 — Channels

#### A. Database reconciliation

- Added unique channel identity on `(org_id, platform, external_id)`.
- Added authorized, security-invoker `sync_whatsapp_channels` RPC.
- Sync atomically marks stale WhatsApp groups inactive and upserts discovered groups.
- Review: organization authorization is explicit; RLS remains active; repeated syncs cannot create duplicate identities.

#### B. Server orchestration

- Authenticates the current user and requires an owner/admin membership.
- Reads WAHA configuration only on the server.
- Delegates group discovery and normalization to `@popapost/adapter-whatsapp`.
- Delegates atomic persistence to the Supabase RPC.
- Review: WAHA calls remain outside browser code; errors are mapped to safe operator messages.

#### C. Thin server action

- Server action delegates to orchestration and revalidates the Channels route after success.
- Review: Next.js transport logic remains thin and contains no WAHA/domain implementation.

#### D. Channels UI

- Added loading, error, empty, pending, success, active, and unavailable states.
- Added responsive channel list and disabled pending button state using semantic design tokens.
- Review: no hardcoded JSX colors, card shadows, or browser-side secrets.

#### E. Validation evidence

- Adapter type-check passed after adding DOM libraries required by native `fetch`.
- Production web build passed.
- Empty state rendered correctly in the browser.
- First live WAHA sync completed and saved 114 groups.
- A second sync returned HTTP 200 and retained 114 unique groups with no duplicates.
- After laptop recovery, Docker and the persisted WAHA `default` session returned to `WORKING`.
- Hardened the adapter to validate/deduplicate group identities, derive participant counts from GOWS `Participants` when `ParticipantCount` is zero, and retain valid groups with blank names using a stable fallback.
- Hardened the RPC with boundary validation and duplicate input reconciliation in migration `20260727144322_harden_whatsapp_channel_sync.sql`.
- Removed raw WhatsApp destination identifiers from the normal Channels UI.
- Direct adapter runtime check: 115 groups, 115 unique identities, 115 groups with non-zero participant counts, one fallback name.
- Authorized owner RPC check: 115 inputs reconciled successfully.
- Persisted final state: 115 saved, 115 active, 115 unique, zero duplicate identities, and 115 non-zero participant counts.
- Final adapter type-check and production web build passed.
- Fixed deterministic freshness after sync: the Channels route is force-dynamic with no revalidation cache, the server action invalidates the route, and the client refreshes after every successful action.
- Fixed development asset corruption by separating `next dev` output (`.next-dev`) from production build output (`.next`). This prevents validation builds from replacing a running dev server's chunks and CSS.
- Browser regression passed: an in-app sync returned HTTP 200, refreshed the mounted page to current counts, and restored Unicode group names through the real adapter.
- Concurrency regression passed: a production build completed while development remained active; the next reload retained all CSS/chunks and returned HTTP 200. Both `.next-dev` and `.next` remained present independently.
- Participant labels now distinguish unavailable metadata and use correct singular/plural grammar.

#### F. Business-selected publishing channels

- Added `channels.is_selected` in migration `20260727153555_select_business_channels.sql`, separating private WAHA discovery inventory from organization-approved publishing destinations.
- Added the owner/admin-authorized `set_whatsapp_channel_selected` RPC; sync preserves existing selection state and removal does not delete provider discovery history.
- Added privacy migration `20260727155501_protect_discovered_channels.sql`: owners/admins may browse discovery inventory while members can read only selected channels.
- Verified all seven migrations are synchronized between local and remote Supabase migration history.
- Added shared shadcn-style Button, Input, Label, Textarea, Checkbox, Dialog, and Alert primitives in `@popapost/ui` with semantic design tokens.
- Added searchable Add Group dialog, selected-only main list, and reversible Remove flow. The Create Post plan now permits only active, selected WhatsApp channels.
- Moved WhatsApp-specific controls out of the platform-neutral page header. Add group is the single persistent WhatsApp card action; provider discovery refresh is a contextual maintenance action inside the Add Group dialog.
- Management controls are role-aware in the UI and remain protected by authorized RPCs. Channel reads are explicitly scoped to the resolved current organization.
- Fixed the dashboard mobile shell: desktop sidebar is hidden below 768 px and replaced with an accessible top bar/navigation dialog; channel content no longer compresses or overflows.
- Runtime validation passed at desktop and 390 px mobile widths with zero horizontal overflow. Search returned the expected single match, mobile navigation was keyboard-dismissable, contextual refresh synchronized 115 groups, and the selected publishing group persisted.

### Step 3 — Create Post

#### A. Shared publication domain

- Replaced stale Event/Schedule types with schema-aligned `Post`, `PostChannel`, `Channel`, `Delivery`, and status types.
- Added framework-independent publication constraints and validation for title, caption, unique channel IDs, JPEG MIME/size, timezone conversion, and future scheduling.
- Added deterministic Temporal-based timezone handling; invalid, skipped, and repeated DST wall times are rejected rather than silently shifted.
- Added JPEG magic-byte validation for server-side media verification.
- Review passed: no app-framework/provider imports in domain code, Unicode is preserved, and shared types match the ordered migration chain.
- Validation passed: 7 focused tests, `@popapost/core` type-check, and editor diagnostics.

#### B. Tenant integrity and private media workflow

- Applied `20260728015312_harden_post_tenancy.sql`: organization-scoped submission idempotency, composite post/channel tenant foreign keys, publication length/completeness checks, and tightened post/post-channel RLS.
- Applied `20260728015320_create_post_media_workflow.sql`: private `post-media` bucket, JPEG-only 6 MB limit, immutable organization/post object policies, idempotent `prepare_post_draft`, and atomic `finalize_post`.
- Review passed: users cannot spoof `created_by`, cross-org destinations fail at the database constraint, only active selected WhatsApp groups can be scheduled, and Step 3 creates no delivery rows or WAHA calls.
- Authenticated verification passed: draft preparation is idempotent, invalid organizations are rejected, finalization without media is rejected without partial rows, and private bucket limits match the domain contract. The disposable draft was removed.

#### C. Shared UI primitives

- Reused the shared shadcn-style Button, Input, Label, Textarea, Checkbox, Alert, and Dialog primitives established in Step 2F.
- No duplicate app-local primitives or new design-system rules were required.

#### D. Post orchestration and thin actions

- Added server-side current-user/organization/timezone resolution, repeated publication validation, and explicit selected-channel verification.
- Added idempotent draft preparation and short-lived signed private upload token creation; retries reuse immutable uploaded media rather than overwrite it.
- Added server-side private object download, JPEG signature/size validation, invalid-media cleanup, and atomic finalization.
- Added thin prepare/finalize Server Actions with targeted Posts/Create/Schedule revalidation.
- Memoized the browser Supabase client so interactive components do not create a new client per operation.
- Review passed: no trusted client tenancy fields, no service-role use, safe logs, no WAHA/delivery work, and retries preserve draft/finalization idempotency.
- `@popapost/web` type-check and editor diagnostics passed.

#### E. Create Post page and form

- Added the force-dynamic `/dashboard/posts/new` server page with organization timezone resolution, explicit selected-channel scoping, load failure handling, no-channel guidance, and one random submission key per fresh render.
- Added the accessible client form for optional title, required caption, private JPEG selection/preview, approved WhatsApp destinations, organization-local scheduling, review details, and staged prepare/upload/finalize feedback.
- Added matching loading skeleton and a dashboard Create Post entry point/scheduled-success notice; the actual Posts list remains Step 4 scope.
- Added complete client validation summaries, focus management, field-linked errors, immediate stale-error clearing, disabled double-submit states, and a fresh Create Another flow.
- Hardened media UX after browser review: the native picker remains hidden, and MIME/size are validated before preview because the browser picker `accept` hint can be bypassed. Domain, bucket, and server byte validation remain authoritative defense in depth.
- Review passed against `DESIGN.md`: semantic tokens, flat bordered cards, no gradients/raw gray utilities/card shadows, single-column form, responsive actions, and minimum 44 px mobile action targets.

#### F. End-to-end validation and closeout

- Authenticated browser happy path passed with a consenting JPEG, Unicode caption, one approved destination, and a future America/Toronto schedule. The success state rendered and Create Another returned a fresh blank form.
- Persistence assertions passed: one scheduled post, one destination row, one private object, and zero delivery rows. The `post-media` bucket remained private.
- Finalization replay returned the same post and retained one destination row, proving the exercised finalize path is idempotent.
- Security/negative evidence passed across browser, domain, authenticated RPC, and server boundaries: aggregate empty-field errors, immediate correction of stale ARIA state, non-JPEG picker bypass rejection, oversized/wrong-MIME unit coverage, spoofed JPEG signature rejection, past/DST-invalid schedule coverage, duplicate channels, missing-object rejection, unauthorized organization rejection, and same-org selected-channel verification.
- Browser regression passed at 390 px and 1440 px with no horizontal overflow. Mobile navigation opened and dismissed by keyboard, cards/actions stacked correctly, and post-build reload retained styling and authenticated data.
- The isolated production build completed while development remained active; the subsequent Create Post reload returned fully styled content without missing chunks.
- Final quality gates passed: 7 core tests, core/UI/web type-checks, production web build, and zero editor diagnostics.
- Logical/visual defects found during review and fixed before closeout: async `File` narrowing, non-ref-forwarding error summary, early-return validation hiding other errors, duplicate native/custom file controls, stale `aria-invalid` state, and invalid files receiving a broken preview.
- No WAHA send occurred and Step 3 created no delivery attempts.

### Step 4 — Posts list and post states

- Authoritative implementation plan: `docs/STEP_4_POSTS_LIST_PLAN.md`.
- Reviewed `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`, the complete ordered post migrations, Step 3 persistence, current dashboard shell, and repository mistakes/lessons.
- Scope is read-only: organization-scoped finalized-post list, persisted post-state labels, URL-based status filtering, 20-row pagination, destination counts, and organization-local schedule summaries.
- Technical upload drafts remain hidden until Save/Resume Draft and stale-draft lifecycle semantics exist.
- Step 4 will not expose private media, join channel discovery metadata, create delivery rows, derive delivery outcomes, call WAHA, add edit/cancel/delete controls, or implement the calendar/detail route.
- Planned query boundary is one paged posts read plus one bounded post-channel read, both explicitly scoped to the resolved organization under RLS. No migration or RPC is currently justified.
- Planned implementation sequence: A contract/baseline, B shared semantics, C secure retrieval, D presentation, E state/pagination accessibility, F end-to-end closeout. Each sub-step has an explicit review and documentation gate.

#### A. List contract and query baseline

- Verified all nine ordered migrations are synchronized between local and remote history.
- Verified aggregate baseline without exposing content or identifiers: one finalized scheduled post, one post-channel row, zero technical drafts, and zero deliveries.
- Locked the visible list contract to `scheduled`, `sent`, and `canceled`; technical upload drafts remain hidden until a real draft lifecycle exists.
- Locked selected fields to safe post summary data plus `post_id`/`scheduled_at` destination rows. Media paths, submission keys, creator IDs, emails, channel records, and provider metadata are excluded.
- Approved a fixed page size of 20, `created_at DESC` plus `id DESC` ordering, exact parent count, and organization-local time display.
- Reviewed existing `idx_posts_org_id` and `idx_posts_status (org_id, status)` indexes as sufficient for MVP scale. No migration or RPC was created.
- Review passed: the read model is independent of channels and deliveries, remains accurate after destination deselection, uses two bounded reads rather than N+1 queries, and preserves Step 5 boundaries.
- Tooling lesson recorded: the Supabase CLI is currently invoked through `npx`, not `pnpm exec`, because it is not a workspace dependency.

#### B. Shared post-list semantics

- Added `FINALIZED_POST_STATUSES` and `isFinalizedPostStatus` in `@popapost/core`, deriving the list-status type from the schema-aligned `PostStatus` source of truth.
- Added `summarizePostSchedules` to count destinations and derive earliest/latest valid schedule instants without sorting or mutating input.
- Defensive behavior counts destination rows while ignoring null or malformed schedule values for range calculation.
- Review passed: no Next.js, React, Supabase, locale, Tailwind, browser, delivery-transition, or status-inference logic entered the shared domain.
- Validation passed: 14 total core tests, core type-check, and editor diagnostics. Focused cases cover accepted/rejected list states, empty/one/equal/ranged schedules, malformed values, and input immutability.

#### C. Secure server-side list retrieval

- Added `listPosts` with a safe `PostListItem` presentation model, exact-count pagination metadata, and organization timezone.
- Populated pages use one posts query and one bounded post-channel query; empty pages use only the posts query. No per-row reads or channel/delivery joins were introduced.
- Both reads use the authenticated Supabase server client under RLS and explicitly filter by the resolved `org_id`.
- Selected post fields are limited to ID, title, caption, persisted post status, and timestamps; destination reads contain only post ID and schedule. Private media, submission, creator, email, and provider fields remain excluded.
- URL status values are whitelisted by the core type guard. Page values require a digits-only positive integer and are capped defensively.
- Review found and fixed partially numeric page acceptance from `parseInt` (for example, `2abc`); the durable URL-validation lesson was recorded.
- Review passed: no Server Action, RPC, service-role client, browser query, schema change, delivery inference, or WAHA work. Web type-check and editor diagnostics pass.

#### D. App-specific posts list presentation

- Added server-rendered `PostsList` and `PostStatusBadge` components under the Posts route's private component directory.
- The responsive list shows safe title/caption summaries, created time, destination count, persisted schedule/range in the organization timezone, and textual status labels.
- Scheduled uses amber status tokens, Sent uses green delivered-family tokens while retaining the label “Sent,” and Canceled uses neutral semantic tokens.
- Unicode excerpts are truncated by code point and rendered as escaped React text. Missing title, caption, schedule, and zero-destination cases have defensive labels.
- Review found and fixed schedule-range detection based on formatted text; equality now uses persisted instants so locale/minute formatting cannot collapse distinct schedules.
- Review passed: no client state, private media, provider data, creator data, dead detail links, hardcoded colors, raw gray utilities, gradients, or card shadows. Web type-check and editor diagnostics pass; browser visual review remains Step 4F evidence.

#### E. Page states, filtering, and pagination

- Replaced the dashboard placeholder with a force-dynamic Posts page using server-validated URL filters and a page-local Suspense boundary.
- Added accessible All/Scheduled/Sent/Canceled filter navigation, a reduced-motion-aware list skeleton, populated results, initial empty, filtered empty, safe query error, and out-of-range page states.
- Added Previous/Next pagination with a fixed 20-row page, total-result context, preserved valid status, and disabled non-links at boundaries.
- Filter and pagination links intentionally drop `created=1` so the creation success notice does not repeat across later navigation.
- Review passed: navigation needs no client state or browser Supabase client; current state is textual and semantic, keyboard focus remains visible, mobile controls retain 44 px targets, and loading is scoped so it cannot replace Channels/Create Post routes.
- Web type-check and editor diagnostics pass. Runtime state, accessibility-tree, pagination-query, and responsive validation remain Step 4F evidence.

#### F. End-to-end validation and closeout

- Authenticated desktop browser validation passed at 1440 px: the finalized Step 3 post rendered with its persisted Scheduled state, one destination, and an organization-local America/Toronto schedule. Scheduled, Sent, and Canceled filters, the creation notice, invalid-query normalization, loading skeleton, filtered-empty state, and out-of-range-page recovery were exercised through the accessibility tree.
- Responsive validation passed at 390 × 844 and 768 px with zero document-level horizontal overflow. Mobile filter, Create Post, empty-state, and pagination targets retained 44 px heights; keyboard activation updated the current filter semantically.
- Real two-page pagination passed with 21 temporary canceled fixtures: page 1 rendered 20 rows with Previous disabled and a Next link; page 2 rendered one row with a Previous link and Next disabled. All temporary fixtures were immediately deleted, and the Canceled filter returned to its intentional empty state.
- Post-cleanup persistence returned to the read-only baseline: one finalized post, zero canceled posts, one post-channel row, and zero delivery rows.
- Authenticated RLS evidence returned one authorized finalized post and one authorized destination while a random cross-organization scope returned zero rows. Both production queries also retain explicit resolved-organization filters.
- Privacy and architecture review passed: only the approved post summary and schedule fields are selected; no media path, signed URL, creator identity, provider metadata, channel discovery data, service-role client, delivery query, delivery mutation, or WAHA call exists in the application path.
- Final code review found no blocking correctness, security, accessibility, or design-system issues. A repeated idempotent query normalization and a defensive status re-check were judged harmless and left in place for clear component boundaries and schema-drift protection.
- Final quality gates passed: 2 core test files with 21 tests, core/UI/web type-checks, production web build, and editor diagnostics for Step 4 files. A post-build authenticated reload retained styling, loaded one stylesheet and all observed `/_next/static` assets, rendered the real post, and had zero horizontal overflow.
- Logical defects found through review and browser validation were fixed before closeout: partially numeric pages accepted by `parseInt`, schedule ranges collapsed by comparing formatted text, and PostgREST `PGRST103` treated as a generic load failure for an out-of-range page.
- Development-only superseded React Server Component requests may still appear as `net::ERR_ABORTED`; no application 4xx/5xx or missing static asset affected the final page.
- Step 4 remained read-only throughout validation. No delivery attempt was created and no WhatsApp message was sent.

### Step 4E — Edit scheduled posts before delivery starts

- Applied `20260728032130_edit_scheduled_posts.sql`, adding author/admin authorization, immutable private replacement uploads, optimistic concurrency, edit idempotency, and one atomic post/destination update.
- Editing is allowed only while the persisted post is scheduled and no delivery row exists. The RPC locks the parent post row; Step 5 materialization must lock the same row so editing and delivery startup cannot both win.
- Added the secure edit read model, prepare/upload/update orchestration, thin Server Actions, prefilled responsive form, group/schedule/media controls, authorized list affordance, warning state, and update-success notice.
- Privacy review passed: creator IDs remain server-only, replacement paths are organization/post constrained, the Storage bucket remains private, and the browser never receives service-role or WAHA credentials.
- Runtime validation passed through the production application path: the authorized scheduled row exposed Edit, the form loaded the original content/group/Toronto-local schedule, a reversible content/schedule update persisted, and the original values were restored. Destination count remained one and no delivery processing was started.
- Fixed a runtime defect found during validation: revalidating the active edit route inside its own successful Server Action replaced the client success state. The action now revalidates downstream Posts/Schedule views while preserving the mounted `Post updated` confirmation.
- Mobile browser validation passed at 390 x 844 with zero horizontal overflow; the restored post and Edit affordance rendered with the success notice. Superseded development RSC requests may still be aborted harmlessly during navigation.
- Final quality gates passed: 22 core tests across the full suite (including 9 focused validation cases), core/UI/web type-checks, production web build, and editor diagnostics.
- Known operational limitation: a replacement image can be orphaned if a prepared upload is never committed or if cleanup fails. Step 5 planning treats bounded media housekeeping as a separate operational concern.

### Step 5 — Delivery orchestration plan

- Authoritative implementation plan: `docs/STEP_5_DELIVERY_PLAN.md`.
- Reviewed `DESIGN.md`, `/ui-development`, `/backend-development`, the delivery state machine, WAHA adapter, complete ordered migrations, scheduled-edit locking behavior, and repository mistakes/lessons.
- Planned sub-steps cover domain contracts, transactional schema/RPCs, worker boundary, adapter hardening/rate limiting, retry/reconciliation, cron/observability, operator summaries, and end-to-end concurrency/security closeout.
- Locked the critical invariant that due-delivery materialization and scheduled editing serialize by locking the same parent post row.
- Locked conservative provider semantics: WAHA acceptance is `submitted`, confirmed delivery is separate, and submitted/ambiguous outcomes are never automatically retried.
- Identified an implementation blocker to resolve in Step 5C: hosted Supabase Edge Functions cannot reach a WAHA service bound to local `127.0.0.1:8888`; the secure worker/network deployment boundary must be selected before remote sends.

### Step 5A/5B — Delivery contract and database fencing

- Replaced the placeholder delivery semantics with explicit transition, retry, capped-backoff, and aggregate helpers in `@popapost/core`.
- Deployed three synchronized migrations: `20260728114725_materialize_and_claim_deliveries.sql`, `20260728115353_fence_delivery_outcomes.sql`, and `20260728115512_preserve_dispatch_audit.sql`.
- Due materialization locks the same parent post row as scheduled editing, snapshots the private send contract, creates one logical delivery per destination, and claims bounded work with a lease token.
- Worker outcomes are fenced by delivery ID and current claim token. Dispatch is marked before the provider call; accepted work becomes `submitted`; expired pre-dispatch claims retry; expired post-dispatch claims become `ambiguous_post_dispatch` failures and are never automatically resent.
- Remote reversible proofs passed separately: one due claim at attempt 1, dispatch plus submission, stale-token rejection, preserved dispatch audit, pre-dispatch expiry and reclaim at attempt 2, and post-dispatch expiry to terminal failed/ambiguous state.
- The proof baseline was restored to one future scheduled destination and zero deliveries. No WAHA request occurred.
- Incident: the first combined PowerShell proof returned zero claims. Cleanup restored the baseline, and a read-back diagnostic immediately proved the PATCH eligibility and RPC claim path. Prevention: use `return=representation`, assert the affected row, and run each outcome scenario as a small separate command.

### Step 5C/5D — Runtime-neutral worker and adapter hardening

- Added `@popapost/delivery-worker` with injected delivery-store, private-media, and WhatsApp ports. It processes bounded batches serially, validates private JPEG bytes before dispatch, marks dispatch before the provider call, and records every handled outcome through fenced store operations.
- Media download failures are classified retryable before dispatch; invalid JPEG data is terminal before dispatch; every provider error after dispatch is classified ambiguous and non-retryable.
- Hardened `@popapost/adapter-whatsapp` so blank, missing, or non-string GOWS message IDs throw a sanitized typed error instead of becoming a false `submitted` result with message ID `unknown`.
- Added injectable `fetch` support for adapter contract tests without changing the production default.
- Validation passed: 36 core tests, 5 adapter tests, 4 worker tests, all three package type-checks, and zero editor diagnostics.
- Known limitations: Supabase claim/media/outcome ports are not wired to a deployable runtime; the database-backed three-second shared-session limiter is not implemented; hosted Supabase still cannot reach loopback WAHA; provider delivery confirmation and cron remain deferred.
- Next action: implement and test the Supabase delivery-store/private-media ports plus the database-backed WAHA send-slot RPC, then run the worker against a fake WAHA HTTP endpoint before requesting a controlled consenting-group send.

#### Database-backed WAHA session coordination

- Deployed `20260728120957_coordinate_waha_send_slots.sql`, adding a private service-role-only slot per `(org_id, provider_session_ref)`, idempotent reservation by current claim token, and atomic reservation consumption in `begin_delivery_dispatch`.
- The session interval begins at the persisted dispatch marker, and the next start is blocked for at least three seconds across overlapping workers. Reservation extends the claim lease and stale reservations recover after their bounded expiry.
- Deployed `20260728121633_defer_claimed_delivery.sql`, allowing only a current unexpired pre-dispatch claim to return to scheduled work at a bounded retry timestamp when the shared session is busy.
- Code review found and fixed two defects before deployment: session name `default` was initially modeled as globally unique instead of organization-scoped, and the first deferral version did not jointly lock delivery/runtime before changing both rows.
- Remote reversible proofs passed: dispatch without reservation rejected, same-token reservation idempotent, reservation consumed at dispatch, persisted interval exactly three seconds, second claim denied while the slot was closed, pre-dispatch deferral released its claim, reclaim advanced to attempt 2, and deferral after dispatch was rejected.
- Cleanup returned the linked project to zero delivery rows and zero session-slot rows. The restored post schedule is now due because wall-clock time passed it; no worker or cron is polling, and first execution remains gated behind controlled target/content review.
- Reservation and deferral are wired into `@popapost/delivery-worker` through tested Supabase ports. Private media downloads are service-role-only and reject paths outside the claimed organization prefix before Storage access.

#### Executable worker, recovery, and queue isolation

- Added strict one-shot environment parsing and a local Node executable that assembles Supabase delivery/private-media ports with the WAHA adapter and emits aggregate-only JSON logs.
- Added a one-request fake WAHA server. The full path claimed one due delivery, downloaded and validated the private JPEG, reserved and consumed the shared slot, submitted exactly one provider request, and persisted one submitted outcome.
- Added expired-claim reconciliation before every worker claim. Pre-dispatch expiries return to retryable scheduled work; post-dispatch expiries become terminal ambiguous failures and are never resent. Worker summaries report both reconciliation counts.
- Deployed `20260728123000_isolate_invalid_due_destinations.sql`. Invalid due destinations remain unmaterialized for operator correction and no longer roll back valid materialization in the same invocation.
- One controlled consenting-group run completed against the real local WAHA GOWS session: one claim, one provider acceptance, one submitted delivery, attempt 1, released claim, preserved dispatch audit, and no failure class.
- A post-migration worker invocation reconciled zero, claimed zero, and left that real submitted delivery unchanged at attempt 1, proving the current executable does not resend accepted work.
- Added serial continuous mode with a validated 5–300 second poll interval, graceful termination signals, and aggregate JSON completion/failure events. Four consecutive five-second proof iterations reconciled zero and claimed zero without contacting the unreachable test provider.
- Added `packages/delivery-worker/README.md` with required environment, one-shot/continuous commands, process-supervisor guidance, safe outcome semantics, and alert signals.
- Provider acceptance remains `submitted`, not `delivered`. No undocumented WAHA lookup route or human assumption promotes it. The operator UI renders accepted `submitted` work as `Sent`; only currently claimed work renders as `Sending`.
- Live scheduling proof passed with the continuous worker already running: a new post persisted for `2026-07-28T19:59:00Z`, had zero delivery rows four seconds before due, was claimed by the `19:59:00.052Z` poll, began dispatch `0.892` seconds after due, and was accepted once by WAHA at `19:59:06.705Z`. Attempt remained 1 with no failure class or duplicate claim.

#### Operator delivery state

- The bounded Posts read model now loads delivery status only for destinations on the current page and derives Scheduled/Sending/Sent/Attention required through the shared aggregate helper. A post is Sent only when every destination is submitted or delivered; claimed or partially accepted work remains Sending.
- Edit is suppressed as soon as any delivery exists, matching the authoritative edit RPC guard. Canceled posts preserve their neutral Canceled presentation.
- The UI selects no provider identifiers, payload snapshots, media paths, message IDs, or runtime failure details.
- Authenticated browser validation passed: the original submitted post and the live timing post both render as Sent under the Sent filter, Scheduled is empty after completion, neither row exposes Edit, and the 390 px page has no horizontal overflow.

## Known Issues and Follow-ups

- Local Git baseline commit `8fb31be` and tag `step-5-complete` exist. The configured private GitHub remote returns `Repository not found`; no remote backup is claimed.
- The integrated browser lost its authentication cookie during the laptop shutdown; it correctly redirects to login. The authenticated action/RLS path was reverified with a disposable owner session instead of changing or requesting the account password.
- Hosted Supabase cannot reach WAHA on `127.0.0.1`. The production Compose topology resolves this with a continuous worker and web process on WAHA's private Docker network; clean-VPS and production restart proof remain pending.
- WAHA provider acceptance is persisted as `submitted`. A documented signed GOWS webhook/status contract or explicit operator confirmation is still required before implementing `delivered` transitions.
- `@popapost/web` does not yet have a unit-test harness; the delivery read-model change is validated by type-check/build and authenticated desktop/mobile browser coverage.
- The development console can show aborted superseded React Server Component requests during reload/navigation and a non-functional `/serviceWorker.js` 404. Neither affected the validated Step 3 route, static chunks, actions, or persistence flow.
- Linked PostgREST does not expose query plans. Run `EXPLAIN (ANALYZE, BUFFERS)` for the bounded Schedule query on staging before production cutover; no speculative index migration was added.

### Step 6 - Schedule and MVP launch plan

- Added the authoritative plan at `docs/STEP_6_MVP_LAUNCH_PLAN.md` after reviewing `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`, the current Schedule placeholder, delivery worker boundary, ordered migration indexes, prior plans, and repository mistakes/lessons.
- Locked the fast-MVP Schedule scope to a read-only monthly agenda with strict URL month validation, organization-timezone grouping, bounded organization-scoped reads, existing delivery aggregate semantics, complete UI states, and responsive accessibility validation.
- Deferred drag-and-drop rescheduling, recurrence, private thumbnails, realtime subscriptions, and recipient read analytics so they do not enter the launch critical path.
- Recommended one beta VPS running Caddy, Next.js, the delivery worker, and WAHA on a private Docker network while retaining managed Supabase. This keeps WAHA private and reachable by both server-side group sync and scheduled delivery.
- Sequenced private source control and a known-good rollback baseline before more launch-critical code, domain preparation in parallel with Schedule implementation, and production restart/recovery proof before beta access.
- Defined documentation gates for `docs/PROGRESS.md`, architecture decision records, deployment/operations runbooks, root README maintenance, and durable mistakes-only repository memory.
- Independent architecture/security/product-scope review found no current-code blocker and agreed with the plan's architecture. The plan was tightened with an exact 200-destination bounded query shape, half-open UTC month range, evidence-driven composite-index gate, worker-only production scheduler boundary, explicit web/worker secret separation, health response contract, private WAHA reachability proof, normal-order recovery evidence, and beta alert thresholds.
- Implementation blockers are explicit exit gates rather than unresolved design choices: Git baseline before Step 6B; query-plan/index evidence before Step 6C; and restart policy, secret separation, plus private WAHA topology proof before production scheduling.
- Exact next implementation action remains Step 6A source-control and baseline setup after plan approval.

#### 6A - Source-control and baseline gate

- Initialized a local Git repository on `main`, hardened `.gitignore`, removed the superseded privacy-sensitive `schedule-proof.mjs`, excluded generated TypeScript metadata, and replaced the obsolete research-only README with current architecture and safe development guidance.
- Staged-file review passed with zero likely secret matches, zero generated/private artifacts, and no patch-integrity errors. The test JPEG, Playwright captures, Next/Turbo output, linked Supabase metadata, logs, environment files, and WAHA state are visibly ignored.
- Full baseline passed: 36 core tests, 6 WhatsApp adapter tests, 16 delivery-worker tests, all five package type-checks, and the production Next.js build.
- Independent security review found no secret, privacy, generated-artifact, or documentation blocker. Local rollback commit `8fb31be` and tag `step-5-complete` were created.
- External blocker: the documented private GitHub remote returned `Repository not found`, so no push is claimed. The repository owner must create the private repository or grant this machine access before the local baseline can be published.

#### 6B - Schedule domain contract

- Added strict `YYYY-MM` validation and Temporal-based organization-timezone month conversion in `@popapost/core`. Ranges are explicit half-open UTC intervals with previous/next month values; local month derivation is safe at UTC boundary crossings.
- Focused validation passed 12 tests covering Toronto DST, leap year, year rollover, malformed months, invalid timezones/instants, and local month boundaries. Core type-check passed.
- The first focused test exposed an unsupported `ZonedDateTime.toPlainYearMonth()` runtime chain in the installed Temporal polyfill. The implementation now reads validated zoned year/month fields directly; the durable lesson is recorded in repository memory.
- Independent domain review found no blocker and confirmed strict validation, exception safety, half-open semantics, framework independence, and test coverage.
- Query-plan evidence remains a staging deployment gate because linked PostgREST returned HTTP 406 for the plan media type; no speculative index migration was added.

#### 6C/6D - Schedule read model and agenda

- Added an authenticated, explicitly organization-scoped, four-query bounded read model: at most 200 month destination rows followed by ID-bounded posts, selected channels, and deliveries reads. There are no per-entry queries and the model serializes no provider IDs, media paths, creator identities, message IDs, or service-role data.
- Added the read-only monthly agenda with strict `?month=YYYY-MM`, organization-local grouping, Previous/Today/Next navigation, selected group names, destination counts, existing delivery aggregate statuses, invalid-month notice, partial-results notice, load error, and empty month state.
- A capped group cannot appear fully Sent when its destination set is cut by the 200-row boundary. Edit remains optimistic UI only; the database RPC is authoritative.
- Browser review found a React streaming defect where resolved agenda markup remained zero-sized while a loading fallback stayed visible. The bounded read now resolves at the page boundary without streaming. The unused skeleton was removed.
- Production browser validation passed for populated July 2026, invalid month fallback, empty August, correct navigation URLs, two Sent badges, zero stale Edit links, semantic headings, and zero desktop overflow. The final sequential 390 px regression remains part of the closeout gate.

#### 6D extension - Calendar view

- Added Calendar as the default Schedule view while preserving the existing
	Agenda at `?view=agenda`. Both views reuse the same authenticated bounded
	month read; no Supabase query, delivery transition, worker, or WAHA path was
	added or changed.
- Added a framework-independent 42-day Sunday-first month shape and
	organization-local current-date helper in `@popapost/core`. Twenty-two
	focused Schedule tests cover stable six-week layout, leap month, Sunday
	alignment, malformed months, timezone date boundaries, DST, and navigation.
- Added the data-agnostic `MonthCalendar` template in `@popapost/ui`. It owns
	grid structure, semantic rows/cells, responsive dimensions, selected/today
	presentation, roving tab stop, Arrow keys, Home/End, visible focus, and
	render slots; it imports no PopaPost domain, Supabase, Next.js, or status
	types.
- App composition owns status markers, post summaries, selected-day agenda,
	timezone grouping, Edit links, and URL state. `month`, `view`, and a strictly
	current-month `day=YYYY-MM-DD` survive refresh/back-forward; malformed day
	values safely fall back.
- Updated `DESIGN.md` with the calendar pattern: stable six-week grid, two-item
	desktop cap, compact mobile counts, selected-day mobile details, muted
	adjacent days, semantic statuses, and no horizontal scrolling.
- Updated the Schedule Figma reference file with 1440px desktop and 390px mobile
	calendar frames. No published Figma library assets existed, so code tokens
	remained source of truth and the frames are implementation references only.
- Browser validation passed against a clean production server at 1440px and
	390x844: populated July, empty August, malformed day fallback, invalid month
	notice, Calendar/Agenda round-trip, month/view preservation, selected-day
	details, URL persistence through reload, ArrowRight focus/selection, dynamic
	calendar label, and zero horizontal overflow.
- Independent review initially found missing URL-backed day state and grid
	keyboard navigation. Both were repaired and directly retested. Final review
	reports no blocking correctness, accessibility, timezone, modularity,
	security, or tenancy finding. Residual gap: `@popapost/web` still lacks a
	unit-test harness for the Schedule read model/presentation; browser evidence
	and core tests are the current MVP gate.
- Added `docs/MVP_DEPLOYMENT_CHECKLIST.md`, sequencing credential rotation,
	private Git, domain/VPS, Supabase readiness, secret installation, private
	stack deployment, product smoke tests, controlled timing/restart proof, and
	beta operations. One VPS remains the MVP recommendation; Vercel is deferred
	because worker and WAHA still require persistent VPS infrastructure.
- Created two clearly marked validation posts through the normal authenticated
	Create Post workflow, including the private JPEG upload, client/server
	validation, approved-group selection, and atomic finalization. Exactly one is
	scheduled for July 28 at 11:30 p.m. and one for July 29 at 9:00 a.m. in
	America/Toronto. Agenda independently shows one copy of each as Scheduled and
	editable. No continuous worker was running, so no send or delivery-row
	mutation was forced during the UI exercise.
- Calendar event blocks now reuse the authoritative delivery presentation:
	amber Scheduled, blue Sending, green Sent, rose Attention required/Failed,
	and neutral Canceled. Desktop blocks include visible status/time text plus a
	status-colored inset outline. Mobile cells use a neutral count and one strong
	semantic dot per represented status; the selected-day agenda remains the
	authoritative textual status view.
- The two-item desktop cap now prioritizes Attention required, Sending, and
	Scheduled before completed/canceled history. On July 28 this made the new
	Scheduled post visible beside one Sent post with `+1 more`, instead of hiding
	actionable work behind two earlier Sent entries. Day ARIA labels also announce
	a lifecycle-neutral post count and status breakdown, for example `3 posts: 1
	scheduled, 2 sent`.
- Final production browser validation passed at 1440px and 390x844. Desktop
	rendered the scheduled block amber and sent block green with distinct outlines;
	mobile rendered 48x48 day controls, 6px amber/green dots, complete textual
	selected-day statuses, and zero horizontal overflow. ArrowRight moved URL,
	focus, pressed state, and the selected agenda from July 28 to July 29.
- Final regression gates passed: 79 tests, web type-check, complete editor
	diagnostics, `git diff --check`, and a fresh monorepo production build. The
	Schedule route remained dynamic and the changes did not modify Supabase
	queries, authorization, delivery transitions, worker behavior, or WAHA calls.
- Fixed a 390px mobile calendar containment defect: stacking the count above
	status dots required 25px inside a roughly 52px cell that had only about 16px
	left below the day number, so the dots painted across the following row/day.
	The count and at most two highest-priority status dots now share one fixed
	15px row, and the reusable content slot clips mobile paint defensively while
	remaining overflow-visible on desktop. Full lifecycle information remains in
	the day ARIA label and selected-day agenda.
- Final production geometry proof at 390x844 passed for the real mixed-status
	July 28 cell and scheduled July 29 cell: every count/dot rectangle is inside
	its 51.9px day button, indicators end about 4.9px above the next row, and
	document overflow is zero. Desktop event blocks remain visible in 128.5px
	cells. Final gates remained green: 79 tests, UI/web type-checks, editor
	diagnostics, independent review with no blockers, production build, health
	JSON, and `git diff --check` (apart from the existing lockfile CRLF warning).

#### 6E - Production packaging and private topology

- Added standalone non-root Next.js and bundled non-root worker images, Caddy, separate environment templates, restart policies, persistent WAHA state, JSON-file log rotation, and an optional BuildKit corporate-CA secret that is never copied into runtime images.
- Compose publishes only Caddy ports 80/443. WAHA exposes port 3000 only inside an internal private network. The worker bridges private WAHA access and outbound Supabase access; web bridges public proxy and private WAHA access.
- Metadata review proved runtime users `nextjs` and `worker`; the service-role key name exists only in worker configuration. Web receives only the public Supabase URL/anon key and server-side WAHA settings required for group synchronization.
- Both production images build successfully. The web runtime returns HTTP 200, `{"status":"ok"}`, and `Cache-Control: no-store` as `nextjs`. The Compose healthcheck validates the JSON payload rather than accepting any successful HTML response.
- Corporate TLS initially blocked Corepack in fresh Alpine stages. The build now mounts the CA as an optional ephemeral secret for both dependency installation and the final web build. No certificate is committed or retained in the image.
- Health validation found middleware redirecting the public health route to HTML. `/api/health` is now excluded from session middleware and the exact JSON contract is runtime-proven.
- Final independent review challenged the promise lifecycle in the Docker health command. It now uses module-mode top-level `await` plus a four-second abort; a valid payload exits 0 and an unreachable endpoint exits 1. No blocking security, tenancy, resend, or Schedule-semantic findings remain.
- Added `docs/DEPLOYMENT.md` and `docs/OPERATIONS.md` with secret-file ownership, build/deploy/smoke/immutable rollback, worker silence, WAHA recovery, ambiguous no-resend handling, backups, and reboot recovery.
- Final local gates passed: 69 tests, all five package type-checks, monorepo web/worker production builds, both Docker image builds, Compose normalization, editor diagnostics, changed-path hygiene, and client-asset secret-name scan.
- Final local-file hygiene found `SUPABASE_SERVICE_ROLE_KEY` in ignored `apps/web/.env.local`. Web source does not consume it, Git does not track the file, Docker excludes it, and production client assets/images were clean. Because the credential was surfaced during diagnostics, rotate it in Supabase and remove it from the web-local environment before deployment; only the worker environment may receive the replacement.
- The final sequential 390 px Schedule rerun redirected to login because the shared browser session expired. No credentials were requested or changed; earlier authenticated Schedule desktop evidence remains valid, and the protected-route mobile regression must be repeated after the owner restores a session.
- Local packaging is complete. Clean staging VPS, private cross-service reachability, worker restart supervision, domain/TLS/Auth cutover, external port scan, and production reboot/timed-send proof require owner-provided infrastructure and remain Step 6F-6H gates.

#### 6F - July 29 Masjid pilot and source-control recovery

- The 5:00 p.m. America/Toronto pilot was left unchanged through its send window.
	One continuous worker process chain and a `WORKING` GOWS session were verified
	before and after due time.
- The single pilot post targeted two explicitly approved Masjid groups and moved
	from Scheduled to operator-facing Sent with Edit removed. This proves two WAHA
	provider acceptances, not recipient/device delivery; human WhatsApp
	confirmation remains the final observation.
- The worker was stopped after the pilot so no later schedule can dispatch while
	the baseline is reviewed and committed.
- The empty private `zeeshan-io/popapost` repository now exists. Git Credential
	Manager stores both `zeeshan-amd` and `zeeshan-io`; this repository is scoped
	to the `zeeshan-io` credential while VS Code Copilot authentication remains
	unchanged.
- Sensitive local `.env` files, Next outputs, traces, and TypeScript build
	metadata are visibly ignored, untracked, and absent from staging. The surfaced
	service-role credential still requires rotation before any deployment.

### Step 7 - Self-service WhatsApp and connection safety

- Added the approved implementation plan at
	`docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md`.
- Shipping MVP now requires organization-owned self-service WhatsApp pairing,
	explicit privacy-minimizing group approval, owner-only authorization,
	connection monitoring, pre-dispatch readiness, outage/destination holds,
	race-safe cancellation/recovery, minimal owner alerts, and truthful
	permanent-disconnect retention behavior.
- The plan prioritizes speed: one PopaPost-managed private WAHA instance, one
	opaque session per organization, exactly one supported owner/operator per
	organization, no Team/invitation/capability system, no organization switching,
	no incoming WhatsApp storage, and no Forms/Payments work before the hosted
	WhatsApp MVP passes staging.

#### 7A - Credential boundary and staging prerequisite

- Removed the surfaced legacy `SUPABASE_SERVICE_ROLE_KEY` from the ignored web
	environment. Key-name verification now shows only the public Supabase URL and
	anon key in `apps/web/.env.local`.
- Migrated the delivery-worker runtime contract to require
	`SUPABASE_SECRET_KEY`. There is deliberately no fallback to the legacy
	variable, so a copied legacy key cannot silently keep a worker running.
- Updated the worker environment template and active deployment/launch runbooks
	to require a dedicated `sb_secret_...` key at the worker boundary and forbid
	elevated Supabase keys in web/proxy environments.
- Focused runner tests, delivery-worker type-check, editor diagnostics, runtime
	key-name scans, and worker-process checks pass. The worker remains stopped.
- Created a dedicated worker secret and installed it only in the ignored
	`deploy/env/worker.env`. A read-only `delivery_runtime` count through Node and
	`@supabase/supabase-js` returned HTTP 200; no dispatch code ran and the worker
	remained stopped. Repository scans found no secret in tracked content or Git
	history.
- The owner deleted both superseded worker secrets and disabled the surfaced
	legacy JWT-based `service_role` key. A second read-only Node check returned
	HTTP 200 using the retained dedicated worker key, proving revocation did not
	break worker authorization; no dispatch code ran and the worker stayed stopped.
- Credential handling rule: no secret may be sent through chat, tracked
	examples, browser code, or browser-like HTTP tools.

#### August 28 - Durable project and agent handoff

- Added `everything-about-this.md` as the human-readable product history,
	problem statement, decision record, current scope, risk summary, and idea map.
- Added `everything-technical-abut-this.md` as the verified implementation
	reference for routes, packages, schema evolution, delivery semantics, WAHA,
	deployment, validation, debt, and the next technical slice.
- Added `start-here.md` as the required AI-agent entry point with evidence
	precedence, task-specific reading paths, safety invariants, Windows/tooling
	rules, validation gates, and the current Step 7C handoff.
- Updated the root README and auto-loaded Copilot instructions to route future
	work through these documents without treating historical research or approved
	plans as implemented behavior.
- Context-document validation passed: every local Markdown link resolves,
	`git diff --check` passes, and targeted secret/terminology scans return zero.
- Independent factual review was reconciled against current code and manifests.
	The current test suite was rerun on August 28 with 79 passing tests; Compose
	WAHA URL requirements and shadcn-style Radix terminology were made explicit.

## Incidents and Lessons

### July 29 — Worker-secret verification and placement

- A hidden PowerShell verification used `Invoke-WebRequest`, whose browser-like
	user agent caused Supabase to reject the protected secret as browser usage.
	The value was not printed or persisted and the worker never started, but the
	provider-directed response was treated conservatively and the key was rotated.
- A subsequent replacement was mistakenly entered in the tracked
	`deploy/env/worker.env.example` instead of the real worker environment. It was
	removed immediately, never committed, and repository plus history scans found
	zero secret matches. Because it appeared in tracked working content and the
	assistant context, that replacement was also revoked.
- Real deployment environment files under `deploy/env/*.env` are now explicitly
	ignored. The retained dedicated worker secret lives only in
	`deploy/env/worker.env`, and the tracked example contains placeholders only.
- Secret authorization checks must use a protected Node runtime and
	`@supabase/supabase-js`, never browser code or browser-classified HTTP tools.
	Both pre- and post-revocation read-only checks returned HTTP 200 without
	loading delivery dispatch code or starting the worker.

### July 27 — Stale participant values and unstyled reload

- Symptom: the mounted Channels page still displayed pre-hardening zero participant values; a reload showed corrected values but lost all styling.
- Data cause: participant metadata was updated out of band while the page remained mounted. The database already contained corrected counts.
- UI/runtime cause: `next build` ran while `next dev` was active, and both wrote to `.next`. Production artifacts invalidated development runtime and CSS chunk references.
- Evidence: server `a[d] is not a function` errors, HTTP 500, and 404 responses for `/_next/static` chunks.
- Prevention: explicit route freshness, post-action refresh, isolated development/build output directories, and no unfiltered claims of success until browser reload/network checks pass.
- Data-repair lesson: Windows PowerShell JSON serialization replaced some Unicode group-name characters during a temporary diagnostic write. The real in-app adapter sync restored the names. PowerShell diagnostics must remain read-only for provider text; application code owns persistence.

## Next Steps

1. Complete Cloudflare account operations: enable auto-renewal and phishing-resistant MFA, store recovery codes, add a second recovery administrator, and record billing/renewal/recovery ownership.
2. Start Docker Desktop, initialize tracked local Supabase configuration, and prove the complete ordered migration chain resets cleanly in an isolated local database. Never use the pilot project as the first target for new connection or authorization migrations.
3. Implement Step 7C locally: owner-only connection/session records, policy acceptance, sanitized WAHA lifecycle APIs, opaque per-organization session routing, and focused authorization/privacy tests.
4. Before HTTPS pairing, provision one cost-appropriate Docker-capable staging host, create the proxied `staging.popapost.com` DNS record, and deploy with dispatch disabled and separate Supabase data/secrets/volumes.
5. Keep `app.popapost.com` without a DNS record until a production origin passes the staging gates.
6. Implement Step 7D-7E: explicit group approval, then readiness/holds/cancellation/owner alerts.
7. Complete fake-WAHA and dedicated staging-number proofs, including restart/reboot no-resend and privacy/deletion gates.
8. Enable the first production beta send only after every Step 7 shipping gate and the updated deployment/operations runbooks pass.

## Key Decisions — Do Not Re-ask

- Product name: PopaPost.
- Domain provider: Cloudflare Registrar and Cloudflare DNS for `popapost.com`;
	domain purchase and DNSSEC are complete. `staging.popapost.com` is allocated
	to staging and `app.popapost.com` to production; DNS records wait for real
	origins.
- Collaboration scope: exactly one supported owner/operator per organization
	for the MVP. Team management, invitations, backup admins, members, and the
	five-capability model are deferred until pilot evidence requires delegation.
- MVP: WhatsApp group scheduling only.
- Framework: Next.js App Router.
- Monorepo: Turborepo with pnpm.
- Backend: Supabase Auth, Postgres, private Storage, RLS, Cron, and Edge Functions.
- Tenancy: `org_id` on all tenant data with RLS from day one.
- WhatsApp: self-hosted WAHA using GOWS; browser never calls WAHA directly.
- Architecture: thin server actions/adapters; shared domain invariants in packages; idempotent delivery processing.
- UI: shadcn/ui conventions, Tailwind semantic tokens, Verdant primary, warm neutrals, flat bordered cards, responsive and accessible states.
