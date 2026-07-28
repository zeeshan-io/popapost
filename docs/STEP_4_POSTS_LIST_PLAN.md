# Step 4 — Posts List and Post States Implementation Plan

> Status: Complete — implemented, reviewed, and validated July 28, 2026
> Planning date: July 27, 2026
> Owners: PopaPost engineering
> Governing guidance: `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`

## Goal

Give authenticated organization operators a clear, secure, responsive view of publication intent already stored by Step 3. An operator should be able to:

1. see finalized posts for the current organization;
2. understand each post's publication state;
3. see a safe caption/title summary, destination count, and organization-local schedule;
4. filter by post state;
5. move through a bounded, stable result set; and
6. start a new post from the same page.

Step 4 is a read-focused management surface. It does **not** send messages, create delivery attempts, calculate provider outcomes, edit/cancel posts, expose private media, or implement the calendar.

## Principles Reviewed

### UI development principles

- Read and follow `DESIGN.md` before every UI sub-step.
- Use shared shadcn-style primitives from `@popapost/ui`; do not duplicate generic controls inside the app.
- Keep domain-aware composition in `apps/web` and generic presentational primitives in `packages/ui`.
- Use semantic Tailwind tokens only. No hardcoded hex colors, raw gray utilities, gradients, or card shadows.
- Define loading, empty, error, populated, filtered-empty, and mobile states before calling the page complete.
- Build mobile-first, retain at least 44 px touch targets, and verify at 390 px as well as desktop.
- Use semantic links, headings, lists/articles, status text, and navigation. Color must never be the only status cue.

### Backend development principles

- Keep authentication and request context in the Next.js server layer.
- Keep reusable publication-state semantics in `@popapost/core`; keep Supabase query composition in `apps/web`.
- Query with the authenticated server client so RLS remains active; never use a service-role client for routine reads.
- Explicitly scope every query by the resolved `org_id`, even when RLS also enforces tenancy.
- Select only fields required by the list. Do not serialize storage paths, submission keys, user IDs, provider IDs, or channel discovery metadata to the browser.
- Step 4 is read-only, so it should not introduce a Server Action, RPC, Edge Function, delivery transition, or WAHA call.
- Keep publication intent separate from per-destination delivery attempts. Step 5 owns delivery creation and transitions.

## Verified Baseline

- Step 3 persists finalized posts with `posts.status = 'scheduled'` and one or more `post_channels` rows.
- The exercised baseline contains one scheduled post, one destination row, one private JPEG object, and zero deliveries.
- `posts.status` is constrained to `draft | scheduled | sent | canceled`.
- `deliveries.status` is independently constrained to `scheduled | claimed | submitted | delivered | failed`.
- All organization members can read posts and post-channel rows in their organization through RLS.
- `idx_posts_org_id` and `idx_posts_status (org_id, status)` support the initial list/filter workload.
- Private media is stored in `post-media`; Step 4 does not need a signed URL or image download.
- The current dashboard root is a placeholder Posts page with a working Create Post CTA and `?created=1` success notice.
- Shared UI currently provides Button, Alert, Dialog, Checkbox, Input, Label, and Textarea. No generic badge primitive exists yet.
- The repository is not initialized with Git; reviews must use direct file inspection and recorded validation evidence.

## Scope Decisions

### Included

- Dashboard-root Posts list at `/dashboard`.
- Finalized publication states: Scheduled, Sent, and Canceled.
- Server-side state filter using URL query parameters.
- Offset pagination with a fixed page size of 20 for the MVP.
- Stable ordering by `created_at DESC`, then `id DESC`.
- Destination count and earliest/latest scheduled instant aggregated from `post_channels`.
- Organization-local schedule and created-time formatting, with the timezone visibly identified.
- Loading, initial empty, filtered empty, query error, populated, success-notice, and out-of-range-page states.
- Desktop list and mobile card composition from one semantic data model.
- Focused domain tests, package type-checks, production build, editor diagnostics, and browser validation.

### Explicitly excluded

