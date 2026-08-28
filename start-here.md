# Start Here: PopaPost Agent Handoff

> Last updated: August 28, 2026
> Audience: AI coding agents and engineers entering the repository
> Goal: obtain enough verified context to start useful work without reopening settled decisions or endangering real delivery data

## First Principle

Do not start by coding from this document alone. Use it to route quickly to the
code and evidence that own the requested behavior. Plans explain intent; current
code, migrations, runtime state, and focused checks prove reality.

## Current Checkpoint

- Repository: private `zeeshan-io/popapost`.
- Branch: `main`.
- Last pre-handoff baseline: `4093635` (`docs: adopt owner-only MVP launch plan`).
- Product: WhatsApp-group scheduling MVP for non-profits.
- Implemented: onboarding, channel sync/selection, post create/list/edit,
  Calendar/Agenda, database-fenced delivery worker, Docker packaging.
- Planned next: owner-only self-service WhatsApp connection and outage safety.
- Collaboration: exactly one supported owner/operator per organization.
- Domain: `popapost.com` through Cloudflare; DNSSEC enabled.
- Allocated hostnames: `staging.popapost.com`, `app.popapost.com`; no record until
  the corresponding real origin exists.
- Local Supabase: not initialized; `supabase/config.toml` is absent.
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

Step 7A is complete. Step 7B Team/permissions is deliberately deferred. The next
engineering slice is Step 7C preparation and implementation:

1. Complete remaining Cloudflare account controls outside the repository.
2. Start Docker Desktop.
3. Run `npx supabase init` to create tracked local configuration.
4. Start local Supabase and run the full migration chain from empty state.
5. Reset it again to prove reproducibility.
6. Add owner-only connection/session schema and authorization helpers.
7. Add versioned policy acceptance without account identity.
8. Extend the WAHA adapter for sanitized session lifecycle, QR, and pairing code.
9. Introduce opaque per-organization session routing.
10. Add direct negative authorization, cross-org, privacy, and lifecycle tests.
11. Provision hosted staging only before the first HTTPS pairing proof.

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
- Initial collaboration is one owner/operator per organization.
- Team, invitations, admins/members, and five capabilities are post-MVP.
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