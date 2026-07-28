# Step 5 - Delivery Orchestration Implementation Plan

> Status: In progress - 5A/5B complete; 5C/5D started
> Planning date: July 28, 2026
> Owners: PopaPost engineering
> Governing guidance: `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`
> Prerequisite: scheduled-post editing is complete and must remain mutually exclusive with delivery materialization

## Goal

Reliably deliver each due scheduled post to each selected WhatsApp group exactly once as far as the provider contract permits, while preserving tenant isolation, private media, operator-visible state, and recoverability.

Step 5 owns delivery materialization, claiming, WAHA submission, delivery confirmation, retries, aggregate post state, cron invocation, observability, and operational recovery. Browser code never receives WAHA credentials, provider destination identifiers, or private Storage paths.

## Principles Reviewed

### Backend development

- Server Actions and Edge Functions are thin transport boundaries. Reusable state and retry rules remain in `@popapost/core`; WAHA HTTP details remain in `@popapost/adapter-whatsapp`.
- Every tenant row carries `org_id`; every query and mutation verifies organization consistency even when a service-role worker bypasses RLS.
- Database transactions own concurrency. Workers never implement correctness with a read followed by an unguarded write.
- Delivery creation and scheduled-post editing must lock the same parent `posts` row. Whichever transaction wins determines whether the post is editable or in delivery processing.
- Provider acceptance is `submitted`, not automatically `delivered`. A timeout after sending is ambiguous and must never be retried automatically.
- Service-role credentials and WAHA credentials exist only in the Edge Function/runtime secret store. Logs contain internal delivery IDs and safe classifications, never API keys, media, captions, phone numbers, group JIDs, or signed URLs.
- The shared WAHA session is rate-limited to at most one send every three seconds across overlapping worker invocations.

### UI development

- Step 5 first ships operational state through the existing Posts surface; it does not invent a delivery-control dashboard before the backend contract is stable.
- Reuse `@popapost/ui`, semantic tokens, accessible status text, and established mobile behavior. Color is never the only state signal.
- Define loading, partial-success, failure, retry-pending, and stale-data behavior before adding operator controls.
- Keep provider errors private. Operator messages are actionable and sanitized.
- Verify at 390 px and desktop with no horizontal overflow and at least 44 px mobile controls.

## Baseline and Decisions

The current schema has one `post_channels` row per destination and an empty `deliveries` table with `scheduled`, `claimed`, `submitted`, `delivered`, and `failed` states. The exercised baseline is one scheduled post, one destination, one private JPEG, and zero deliveries.

The following decisions are locked for implementation:

1. **Materialize at due time.** Delivery rows are created only when `post_channels.scheduled_at <= now()`. Until then, an authorized operator may edit the post.
2. **Serialize with editing.** The materialization RPC locks each due parent post with `FOR UPDATE` before inserting any delivery. The edit RPC already locks that same row and rejects any existing delivery.
3. **One logical delivery per destination.** Add a unique constraint on `deliveries.post_channel_id`. Retries reuse the same row and increment attempt metadata; they do not insert a second logical delivery.
4. **Lease claims.** Claims use `FOR UPDATE SKIP LOCKED`, a claim token, lease expiry, and bounded batches. Only the holder of the current token may record an outcome.
5. **Snapshot the send contract.** At materialization, persist the caption, private image path, provider destination, and platform needed for that send. Later channel discovery changes cannot redirect an already-materialized delivery.
6. **Submitted is ambiguous/non-retryable.** WAHA HTTP acceptance records the provider message ID and `submitted_at`. A timeout or connection loss after request dispatch enters an explicit ambiguous/non-retryable state represented by `submitted` plus sanitized diagnostic metadata.
7. **Delivery confirmation is separate.** A WAHA webhook or proven status lookup moves `submitted` to `delivered`. Until that boundary is implemented and verified, posts are not marked `sent` merely because WAHA accepted a request.
8. **Automatic retries are narrow.** Only failures proven to occur before provider submission are retryable, with bounded exponential backoff and jitter. Submitted/ambiguous attempts require reconciliation, never blind resend.
9. **Aggregate post state is transactional.** A post becomes `sent` only when every materialized destination is `delivered`. Any nonterminal or retryable delivery keeps it `scheduled`. Terminal mixed failure remains `scheduled` for the initial MVP and is surfaced as attention-required; adding a new post status requires a separate product/schema decision.
10. **One shared session throttle.** Overlapping workers coordinate through a database-backed WAHA session lease/rate-limit record; in-process sleep alone is insufficient.