- Draft resume/edit/delete/cleanup UI.
- Post detail route, row click behavior, or dead “View” affordances.
- Post editing, cancellation, duplication, deletion, or rescheduling.
- Delivery creation, delivery summaries, retry controls, WAHA calls, cron, or worker behavior.
- Deriving a post's state from the current time or from delivery rows.
- Calendar or per-destination schedule management; Step 6 owns the Schedule view.
- Private image thumbnails or signed media URLs.
- Search, creator filtering, infinite scrolling, realtime subscriptions, and bulk actions.

### Why preparatory drafts are hidden

The current Step 3 upload workflow creates a technical draft before direct Storage upload. A closed tab, upload failure, or abandoned form can leave an incomplete draft with no operator-facing title or caption. PopaPost does not yet support “Save draft” or “Resume draft,” so presenting these records as authored drafts would be misleading and could expose implementation artifacts to other organization members.

The primary Step 4 list therefore queries only `scheduled`, `sent`, and `canceled`. Draft lifecycle management and stale-draft cleanup must be designed separately before drafts become a visible product feature.

### Why thumbnails are deferred

Rendering full private JPEGs in a list would create unnecessary bandwidth, signed-URL churn, expiration behavior, and privacy surface. Thumbnail generation/transformation and cache policy are not yet defined. Step 4 will show textual publication metadata only. A future detail/media feature must use short-lived authorized access and must never make the bucket public.

## State Model

### Post publication state

| Persisted value | Step 4 label | Meaning in this step | Visual treatment |
|---|---|---|---|
| `draft` | Draft | Technical/incomplete preparation; excluded from the primary list | Neutral if ever rendered defensively |
| `scheduled` | Scheduled | Finalized publication intent waiting for Step 5 processing | Scheduled amber semantic tokens |
| `sent` | Sent | Aggregate publication state persisted by future delivery orchestration | Delivered/green semantic tokens, but label remains “Sent” |
| `canceled` | Canceled | Publication intent retained for audit but no longer eligible to send | Muted neutral tokens |

Step 4 displays the persisted post state exactly. It must not set `sent`, infer `sent` because time passed, or treat `post_channels.scheduled_at` as proof of delivery.

### Delivery attempt state

Delivery states belong to individual destination attempts and will be created by Step 5. They must not be shown as if they were post states:

- `scheduled`
- `claimed`
- `submitted`
- `delivered`
- `failed`

A future delivery summary may say, for example, “2 delivered, 1 failed,” while the post itself has one aggregate publication state. Step 4 must preserve this distinction in names, types, labels, and documentation.

## Target Architecture

```text
/dashboard server page
  -> validates status/page query parameters
  -> resolves authenticated user, current organization, and timezone
  -> renders header, success notice, and URL-based status navigation
  -> Suspense boundary renders a route-specific list skeleton

listPosts server query module
  -> authenticated Supabase server client with RLS
  -> explicit org_id and visible-status filters
  -> paged posts query with exact count
  -> one bounded post_channels query for returned post IDs
  -> pure aggregation into PostListItem values

PostsList server component
  -> semantic status badge
  -> safe title/caption excerpt
  -> destination count
  -> organization-local schedule or range
  -> created date
  -> desktop list / mobile cards
  -> empty, filtered-empty, and pagination states
```

The query design intentionally uses two bounded queries rather than one query per post:

1. fetch one page of posts with an exact parent count;
2. fetch all `post_channels` rows for only those post IDs;
3. aggregate counts and minimum/maximum schedule in memory on the server.

This avoids N+1 reads, avoids joining channel/provider metadata, keeps RLS behavior straightforward, and caps the `IN` list at 20 IDs.

## Proposed Files

### Shared domain

- `packages/core/src/post-list.ts`
  - visible list statuses;
  - status query-param guard;
  - framework-independent schedule summary helper if useful to Step 6.
- `packages/core/src/post-list.test.ts`
  - status filtering and schedule-summary cases.
- `packages/core/src/index.ts`
  - explicit exports.

### Server data access

- `apps/web/src/lib/posts/list-posts.ts`
  - validated list input/output types;
  - explicit organization-scoped Supabase reads;
  - two-query aggregation;
  - pagination metadata;
  - operator-safe error result.

### App-specific presentation

