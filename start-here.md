# Start Here: PopaPost Agent Handoff

> Last updated: December 5, 2026
> Audience: AI coding agents and engineers entering the repository
> Goal: obtain enough verified context to start useful work without reopening settled decisions or endangering real delivery data

## First Principle

Do not start by coding from this document alone. Use it to route quickly to the
code and evidence that own the requested behavior. Plans explain intent; current
code, migrations, runtime state, and focused checks prove reality.

## Current Checkpoint

- December 5: web release `666368cf14bb6249` adds group/time clash warnings
  across all sender numbers, with explicit acknowledgement before continuing.
  It uses a tenant-scoped read-only check; no migration or schedule changes.
  Public health and the real cross-number warning passed. The scheduler, WAHA,
  public website and Covenant were not restarted. See the latest progress entry.

- December 3: the independent static website is live at https://popapost.com.
  Its source and deployment are in `apps/marketing` and `deploy/marketing`.
  The authenticated Masjid app and enabled continuous worker remain separate.
  See [website operations](deploy/marketing/README.md) and the latest progress
  entry. Covenant is independently managed by its own project chats; this
  repository only documents shared-host boundaries.

- November 25 deployment supersedes older hosting snapshots below: the existing
  Masjid hostname runs on Contabo, with the laptop public app/tunnel stopped.
  Existing hosted accounts/data are retained. Web/private WAHA passed host reboot;
  one hosted number is working with an approved group. The user confirmed the
  first authorized cloud test arrived once, and the paired session recovered
  after a provider restart. Continuous dispatch is enabled and healthy; do not
  rerun that test. The latest web release includes loading feedback, branded
  sharing metadata and the persistent Server Actions key fix. Start with
  [current VPS state](docs/CONTABO_MIGRATION.md)
  and the newest [progress entry](docs/PROGRESS.md).

- Latest UI: Content library, Month/Week/Agenda planner, shared posting times with
  date overrides, text-only and native JPEG/PNG posters. Popapost is the primary
  product brand; Masjid Khadijah is secondary workspace identity. Automatic
  dispatch remains paused locally. See [planner scope](docs/CONTENT_MONTHLY_PLANNER.md)
  and [November 24 launch checklist](docs/LAUNCH_NOVEMBER_24.md).
- Separate user-requested Figma logo chat: `01a20bc7-e306-7bc1-b6b8-e7b477b825a9`.
  Do not treat its proposals as approved or edit its assets concurrently.

- Current requirements: [Masjid Khadijah cloud release](docs/MASJID_KHADIJAH_CLOUD_RELEASE.md).
  Daily WhatsApp scheduling at `masjidkhadijah.popapost.com`, unattended cloud
  operation, number replacement, and owner-managed administrators now come first.
  This supersedes the older decision to defer Team/invitations until after MVP.
- Multiple connected numbers per organization, sender selection per post, and
  future paying masjid tenants are required. The prior single-number restriction
  is superseded. [Hosting/cost research](docs/WHATSAPP_HOSTING_COST_RESEARCH.md)
  compares the existing Cloudflare/Vercel/Supabase accounts and alternatives.
- Repository: `zeeshan-io/popapost` (GitHub reported public on November 23).
- Source baseline: `main` at `5ef3ca2`; new preparation branch
  `codex/masjid-cloud-release`.
- Last pre-handoff baseline: `4093635` (`docs: adopt owner-only MVP launch plan`).
- Product: WhatsApp-group scheduling MVP for non-profits.
- Implemented: onboarding, channel sync/selection, post create/list/edit,
  Calendar/Agenda, database-fenced delivery worker, Docker packaging.
- Multiple sender selection, owner connection lifecycle/group approval, and
  outage holds/recovery are implemented locally. Two distinct test numbers are paired; owner-approved group metadata caching,
  discovery and both authorized test receipts are verified. Cloud operation and
  owner notifications remain next.
- Owner-managed administrator invitations/removal and publishing authorization
  are implemented and verified locally. The hosted pilot has not received the
  team migration. See [local testing](docs/LOCAL_DEVELOPMENT.md).
- Domain: `popapost.com` through Cloudflare; DNSSEC enabled.
- Allocated hostnames: `staging.popapost.com`, `app.popapost.com`; no record until
  the corresponding real origin exists.
- Hostname binding and private same-origin poster previews pass local production-
  mode checks. Configure real hosted org IDs before the OVH trial.
- Local Supabase: `popapost-local`, dedicated ports 55630-55634. All 27 migrations are applied locally; no reset over paired data. The baseline 17-migration chain was proved twice before new work.
- First explicitly authorized Home Affairs JPEG/caption test was submitted once
  and accepted; local post shows sent. Owner confirmed receipt.
  Continuous dispatch remains OFF; never rerun that submitted test.
