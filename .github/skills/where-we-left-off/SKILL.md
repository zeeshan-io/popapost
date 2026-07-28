---
name: where-we-left-off
description: "Invoke when resuming work after a break or when asked where we left off, continue, pick up, catch up, status, next steps, re-orient, or reload context. Reconstructs state from progress docs, scoped memories, Git changes, current code, and task-relevant architecture while preserving unrelated work and avoiding stale assumptions."
---

# Where We Left Off — Context Recovery Skill

## Purpose

This skill is invoked when resuming work after a break. It ensures the AI agent (or human) fully understands:
1. What has been built so far
2. What is currently in progress
3. What the next immediate steps are
4. Key decisions already made (so they are not re-asked)

## Product Context

**Product:** "Create Once, Publish Everywhere" scheduling platform for non-profits (working name TBD — see `docs/Naming_Brief.md`)

**MVP:** WhatsApp group scheduling with calendar UI. One operator creates an event, uploads an image, writes a caption, picks destination groups, and schedules delivery.

**Unique differentiator:** The only tool that schedules messages to existing WhatsApp groups.

**Target users:** Non-profits and community organizations (religious institutions, food banks, youth clubs, sports leagues).

## Current App Map

```
apps/
  web/                  → Next.js App Router (operator dashboard, calendar, upload)
packages/
  core/                 → shared types, delivery state machine, publication model
  adapter-whatsapp/     → WAHA HTTP calls, group discovery, send logic
  adapter-squarespace/  → (phase 2) website posting
  adapter-instagram/    → (phase 2) Meta Graph API
  adapter-forms/        → (phase 3) custom form builder
supabase/
  migrations/           → Postgres schema, RLS policies
  functions/            → Edge Functions (dispatch-delivery, etc.)
```

**Monorepo tool:** Turborepo with pnpm workspaces.

On Windows, use literal-path handling for directories such as `[slug]`.

## Tech Stack (Decided)

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | Next.js App Router | Operator dashboard |
| UI | shadcn/ui + Tailwind CSS | Match Figma reference |
| Monorepo | Turborepo + pnpm | Plugin architecture |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions, Cron) | Multi-tenant from day one |
| WhatsApp | WAHA GOWS engine, Docker, localhost:8888 | Proven — delivery + scheduling tests passed |
| Auth model | Supabase Auth + org_id tenancy | RLS on every table |
| Schema approach | Incremental — add tables per feature | org_id on everything from start |

## Evidence Precedence

When sources disagree, prefer:

1. Current runtime/logs and authoritative persisted state
2. Current code plus the full ordered migration chain
3. `docs/PROGRESS.md` and current architecture/system documents
4. Repository memory lessons (`/memories/repo/local-development.md`)
5. Session memory and historical plans

Memory and comments are leads, not proof. Verify completed claims against code, migrations, and tests when they affect the next task.

## Execution Protocol

When this skill is triggered, the agent MUST complete the following scoped recovery steps **before** writing code or changing repository state. Read-only inspection is part of recovery.

---

### Step 1: Establish Repository State

```
Read docs/PROGRESS.md (if exists)
Read /memories/repo/local-development.md
List /memories/session/
Inspect git status, diff summary, and recent changed paths
List workspace root to confirm monorepo structure exists
```

Read session files relevant to the requested feature or recently changed paths. Do not blindly load every historical plan. Never reset, clean, stash, or rewrite unrelated dirty-tree work.

---

### Step 2: Determine the Requested Domain

```
Map the request to the owning app/package, external services, and schema.
Load the specialized skills that apply (grill-me for decisions).
```

Examples:
- UI/dashboard → `apps/web`
- WhatsApp adapter → `packages/adapter-whatsapp`
- Scheduling/delivery → `supabase/functions` + `packages/core`
- Schema → `supabase/migrations`
- Architecture decisions → `/grill-me`

---

### Step 3: Read Task-Relevant Architecture

```
Always: docs/POC_Plan.md for proof results and constraints
Always: docs/Initial_Research.md for WAHA capabilities and limitations
Naming: docs/Naming_Brief.md
Schema: supabase/migrations/ (ordered)
Scheduling: schedule-proof.mjs (proven pattern)
```

Read only what the current task requires. If a referenced document is stale, record the discrepancy instead of silently following it.

---

### Step 4: Inspect Current Implementation

Start from changed files and symbols related to the request. Check:

```
- Turborepo workspace structure (turbo.json, package.json workspaces)
- Next.js app pages/routes
- Supabase migrations in order
- Edge Functions
- Adapter packages
- Docker/WAHA container state (docker ps)
- Environment variables needed
```