- `apps/web/src/app/dashboard/posts/_components/post-status-badge.tsx`
- `apps/web/src/app/dashboard/posts/_components/post-status-filter.tsx`
- `apps/web/src/app/dashboard/posts/_components/posts-list.tsx`
- `apps/web/src/app/dashboard/posts/_components/posts-list-skeleton.tsx`
- `apps/web/src/app/dashboard/page.tsx`

The status badge should remain app-specific because it maps the PopaPost `PostStatus` domain to presentation. A generic shared Badge primitive should be added only if a second concrete use proves a reusable API.

## Implementation Sub-steps and Review Gates

### A — Lock the list contract and query plan

**Purpose:** Establish exact product and persistence behavior before UI code.

**Work**

1. Reconfirm the ordered migrations and current remote deployment state.
2. Verify the authenticated baseline aggregate without printing IDs, captions, storage paths, signed URLs, or provider metadata.
3. Confirm the Step 4 visibility rule: only scheduled, sent, and canceled posts.
4. Confirm page size 20, stable newest-first ordering, state filter values, and organization-local time display.
5. Confirm that existing indexes are sufficient for MVP scale. Do not add a speculative migration.
6. Record the query shape and selected fields before implementation.

**Required selected post fields**

- `id`
- `title`
- `caption`
- `status`
- `created_at`
- `updated_at`

**Required post-channel fields**

- `post_id`
- `scheduled_at`

`org_id` is used in server query filters but need not be serialized into the presentation model.

**Review gate**

- The plan does not rely on `deliveries` or `channels`.
- No private media or provider identifiers enter the list contract.
- All query parameters are server-validated against a whitelist/range.
- The list remains correct if a selected channel later becomes inactive or unselected.
- Database implementation, deployment, and runtime verification are recorded as separate facts.

**Documentation**

- Set Step 4/A to In progress in `docs/PROGRESS.md` before code changes.
- After review, record the final field contract, baseline aggregate, index decision, and next action.
- If a migration unexpectedly becomes necessary, create it through the Supabase CLI and record created/reviewed/local-applied/remote-applied separately.

---

### B — Add shared post-list semantics

**Purpose:** Keep status validation and reusable schedule summarization framework-independent.

**Work**

1. Define a readonly visible-status tuple for `scheduled`, `sent`, and `canceled`.
2. Add an exhaustive type guard for list status query parameters.
3. If schedule aggregation is placed in core, summarize destination count and earliest/latest ISO instants without formatting them for a UI locale.
4. Add focused tests for:
   - accepted/rejected status values;
   - empty destination rows;
   - one destination;
   - multiple equal schedule instants;
   - earliest/latest values from different instants;
   - no mutation of input data.
5. Export only the intended public API.

**Review gate**

- No Next.js, React, Supabase, Tailwind, locale, or browser imports.
- `PostStatus` remains the single source of truth; no duplicate string union.
- Domain helpers do not infer `sent` or delivery outcomes.
- Core tests and type-check pass.

**Documentation**

- Record files, exported symbols, invariants, test count, type-check result, and review findings under Step 4/B.
- Record a durable lesson only if an unexpected, repeatable mistake occurs.

---

### C — Implement secure server-side list retrieval

**Purpose:** Produce one small, tenant-safe presentation model with bounded query cost.

**Work**

1. Reuse authenticated organization/timezone resolution or extract a clearly named shared dashboard context only if duplication is real.
2. Validate and normalize:
   - `status`: all or one visible post status;
   - `page`: positive integer, default 1, with a defensive upper bound;
   - fixed page size: 20.
3. Query posts with:
   - explicit `.eq('org_id', resolvedOrgId)`;
   - `.in('status', visibleStatuses)` or one validated `.eq('status', filter)`;
   - `.order('created_at', { ascending: false })`;
   - deterministic `.order('id', { ascending: false })`;
   - `.range(from, to)` and exact count.
4. If posts exist, fetch their post-channel rows in one second query with explicit `org_id` and bounded post IDs.
5. Build `PostListItem` values containing only display-safe fields and derived destination/schedule summaries.
6. Return pagination metadata and a safe discriminated error result.
7. Handle a page beyond the final page deterministically rather than rendering a confusing initial-empty state.

**Review gate**