- Second-number Home Affairs test also submitted once; two distinct WhatsApp
  accounts verified transiently. Continuous sending stays OFF.
- Hosted staging/production: not proven.
- August 28 runtime snapshot: Docker Desktop stopped, delivery worker count zero.

Snapshots become stale. Re-run the state checks below before acting.

## First Ten Minutes

1. Read this file completely.
2. Run:

   ```powershell
   git status --short
   git log -5 --oneline --decorate
   git remote -v
   ```

3. Read [docs/PROGRESS.md](docs/PROGRESS.md), especially its current phase,
   Step 7 section, incidents, next steps, and decisions.
4. Read the latest migrations under [supabase/migrations](supabase/migrations).
5. If repository memory is available in the agent environment, read
   `/memories/repo/local-development.md` and list `/memories/session/`.
   Memory is not part of GitHub and is supporting context, never primary proof.
6. Load the specialized skill for the task:
   - backend, Supabase, delivery, or WAHA: `backend-development` and `supabase`;
   - UI/pages/components: `ui-development`, then [DESIGN.md](DESIGN.md);
   - resume/status: `where-we-left-off`;
   - unresolved architecture/product decision: `grill-me`.
7. Start from the narrowest owning file, neighboring test, or failing command.
8. State one local hypothesis and one cheap falsifying check before editing.

## Evidence Precedence

When anything conflicts, use this order:

1. Current runtime, logs that are safe to inspect, and authoritative persisted state.
2. Current code plus the full ordered migration chain.
3. [docs/PROGRESS.md](docs/PROGRESS.md).
4. [everything-technical-abut-this.md](everything-technical-abut-this.md).
5. Active implementation plans and runbooks.
6. [everything-about-this.md](everything-about-this.md).
7. Historical proof/research documents and memory.

Never infer current schema from only the initial migration. Never infer
implemented behavior from an approved plan.

## Required Reading By Task

| Task | Read first | Then inspect |
|---|---|---|
| Product direction | [everything-about-this.md](everything-about-this.md), [docs/PROGRESS.md](docs/PROGRESS.md) | Relevant active plan |
| Current architecture | [everything-technical-abut-this.md](everything-technical-abut-this.md) | Current code and all relevant migrations |
| Step 7 connection work | [docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md](docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md) | Adapter, server orchestration, latest migrations |
| Supabase/RLS | [docs/PROGRESS.md](docs/PROGRESS.md), Supabase skill | Complete migration chain, not one file |
| Delivery worker | [packages/delivery-worker/README.md](packages/delivery-worker/README.md) | `packages/core/src/delivery.ts`, worker source, delivery migrations |
| UI work | [DESIGN.md](DESIGN.md), UI skill | Existing route components and `packages/ui` |
| Deployment | [docs/MVP_DEPLOYMENT_CHECKLIST.md](docs/MVP_DEPLOYMENT_CHECKLIST.md) | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), Compose, Dockerfiles |
| Incident/recovery | [docs/OPERATIONS.md](docs/OPERATIONS.md) | Current aggregate runtime/database state |
| Historical WhatsApp constraints | [docs/POC_Plan.md](docs/POC_Plan.md) | [docs/Initial_Research.md](docs/Initial_Research.md) |

## Active Direction

The [November release scope](docs/MASJID_KHADIJAH_CLOUD_RELEASE.md) governs new
work. The local baseline and Step 7B Team foundation are now verified. Do not
repeat initialization or use pilot data for schema experiments. Next:

1. Complete remaining Cloudflare account controls outside the repository.
2. Start only the isolated Popapost stack when needed; use `docs/LOCAL_DEVELOPMENT.md`.
3. Add multiple owner-managed connection/session records and versioned policy acceptance.
4. Extend the WAHA adapter for sanitized lifecycle, QR, and pairing-code APIs.
5. Persist the chosen sender/generation per schedule; replace the global default session.
6. Add privacy-minimizing group approval, readiness holds, cancellation/recovery, and alerts.
7. Prove negative authorization, cross-org boundaries, lifecycle races, and no-resend behavior.
8. Scope the Masjid hostname to its organization before hosting. Complete Auth origins and email-confirmation checks.
9. Use the owner's available dedicated test number/group when the pairing screen is ready.
10. Buy OVH only near final cloud verification, with explicit purchase authorization. No purchase is authorized yet.

Do not use the pilot Supabase project as the first target for new authorization
or connection migrations.

## Settled Decisions: Do Not Re-ask