## Target Flow

```mermaid
sequenceDiagram
    participant Cron as pg_cron
    participant Edge as dispatch-deliveries Edge Function
    participant DB as Postgres RPCs
    participant Store as Private Storage
    participant WAHA as WAHA adapter/API

    Cron->>Edge: authenticated invocation
    Edge->>DB: materialize_and_claim_due_deliveries(batch)
    DB->>DB: lock parent posts
    DB->>DB: insert idempotent delivery snapshots
    DB->>DB: claim with token + lease (SKIP LOCKED)
    DB-->>Edge: bounded claimed work
    Edge->>Store: download authorized private JPEG
    Edge->>DB: reserve shared WAHA send slot
    Edge->>WAHA: sendImage(snapshot)
    alt accepted with message ID
        Edge->>DB: mark submitted using claim token
    else proven pre-submit failure
        Edge->>DB: mark retryable failed with backoff
    else timeout/unknown outcome
        Edge->>DB: mark submitted/ambiguous; no automatic retry
    end
    WAHA-->>Edge: webhook/status confirmation
    Edge->>DB: mark delivered and recompute post aggregate
```

## Sub-steps and Review Gates

### 5A - Contract, state machine, and baseline

**Implementation**

- Reconcile `packages/core/src/delivery.ts` with the actual database states and define pure helpers for retry classification, lease expiry, attempt limits, and aggregate post outcome.
- Define explicit error classes: retryable pre-submit, terminal pre-submit, and ambiguous post-dispatch.
- Record the aggregate-only database baseline and migration history without exposing provider identifiers or content.
- Decide the exact WAHA acceptance response and delivery-confirmation mechanism from observed GOWS behavior before coding transitions.

**Tests and review**

- Unit-test every allowed and forbidden transition, retry boundary, attempt cap, and aggregate combination.
- Confirm no framework, Supabase, WAHA, timer, or UI imports enter core.
- Review naming so `submitted` is never presented as `delivered`.

**Documentation gate**

- Update `docs/PROGRESS.md` before work starts and after review with decisions, test count, evidence, blockers, and the exact next action.
- Record provider behavior separately as observed evidence, not assumption.

### 5B - Delivery schema and transactional RPCs

**Implementation**

Create one ordered migration that, after review, adds only the fields required by the agreed algorithm:

- unique `post_channel_id` for one logical delivery per destination;
- immutable send snapshots (platform, external destination, caption, image path);
- `attempt_count`, `next_attempt_at`, `claim_token`, `claim_expires_at`, `last_error_code`, and ambiguity metadata;
- timestamps/check constraints that agree with the core state machine;
- indexes for due materialization, claimable work, expired leases, and submitted reconciliation;
- an organization-scoped/shared-session rate-limit lease record;
- RPCs restricted to `service_role` for materialize/claim, reserve-send-slot, record-submitted, record-failure, release/expire claim, mark-delivered, and aggregate-post update.

The materialization path must:

1. select due scheduled destinations;
2. lock each parent `posts` row with `FOR UPDATE`;
3. re-check `posts.status = 'scheduled'` and no existing delivery conflict;
4. snapshot content/media/provider destination;
5. insert with conflict-safe idempotency;
6. claim eligible rows using `FOR UPDATE SKIP LOCKED`; and
7. return only the bounded worker contract.

**Things to be careful of**

- The edit and materialization functions must lock rows in the same order to avoid deadlocks.
- Do not cascade-delete delivery audit history through mutable channel inventory. Revisit existing foreign-key delete behavior before deployment.
- A stale worker cannot update a row after its lease is reclaimed; every outcome RPC checks delivery ID, claim token, current status, and organization.
- SQL exception text should not become the long-term application API. Prefer stable result/error codes from RPCs.
- Migration rollback/forward behavior must account for existing scheduled posts and the empty delivery baseline.

**Tests and review**

- Local transaction tests for duplicate materialization, concurrent claims, stale tokens, expired leases, cross-org IDs, edit-vs-materialize races, and shared-session throttling.
- Review SQL privileges: authenticated users retain read-only delivery access; only service-role worker RPCs mutate delivery rows.
- Apply locally, verify, then deploy remotely. Record created/reviewed/local-applied/remote-applied as separate facts.

