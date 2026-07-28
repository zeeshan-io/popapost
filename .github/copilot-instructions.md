# PopaPost — Copilot Instructions

> Auto-loaded at the start of every Copilot conversation for this workspace.

## Project Overview

PopaPost is a "Create Once, Publish Everywhere" scheduling platform for non-profits. Operators create events/announcements once and schedule delivery to WhatsApp groups, Instagram, Facebook, websites, and mobile apps.

**Tech stack**: Next.js 15 (App Router) + React 19 + Tailwind CSS 4 + shadcn/ui + Supabase + Turborepo + WAHA (WhatsApp)

**Monorepo structure**:
- `apps/web/` — Operator dashboard (`@popapost/web`, port 3000)
- `packages/core/` — Shared types, delivery state machine, publication model
- `packages/adapter-whatsapp/` — WAHA HTTP calls, group discovery, send logic
- `packages/ui/` — Shared UI components (shadcn/ui based)
- `supabase/migrations/` — All SQL migrations
- `supabase/functions/` — Edge Functions (dispatch-delivery, etc.)

## Before Starting Work

1. **Read `docs/PROGRESS.md`** — single source of truth for what's done, in-progress, and next
2. **Read `/memories/repo/local-development.md`** — known pitfalls, lessons, and WAHA setup
3. **Scan `/memories/session/`** — may contain session-specific working state
4. **Check recent migrations** in `supabase/migrations/` — understand current DB schema
5. Use the `where-we-left-off` skill if resuming after a break

## Critical Rules

### Mistakes & Lessons (ALWAYS INVOKED)
- After every error, bug, or unexpected behavior: record it in `/memories/repo/local-development.md` under "## Mistakes to avoid"
- Before starting any task: read the mistakes section to avoid repeating known issues
- This is non-negotiable. Every session must check and update lessons.

### Security & Privacy
- **Never commit secrets** — API keys, WAHA credentials, WhatsApp identifiers, phone numbers
- **org_id on every table** — multi-tenant RLS from day one
- **Never expose service_role key** to browser/client code
- **All Storage buckets are private** unless explicitly decided otherwise
- **Validate at system boundaries** — Edge Functions verify auth before calling WAHA

### PowerShell & File Paths (Windows)
- **ALWAYS use `-UseBasicParsing`** with `Invoke-WebRequest`/`Invoke-RestMethod`
- **ALWAYS use `-LiteralPath`** for any path containing `[slug]` or square brackets
- **Set env vars in the same terminal session** that runs node — they don't persist across terminals

### Architecture
- **Adapters are thin** — WAHA HTTP calls live in `packages/adapter-whatsapp`, not in pages or actions
- **Domain logic in packages** — `packages/core` owns types, state machines, validation
- **Edge Functions are workers** — they receive a delivery ID, fetch details, call the adapter, write result
- **Never call WAHA from the browser** — always through server actions or Edge Functions

### Design System
- Use shadcn/ui components from `packages/ui`
- Design tokens in Tailwind config — no hardcoded hex colors in JSX
- Mobile-responsive by default

## Key Decisions (DO NOT RE-ASK)

| Decision | Choice |
|----------|--------|
| Product name | PopaPost |
| GitHub | `zeeshan-io/popapost` (private, AGPL public later) |
| Framework | Next.js App Router |
| UI | shadcn/ui + Tailwind CSS |
| Backend | Supabase (new dedicated project) |
| Auth/tenancy | Supabase Auth + org_id multi-tenant + RLS |
| Monorepo | Turborepo + pnpm |
| WhatsApp | WAHA GOWS engine, Docker localhost:8888 |
| Scheduling | Supabase pg_cron → Edge Function → WAHA |
| Schema approach | Incremental, org_id from day one |
| License | AGPL-3.0 (when public) |
| MVP scope | WhatsApp group scheduling only |

## WAHA / WhatsApp Quick Reference

- Endpoint: `http://127.0.0.1:8888`
- Engine: GOWS (browserless, no Chromium)
- Session: `default` (must be started after container restart)
- API key: `$env:WAHA_TEST_API_KEY` (extract from container if lost)
- Group discovery: `GET /api/default/groups` — response uses `Name`/`JID`/`ParticipantCount`
- Send image: `POST /api/sendImage` — body includes `session`, `chatId`, `file.data` (base64), `caption`
- Corporate trust: AMD Corporate Root CA in Docker trust store (`SSL_CERT_FILE`)
- Phone-number pairing works; custom device names break it