- Exactly two data queries for a populated page and one for an empty page; no per-row reads.
- No service-role key, browser Supabase client, RPC, Server Action, or client-supplied `org_id`.
- RLS remains enabled and every query is explicitly organization-scoped.
- No `image_path`, `submission_key`, `created_by`, email, external ID, or channel metadata is returned to presentation.
- Errors are safe for operators; logs contain error codes only and no sensitive row data.
- Existing database indexes are reviewed; no migration is added without measured need.

**Validation**

- All-visible-states query.
- Scheduled-only query.
- Empty filtered result.
- Invalid status and invalid page normalization.
- Destination count and schedule aggregation.
- Unauthorized/cross-organization visibility through the existing RLS boundary.

**Documentation**

- Record the actual query count, selected columns, tenancy checks, pagination behavior, validation evidence, and review conclusion under Step 4/C.

---

### D — Build app-specific list presentation

**Purpose:** Render a clear management view without introducing unnecessary client state.

**Page composition**

1. Keep the current Publishing eyebrow, Posts heading, description, and Create Post primary action.
2. Preserve the `?created=1` scheduled-success notice.
3. Add URL-link state filters: All, Scheduled, Sent, Canceled.
4. Render one semantic list of post summaries.
5. For each post show:
   - internal title, or a safe “Untitled post” fallback;
   - bounded plain-text caption excerpt;
   - textual post-state badge;
   - destination count with correct singular/plural grammar;
   - one organization-local schedule when all destinations match;
   - an earliest–latest range when future per-destination schedules differ;
   - created date in the same organization timezone.
6. Do not make rows clickable until a real detail route exists.
7. Do not render image previews, signed URLs, creator email, raw storage paths, or raw provider identifiers.

**Responsive pattern**

- Desktop: bordered list/table-like rows with clear column labels where useful.
- Mobile: semantic cards/stacked metadata, not a compressed desktop table.
- Filters may horizontally scroll within their own labeled navigation area if necessary, but the page must never create document-level horizontal overflow.
- Create Post and pagination targets remain at least 44 px high on mobile.

**Status badge mapping**

- Scheduled: `bg-status-scheduled-bg text-status-scheduled-text`.
- Sent: `bg-status-delivered-bg text-status-delivered-text` with visible label “Sent.”
- Canceled: `bg-muted text-muted-foreground`.
- Badge text is always present; color is supplemental.

**Review gate**

- Components remain server components unless browser interactivity is demonstrably needed.
- Generic presentation stays in `@popapost/ui`; post-aware mapping stays in `apps/web`.
- Semantic tokens only; flat hairline cards; no gradients, raw grays, or card shadows.
- Unicode captions are preserved and React-escaped; excerpts do not inject HTML.
- Long unbroken content, missing title, missing schedule, and zero-destination defensive states do not break layout.
- No dead links, hidden actions, or “coming soon” controls.

**Documentation**

- Record component boundaries, visual states, accessibility review, desktop/mobile screenshots reviewed, and any design-rule amendment under Step 4/D.
- Amend `DESIGN.md` before implementation only if a required pattern is genuinely absent.

---

### E — Add loading, empty, error, filtering, and pagination states

**Purpose:** Make every navigation and data condition intentional.

**Required states**

- Initial loading skeleton scoped to the Posts list, not the entire dashboard subtree.
- No finalized posts in the organization: Create your first post.
- Filtered empty result: No posts with this status, with a link back to All.
- Safe query/load failure: retry by reloading or navigating to the canonical Posts URL.
- Populated result.
- Newly-created success notice.
- Invalid query parameter normalization.
- Out-of-range page canonicalization or clear return-to-first-page action.
- Previous/Next pagination with current page and total result context.

**Implementation guidance**

- Prefer a page-local `Suspense` boundary and list skeleton. A segment-level dashboard loading file could incorrectly appear for Channels and Create Post routes.
- Use links for status and pagination, preserving only valid filter/page parameters.
- Remove `created=1` from filter/pagination links so the success notice does not repeat indefinitely.
- Use `<nav aria-label="Post status filters">` and `<nav aria-label="Posts pagination">`.
- Mark the current filter/page semantically; do not rely on color alone.