- Product name is PopaPost.
- MVP channel is WhatsApp groups only.
- Existing manually created groups must remain existing groups.
- Next.js App Router, React, Tailwind, shared shadcn-style UI, Supabase, pnpm,
  and Turborepo are selected.
- WAHA GOWS is the proven transport; it is unofficial and carries restriction risk.
- Browser code never calls WAHA.
- Every tenant boundary uses `org_id` and RLS.
- Elevated Supabase credentials are worker-only.
- Provider acceptance is `submitted`, not recipient delivery.
- Submitted or ambiguous post-dispatch work is never automatically retried.
- Owner-managed administrator invitations/removals are locally verified. A
  general capability catalog is still deferred. Do not manually promote hosted
  memberships to bypass the invitation flow or the pending migration rollout.
- `popapost.com` uses Cloudflare Registrar and DNS.
- Staging and production names remain without records until real origins exist.
- Initial hosted topology is one modest Docker-capable host; do not split the web
  tier merely for fashion or deploy WAHA publicly.

## Security And Privacy Invariants

### Secrets

- Never print, paste into chat, commit, screenshot, or expose secret values.
- Never put a real value in an `.env.example` file.
- `deploy/env/worker.env` is real and ignored; do not read or report its values.
- `apps/web/.env.local` may contain only browser-public Supabase values and
  server-only WAHA settings, never an elevated Supabase key.
- Verify protected Supabase keys through Node/server-side clients, not PowerShell
  `Invoke-WebRequest`, which can appear browser-like to Supabase.
- If a secret value is surfaced, contain it, remove it, rotate it, and document
  the lesson without recording the value.

### WhatsApp data

- Do not log or commit phone numbers, JIDs, message IDs, group inventory, QR
  payloads, pairing codes, captions, provider responses, or session credentials.
- Do not inspect WAHA startup logs casually; they may expose credentials or IDs.
- Incoming chats/messages/contacts/participants are outside the MVP and must not
  be persisted.
- Only explicitly approved outbound groups may remain after Step 7 discovery.

### Authorization

- UI hiding is not authorization.
- Resolve identity and organization server-side, then enforce the same boundary
  in RLS/RPC logic.
- New connection, discovery, hold, recovery, logout, and disconnect operations
  are owner-only.
- Existing broad owner/admin checks are compatibility debt. Do not copy them into
  new Step 7 code.
- The current release must centralize administrator publishing authorization and
  enforce removal at server/database boundaries; sensitive account/number and
  administrator-management operations remain owner-controlled.
- Do not manually promote an admin/member as an operational workaround.

### Delivery

- Never casually start the worker. It can submit overdue eligible work.
- Before a worker run, verify exact target/content outside logs, current UTC,
  WAHA readiness, one worker chain, and no competing scheduler.
- Persist dispatch start before the provider call.
- Do not retry `submitted` or ambiguous post-dispatch work.
- Provider acceptance must remain distinct from recipient delivery.

## Engineering Boundaries

- Framework-independent types, validation, state machines, and reusable
  invariants belong in `packages/core`.
- WAHA HTTP request/response handling belongs in `packages/adapter-whatsapp`.
- Delivery orchestration belongs in `packages/delivery-worker` behind injected ports.
- Next.js auth/request context, server orchestration, route actions, and page
  composition belong in `apps/web`.
- Generic presentational primitives belong in `packages/ui`; they never fetch data.
- Database changes are forward-only migrations under `supabase/migrations`.
- Adapters stay thin; pages/actions do not directly implement provider protocols.

## UI Rules

Before UI work, read [DESIGN.md](DESIGN.md).

- Use `@popapost/ui` primitives and semantic Tailwind tokens.
- No hardcoded hex colors in JSX.
- No raw Tailwind gray palette, dashboard gradients, or card shadows.
- Cards are flat, bordered, and at most 8px radius unless the system specifies otherwise.
- Mobile-first; validate at 390px and 1440px.
- Minimum mobile touch target is 44x44px.
- Provide loading, empty, error, disabled, focus, keyboard, and reduced-motion states.
- Keep app-specific composition in `apps/web`, not `packages/ui`.

## Database Rules

- Read every migration affecting a table/function before changing it.
- Never edit an already applied migration.
- Create migrations through `npx supabase migration new <name>`.
- All new tenant tables require `org_id`, RLS, constraints, and explicit grants.
- Avoid recursive membership RLS; use carefully scoped security-definer helpers.
- Security-definer functions require a fixed empty `search_path`, explicit
  qualification, input validation, and restrictive grants.
- Test RLS with owner, non-owner, cross-org, anonymous, and service-role cases as applicable.
- Test local reset before any hosted migration application.

## Windows And Tooling Rules