### 5C - Thin worker contract and private media retrieval

**Implementation**

- Add `supabase/functions/dispatch-deliveries/` as a thin authenticated worker.
- Verify the cron/invocation secret before any service-role operation.
- Claim a small bounded batch, download each snapshotted JPEG from private Storage, validate size/signature defensively, and pass an adapter-safe payload onward.
- Configure deadlines and cancellation so each claimed item reaches one explicit outcome path.

**Things to be careful of**

- Edge Functions run on Deno while workspace packages are currently TypeScript packages designed for Node/bundlers. Prove import/build compatibility before sharing code; otherwise keep a tiny Edge transport and expose runtime-neutral source deliberately.
- Self-hosted WAHA at `127.0.0.1:8888` is not reachable from hosted Supabase Edge Functions. Choose and document a secure network path (self-hosted worker, tunnel/VPN, or reachable WAHA deployment) before remote end-to-end testing.
- Never log signed URLs, image bytes, captions, external destination IDs, or secret headers.
- Storage/download failure before WAHA dispatch is retryable; validation failure is terminal until operator intervention.

**Tests and review**

- Contract tests with fake RPC/Storage/adapter dependencies.
- Verify unauthorized invocation performs no reads, claims, or WAHA calls.
- Verify every claimed delivery is submitted, failed with a classified outcome, or safely left to lease expiry after process termination.

### 5D - WAHA adapter hardening and global rate limit

**Implementation**

- Keep `sendImage` in `packages/adapter-whatsapp`; add timeout support, response validation, and sanitized typed errors.
- Reject missing/unknown message IDs rather than returning the string `unknown` as success.
- Reserve the database-backed session slot before dispatch and enforce at least three seconds between sends across workers.
- Process each claimed batch serially unless the database rate limiter proves another ordering safe.

**Things to be careful of**

- HTTP status alone does not prove delivery.
- A request timeout may occur after WAHA accepted the message. Classify it as ambiguous/non-retryable.
- Do not place application retries inside the adapter; the worker and database own retry policy.
- Preserve Unicode captions and never write provider text through PowerShell diagnostics.

**Tests and review**

- Adapter tests for valid response, malformed response, 4xx, 5xx, connection refusal, timeout-before-dispatch where provable, and ambiguous timeout.
- Timed concurrency proof that overlapping workers never start sends less than three seconds apart.
- Live send tests require a consenting group and an explicit test marker; never use production content for validation.

### 5E - Retry, reconciliation, and aggregate post state

**Implementation**

- Add bounded exponential backoff with jitter for retryable pre-submit failures.
- Reclaim expired `claimed` rows only when no provider request could have been dispatched, or route uncertain cases to reconciliation.
- Implement WAHA delivery confirmation through a signed webhook or a documented status lookup keyed by provider message ID.
- Recompute the parent post under lock after every terminal delivery transition.

**Things to be careful of**

- Never automatically retry `submitted` or ambiguous outcomes.
- Webhooks are untrusted input: verify secret/signature, validate shape, look up internal state, and make replay idempotent.
- Late/out-of-order confirmations must not move a terminal row backward.
- Sanitize provider errors into stable internal codes plus bounded operator-safe summaries.

**Tests and review**

- Retry timing/attempt-cap tests, webhook replay tests, out-of-order transition tests, mixed-destination aggregate tests, and stale confirmation tests.
- Prove a post becomes `sent` only after every destination is `delivered`.

### 5F - Cron scheduling and operational observability

**Implementation**

- Schedule authenticated bounded invocations with `pg_cron` and stored secrets; do not embed credentials in migration text.
- Make overlapping cron invocations harmless through idempotent materialization, leases, and the session rate limiter.
- Add structured safe logs and aggregate diagnostics for due, claimed, submitted, delivered, retryable failed, ambiguous, expired-lease, and exhausted deliveries.
- Define operator runbooks for paused WAHA, expired claims, ambiguous submissions, replayed webhooks, and cron failure.

**Tests and review**

- Verify cron can invoke the deployed boundary without exposing secrets.
- Stop/restart the worker during a batch and prove recovery without duplicate send.
- Confirm diagnostics are organization-safe and contain no provider destination or media/content data.