**Review gate**

- Loading skeleton dimensions approximate the real list and do not cause avoidable layout shift.
- Initial empty and filtered empty states are different and actionable.
- Page/filter navigation works without client state or hydration-sensitive date rendering.
- Keyboard order is logical and focus remains visible.
- Singular/plural and page-count math are correct.

**Documentation**

- Record every exercised state and URL shape, accessibility findings, and pagination boundaries under Step 4/E.

---

### F — End-to-end validation and closeout

**Functional scenarios**

1. Open `/dashboard` as an authenticated organization member.
2. Verify the Step 3 scheduled post appears with the correct safe summary.
3. Verify the destination count matches persisted `post_channels` rows.
4. Verify the schedule displays in the organization timezone, not the browser's incidental timezone.
5. Filter to Scheduled and confirm the post remains.
6. Filter to Sent and Canceled and verify intentional filtered-empty states before Step 5/cancellation exists.
7. Use Create Post to schedule another consenting test publication only if extra data is needed; confirm list freshness after returning.
8. Exercise pagination boundaries without creating deliveries or sending WAHA messages.
9. Reload after a production build and verify styles/chunks remain intact.

**Security and privacy scenarios**

- Existing RLS blocks a non-member/cross-organization read.
- Explicit `org_id` filters are present on posts and post-channel queries.
- Technical drafts do not appear in the primary list.
- Unselected/inactive destination changes do not erase historical post counts.
- No signed URL, private object path, user ID, email, WAHA identifier, or channel discovery metadata appears in page data or logs.
- No `deliveries` row is created and no WAHA request occurs.

**Browser matrix**

- 390 × 844 mobile.
- 768 px tablet breakpoint.
- 1440 px desktop.
- Keyboard-only filter/pagination navigation.
- Long Unicode caption/title.
- Missing optional title.
- One and multiple destinations.
- Same and differing destination schedules using safe test fixtures if needed.
- Initial empty, filtered empty, error, loading, and populated states.

**Final quality gates**

- Focused core tests pass.
- `@popapost/core` type-check passes.
- `@popapost/ui` type-check passes.
- `@popapost/web` type-check passes.
- Production web build passes while development output remains isolated.
- Editor diagnostics are clean.
- Browser reload has no application 4xx/5xx or missing `/_next/static` assets.
- Desktop/tablet/mobile visual review passes with zero document-level horizontal overflow.
- Persisted post and destination counts remain unchanged by read-only Step 4 interactions.

**Documentation**

- Mark each sub-step implemented/reviewed/validated separately in `docs/PROGRESS.md`.
- Change this plan status from Planned to Complete only after all quality gates pass.
- Record exact test/type-check/build/browser evidence without secrets or personal content.
- Record discovered bugs and their fixes in Step 4/F; add only repeatable lessons to repository memory.
- End with the precise next Step 5 planning boundary, not a generic “continue work” note.

## Things to Be Especially Careful About

1. **Post status is not delivery status.** Never label a scheduled post “delivered,” derive `sent` from time, or summarize delivery rows before Step 5 defines aggregate semantics.
2. **Hide technical drafts.** Current drafts are upload-preparation artifacts, not a supported Save Draft feature.
3. **Keep reads tenant-scoped twice.** Use both RLS and explicit resolved-organization filters.
4. **Do not trust URL parameters.** Whitelist status and bound positive page numbers server-side.
5. **Avoid N+1 reads.** Use one paged posts query plus one bounded post-channel query.
6. **Do not join private discovery inventory.** Destination names are unnecessary for the initial list and may become unreadable after channel deselection for regular members.
7. **Do not expose media.** No public bucket, raw path, full image download, or long-lived signed URL in list rows.
8. **Display local time deliberately.** Store UTC, format on the server using the resolved organization timezone, and visibly identify that timezone.
9. **Use deterministic ordering.** Add `id DESC` after `created_at DESC` so equal timestamps do not shuffle between pages.
10. **Treat offset pagination as an MVP tradeoff.** Concurrent inserts can shift pages; move to `(created_at, id)` keyset pagination when volume or concurrency justifies it.
11. **Do not add speculative schema.** Existing indexes support the initial feature. Add migrations only after a demonstrated correctness or performance need.
12. **Keep the page server-first.** URL links cover filters and pagination; do not add client state, effects, or a browser Supabase client without a concrete requirement.
13. **Handle optional/malformed historical data defensively.** Missing title, caption, schedule, or destinations must render safely even though finalized Step 3 posts are constrained.
14. **Preserve Unicode.** React renders provider/user text; PowerShell must remain read-only for any diagnostic involving persisted text.
15. **Keep dev and build outputs isolated.** Validate the live page after the production build, not only the build command.
16. **Do not log sensitive evidence.** Aggregate counts and generic status labels are enough; omit IDs, captions, paths, emails, signed URLs, and provider metadata.
17. **Do not create false affordances.** No clickable row, detail link, edit, cancel, retry, or delete control until its behavior and authorization are implemented.
18. **Keep Step 4 read-only.** Any mutation discovered during implementation must be separately scoped and security-reviewed rather than slipped into the list feature.