Do not infer database state from a historical CREATE statement or an architecture comment alone.

---

### Step 5: Scan Unfinished Markers Narrowly

```
Search TODO|FIXME|NEXT|PLACEHOLDER|WIP in the relevant files/directories only.
```

Treat markers as clues. Confirm whether they remain current before presenting them as pending work.

---

### Step 6: Synthesize & Present

After gathering all context, present a concise summary:

```markdown
## Current Status

**Phase**: [current phase name]
**Last Completed**: [what was finished last]
**Currently In Progress**: [what's partially done]
**Blocked On**: [any blockers or decisions needed]
**Working Tree**: [relevant modified/untracked files; unrelated work preserved]

## Next Steps (in order)
1. [immediate next action]
2. [following action]
3. [etc.]

## Key Decisions (already made — do NOT re-ask)
- [decision 1]
- [decision 2]
- [etc.]
```

---

### Step 7: Continue or Clarify

If the user explicitly asked to continue and the next action is unambiguous, proceed after the summary. Use `/grill-me` format only when a real product/security decision or missing information blocks safe progress.

---

## Important Rules

- **DO NOT start coding until the scoped recovery steps are complete.**
- **DO NOT re-ask questions that have already been answered** (check session memory + docs).
- **DO NOT guess** — if a file referenced in session memory doesn't exist yet, that's useful signal (it hasn't been created yet).
- **DO NOT disturb unrelated working-tree changes.**
- **If session memory is empty**, use progress docs, repository lessons, Git state, and current code.
- Distinguish `implemented`, `type-checked`, `built`, `deployed`, and `manually verified`; do not collapse them into "done."

---

## Key Decisions Already Made (DO NOT RE-ASK)

| Decision | Choice | Date |
|----------|--------|------|
| WhatsApp transport | WAHA GOWS engine, self-hosted Docker | July 17, 2026 |
| WAHA localhost port | 8888 (container-internal 3000) | July 17, 2026 |
| Scheduling backend | Supabase pg_cron → Edge Function → WAHA | July 23, 2026 |
| Supabase project | New dedicated project (NOT the MK one) | July 23, 2026 |
| Web framework | Next.js App Router | July 24, 2026 |
| Monorepo | Turborepo + pnpm | July 24, 2026 |
| Auth/tenancy | Supabase Auth + org_id multi-tenant, RLS everywhere | July 24, 2026 |
| UI library | shadcn/ui + Tailwind CSS | July 24, 2026 |
| Schema approach | Incremental (add per feature), org_id from day one | July 24, 2026 |
| WAHA hosting (dev) | Local Docker, deferred to VPS post-pilot | July 24, 2026 |
| MVP scope | WhatsApp group scheduling only (no IG/FB/Squarespace yet) | July 24, 2026 |
| Product name | TBD — brainstorm parked in docs/Naming_Brief.md | July 24, 2026 |
| MK pilot | After WhatsApp MVP: event → app + Squarespace + WhatsApp | July 24, 2026 |

## Proofs Completed

| Proof | Result | Date | Evidence |
|-------|--------|------|----------|
| WhatsApp delivery (image + caption to existing group) | PASSED | July 17, 2026 | docs/POC_Plan.md |
| Scheduled delivery (2 timed sends, +15min/+75min) | PASSED | July 24, 2026 | schedule-proof.mjs output in docs/POC_Plan.md |

## Files This Skill Depends On

| File | Purpose |
|------|---------|
| `/memories/repo/local-development.md` | Durable repository pitfalls and verified lessons |
| `/memories/session/*.md` | Temporary working state, decisions, blockers |
| `docs/PROGRESS.md` | Phase completion tracker (create when implementation starts) |
| `docs/POC_Plan.md` | Proof results and constraints |
| `docs/Initial_Research.md` | WAHA capabilities, architecture, limitations |
| `docs/Naming_Brief.md` | Product naming brainstorm |
| `supabase/migrations/` | Applied DB changes |
| `schedule-proof.mjs` | Proven timer → WAHA delivery pattern |

---

## Maintenance

At the **end of every working session**, the agent MUST:
1. Update the relevant existing session note when temporary context materially changed; do not create unnecessary files.
2. Update `docs/PROGRESS.md` for implementation, verification, deployment, or phase changes.
3. Add concise repository lessons to `/memories/repo/local-development.md` only for durable, repeatable discoveries.
4. Record unfinished work in progress/session documentation; add code TODOs only when a local code marker is genuinely useful.