### 5G - Operator-facing delivery summaries

**Implementation**

- Extend the existing Posts read model with bounded aggregate delivery counts only after the backend states are stable.
- Show Scheduled, Sending, Sent, and Attention required as derived presentation labels while preserving persisted post status semantics.
- Add a detail or retry control only if the authorization and retry contracts are complete. Retry must be an explicit server mutation for eligible `failed` rows, never a browser database update.
- Revalidate/refresh after worker outcomes in a deliberate way (navigation refresh initially; realtime only if justified).

**Tests and review**

- Verify loading, no-delivery, partial, delivered, failed, and stale-data states.
- Verify author/member/admin visibility and retry authorization separately.
- Browser-test keyboard flow, screen-reader labels, 390 px and desktop layout, and no horizontal overflow.

**Documentation gate**

- Record screenshots/accessibility evidence, query fields, privacy review, and any intentionally deferred controls.

### 5H - End-to-end concurrency, security, and recovery closeout

**Implementation and evidence**

Run a controlled consenting-group scenario from scheduled post through confirmation:

1. capture aggregate baseline;
2. create a future post through the production UI;
3. prove editing works before materialization;
4. race an edit against due materialization and prove exactly one transaction wins;
5. run overlapping workers and prove one logical delivery and one provider submission;
6. prove private media remains private and secrets/provider IDs never reach browser payloads;
7. confirm the provider message and transition to delivered;
8. verify the parent post becomes sent only after all destinations finish;
9. exercise one retryable pre-submit failure and one ambiguous outcome without duplicate send;
10. clean up disposable test data only where audit requirements permit.

**Final gates**

- Core/adapter tests, all package type-checks, Edge Function checks, migration verification, production web build, editor diagnostics, browser responsive checks, and post-build authenticated reload all pass.
- Local and remote migration histories match.
- No application 4xx/5xx or missing static assets occur in the final browser pass.
- `docs/PROGRESS.md` records implementation, review, deployment, runtime evidence, limitations, and exact next step toward Step 6.

## Documentation Protocol for Every Sub-step

For each sub-step, append one concise block to `docs/PROGRESS.md` containing:

- **Status:** Not started, In progress, Blocked, or Complete.
- **Implemented:** files, migrations, exported contracts, and intentional exclusions.
- **Reviewed:** security, tenancy, concurrency, privacy, accessibility, and design findings.
- **Validated:** exact tests/commands, counts, migration state, and runtime evidence.
- **Incidents:** symptom, root cause, repair, and prevention for every unexpected behavior.
- **Known limitations:** accepted risk with owner/follow-up, never an unqualified success claim.
- **Next action:** one exact executable next step.

Also update `/memories/repo/local-development.md` only for durable repository lessons or repeatable mistakes. Do not duplicate ordinary progress there. Never record secrets, tokens, external destination IDs, phone numbers, captions, or signed URLs in documentation.

## Primary Risks to Watch Throughout

- Duplicate WhatsApp sends caused by retries, lease races, or ambiguous timeouts.
- Editing and materialization observing different versions of the same post.
- Hosted Edge Function inability to reach local WAHA.
- Cross-tenant mutation through service-role code that omits explicit `org_id` checks.
- Mutable channel records redirecting a materialized delivery unless provider destination is snapshotted.
- Treating WAHA acceptance as delivery confirmation.
- Overlapping workers violating the one-send-per-three-seconds session limit.
- Cascades deleting audit records when channels/post destinations change.
- Unbounded provider errors or content leaking into logs and operator UI.
- Cron secrets embedded in SQL or browser-visible configuration.
- Error-message substring matching becoming an accidental internal API.
- Orphaned replacement media; include a separate bounded housekeeping design rather than coupling cleanup to delivery correctness.

## Explicitly Deferred

- Instagram, Facebook, website, and mobile-app adapters.
- Bulk retry, cancellation after materialization, and manual force-send.
- Making the Storage bucket public or exposing media thumbnails.
- Exactly-once claims across an external provider that offers no idempotency key. PopaPost provides database idempotency and conservative ambiguity handling; it must not claim stronger provider guarantees than WAHA supplies.
- Schedule/calendar UI beyond the aggregate status needed to operate Step 5.