## Lessons from Earlier Steps Applied Here

- Same-table RLS subqueries caused recursion; Step 4 relies on the existing security-definer membership helpers and does not rewrite policies casually.
- UI hiding is not privacy. RLS remains authoritative, and queries still use explicit `org_id` scoping.
- Out-of-band changes and stale routes caused incorrect UI; the list is server-fresh and Step 3 already revalidates `/dashboard` after finalization.
- Sharing `.next` between development and build corrupted chunks; `.next-dev` and `.next` must remain isolated and post-build reload is mandatory.
- PowerShell JSON writes corrupted Unicode; diagnostics must not write persisted text.
- Platform/provider identifiers must not appear in operator-facing lists or logs.
- Mobile layouts previously compressed under the desktop sidebar; Step 4 must be validated at 390 px with `min-w-0`, wrapping/truncation, and full-size touch targets.
- Stale accessibility state and duplicate controls were caught only through browser testing; Step 4 state navigation must be tested through the accessibility tree, not screenshots alone.
- Build success is not runtime proof. Completion requires authenticated browser, RLS, responsive, reload, and persisted-count evidence.
- Repository status cannot be inferred from Git because Git is not initialized; direct inspection and progress records are the current audit trail.

## Documentation Protocol

For every sub-step A–F:

1. **Before implementation**
   - Set the exact sub-step and focus in `docs/PROGRESS.md`.
   - Re-read the relevant plan section and applicable skill guidance.
   - Record any scope change before coding.

2. **After implementation**
   - Record exact files and symbols added/changed.
   - Record security and architecture decisions, including explicit non-goals.
   - Record code-review findings and any defects fixed.
   - State the next sub-step in order.

3. **After validation**
   - Record tests, type-checks, build, diagnostics, browser dimensions/states, and persistence/RLS evidence separately.
   - Never collapse “implemented,” “type-checked,” “built,” “deployed,” and “browser-verified” into one status.

4. **If interrupted**
   - Update an existing session note with current sub-step, completed evidence, unresolved issue, and exact next action.
   - Do not create unnecessary session files.

5. **When an error or unexpected behavior occurs**
   - Fix and review it.
   - Record durable, repeatable prevention guidance in `/memories/repo/local-development.md`.
   - Record feature-specific defects and evidence in `docs/PROGRESS.md`.

6. **For schema changes**
   - No migration is currently planned.
   - If one becomes necessary, create it through Supabase CLI and record filename, review, local application, remote application, and verification as distinct states.

7. **Privacy of documentation**
   - Do not store user IDs, emails, post captions, group names/IDs, storage paths, signed URLs, media, tokens, or credentials.
   - Use aggregate counts and generic scenario labels.

## Definition of Done

Step 4 is complete only when an authenticated organization member can view a fresh, paginated, filterable list of finalized posts with accurate persisted post-state labels, destination counts, and organization-local schedule summaries; technical drafts and sensitive fields remain hidden; all reads are explicitly tenant-scoped under RLS; no media, delivery, or WAHA work occurs; loading/empty/error/populated states are accessible and responsive; all package checks and the production build pass; and the browser regression matrix passes after reload at mobile, tablet, and desktop widths.