- Use `-LiteralPath` for paths containing square brackets such as `[postId]`.
- Set environment variables in the same terminal that launches Node.
- Use `npx supabase`; the CLI is not a workspace dependency.
- Probe a port before starting Next.js.
- Never run two Next development servers from the same app; they share `.next-dev`.
- Never run `next build` while a development server uses the same output path.
  This repository separates `.next-dev` and `.next`, but concurrent dev servers
  can still conflict.
- Use visible compact JSON for critical PowerShell evidence; blank output is not proof.
- Keep PowerShell diagnostics read-only for provider text to avoid Unicode corruption.

## Change Workflow

1. Establish clean/dirty Git state and preserve unrelated user changes.
2. Identify the owning abstraction and nearest test or call site.
3. State one falsifiable hypothesis and one cheap check.
4. Make the smallest grounded edit.
5. Immediately run the narrowest executable validation.
6. Repair the same slice before widening scope.
7. Run broader tests based on blast radius.
8. Update [docs/PROGRESS.md](docs/PROGRESS.md) with implementation and evidence.
9. Update deployment/operations docs when behavior changes.
10. Record a durable mistake in repository memory when available.
11. Review staged paths and scan for secrets before commit.
12. Do not commit or push unless requested or already part of the task.

## Validation Matrix

| Change | First validation | Final validation |
|---|---|---|
| Core domain | Focused Vitest file | Core tests + type-check |
| WAHA adapter | Focused adapter test | Adapter tests + type-check |
| Worker | Focused worker test | Worker tests + type-check; fake WAHA if behavior changed |
| Web server/read model | Web type-check | Production build + scoped browser behavior |
| UI | Web/UI type-check | 390px and 1440px browser/accessibility checks |
| Migration/RLS | Local reset + direct role tests | Repeated reset, then isolated hosted staging proof |
| Deployment | Compose normalization | Health, private ports, users, logs, restart/rollback proof |
| Documentation | Link and terminology scan | `git diff --check` and secret scan |

Standard commands:

```powershell
pnpm --filter @popapost/core test
pnpm --filter @popapost/adapter-whatsapp test
pnpm --filter @popapost/delivery-worker test
pnpm type-check
pnpm build
git diff --check
git status --short
```

There is no root `pnpm test` script and no web unit-test harness.

## Git And Release Safety

- Remote must remain `https://github.com/zeeshan-io/popapost.git` unless the
  repository is intentionally transferred.
- Repository-local Git identity is `zeeshan-io` with its GitHub noreply email.
- This repository selects the `zeeshan-io` Git Credential Manager account; do
  not alter VS Code Copilot authentication.
- Existing rollback references include `step-5-complete` and
  `step-6-post-pilot`.
- Never commit `.env`, Next output, Turbo output, `dist`, session volumes,
  certificates, private media, screenshots containing sensitive data, or logs.
- Before push, compare local HEAD, upstream, and `git ls-remote`.

## Documents That Can Mislead If Read Alone

- [docs/Initial_Research.md](docs/Initial_Research.md) is historical research. It
  discusses TanStack and WEBJS recommendations superseded by Next.js and GOWS.
- [docs/POC_Plan.md](docs/POC_Plan.md) describes proof setup, not production architecture.
- Completed Step 3/4/5 plans describe how those slices were built, not the current next task.
- Older text may mention Edge Functions as the sender. Current delivery is the
  persistent `packages/delivery-worker` process because hosted Supabase cannot
  reach private/loopback WAHA.
- Older decisions about Team/capability support are superseded by the owner-only
  MVP plan adopted August 6.
- Current code still has legacy owner/admin behavior in shipped flows; new Step 7
  work must follow the owner-only plan.

## End-Of-Session Handoff

Before stopping:

1. Update `docs/PROGRESS.md` with what was implemented, tested, and still blocked.
2. Update this file only when routing, safety rules, or the current next slice changes.
3. Update the two Everything documents when product or architecture materially changes.
4. Update deployment/operations docs when runtime procedures change.
5. Record durable mistakes in repository memory if available.
6. Report exact test/build results and anything not run.
7. Leave the worker stopped unless an explicitly reviewed run must remain active.

## Context Without The Original Chat

The raw conversation is intentionally not required and should not be committed.
These files are its durable, secret-free distillation:

- [everything-about-this.md](everything-about-this.md): why, history, product scope, decisions.
- [everything-technical-abut-this.md](everything-technical-abut-this.md): current implementation.
- [docs/PROGRESS.md](docs/PROGRESS.md): detailed chronological evidence.
- [docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md](docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md): next approved behavior.

If the task is unambiguous after reading and verification, proceed. If a genuine
product/security decision remains, use the `grill-me` workflow and ask one
question at a time with a recommendation.
