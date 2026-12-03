# PopaPost — Copilot Instructions

> Auto-loaded at the start of every Copilot conversation for this workspace.

## Project Overview

PopaPost is a "Create Once, Publish Everywhere" scheduling platform for non-profits. The implemented baseline schedules posts to explicitly approved existing WhatsApp groups. The November 23 owner request now prioritizes cloud operation at `masjidkhadijah.popapost.com`, sender replacement, and owner-managed administrators/invitations before fundraising integrations. Read `docs/MASJID_KHADIJAH_CLOUD_RELEASE.md`; it supersedes older owner-only scope statements. Instagram, Facebook, websites, mobile apps, and a general configurable-role system remain deferred.

**Tech stack**: Next.js 15 (App Router) + React 19 + Tailwind CSS 4 + shadcn-style Radix components + Supabase + Turborepo + WAHA (WhatsApp)

The owner also requires multiple connected numbers per organization with sender
selection per post and a path to paid service for other masjids. Older single-
number restrictions are superseded. See `docs/WHATSAPP_HOSTING_COST_RESEARCH.md`;
current Vercel/Supabase plans are Free. The user purchased Contabo; the public
web app and continuous scheduler run there. The user confirmed the first cloud
test arrived once, and the paired session recovered after restart. Do not rerun
that submitted test or assume the historical pilot pause is current. Read
`docs/CONTABO_MIGRATION.md` for the live runtime and remaining recovery work.

**Monorepo structure**:
- `apps/web/` — Operator dashboard (`@popapost/web`, port 3000)
- `packages/core/` — Shared types, delivery state machine, publication model
- `packages/adapter-whatsapp/` — WAHA HTTP calls, group discovery, send logic
- `packages/delivery-worker/` — Persistent Supabase/WAHA delivery process
- `packages/ui/` — Shared shadcn-style UI components built from Radix primitives
- `supabase/migrations/` — All SQL migrations
- `supabase/functions/` — Reserved; no current delivery Edge Function implementation

## Before Starting Work

1. **Read `start-here.md`** — required routing, evidence, safety, and next-step handoff
2. **Read `docs/PROGRESS.md`** — single source of truth for what's done, in-progress, and next
3. **Read `/memories/repo/local-development.md`** — known pitfalls, lessons, and WAHA setup
4. **Scan `/memories/session/`** — may contain session-specific working state
5. **Check recent migrations** in `supabase/migrations/` — understand current DB schema
6. Use the `where-we-left-off` skill if resuming after a break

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
- **Validate at system boundaries** — server orchestration and RPCs verify owner/org authorization before WAHA or mutations

### PowerShell & File Paths (Windows)
- **ALWAYS use `-UseBasicParsing`** with `Invoke-WebRequest`/`Invoke-RestMethod`
- **ALWAYS use `-LiteralPath`** for any path containing `[slug]` or square brackets
- **Set env vars in the same terminal session** that runs node — they don't persist across terminals

### Architecture
- **Adapters are thin** — WAHA HTTP calls live in `packages/adapter-whatsapp`, not in pages or actions
- **Domain logic in packages** — `packages/core` owns types, state machines, validation
- **The persistent delivery worker owns delivery** — it claims bounded work through fenced RPCs, reads private media, calls the adapter, and records outcomes
- **Hosted Supabase cannot reach private WAHA** — do not move delivery into an Edge Function that targets loopback/private WAHA
- **Never call WAHA from the browser** — use server orchestration or the delivery worker

### Design System
- Use the shared shadcn-style Radix components from `packages/ui`
- Design tokens in Tailwind config — no hardcoded hex colors in JSX
- Mobile-responsive by default

## Key Decisions (DO NOT RE-ASK)

| Decision | Choice |
|----------|--------|
| Product name | PopaPost |
| GitHub | `zeeshan-io/popapost` (public; never include private runtime data) |
| Domain | `popapost.com` through Cloudflare; DNSSEC enabled |
| Required collaboration | Owner-managed administrators/invitations verified locally; hosted migration pending |
| Framework | Next.js App Router |
| UI | shadcn-style Radix components + Tailwind CSS |
| Backend | Supabase (new dedicated project) |
| Auth/tenancy | Supabase Auth + org_id multi-tenant + RLS |
| Monorepo | Turborepo + pnpm |
| WhatsApp | WAHA GOWS; `127.0.0.1:8888` in local dev, `waha:3000` in Compose |
| Scheduling | Persistent Node worker → fenced Supabase RPCs/private media → WAHA |
| Schema approach | Incremental, org_id from day one |
| License | AGPL-3.0 (when public) |
| MVP scope | WhatsApp group scheduling only |

## WAHA / WhatsApp Quick Reference

- Endpoint: `http://127.0.0.1:8888`
- Engine: GOWS (browserless, no Chromium)
- Session: `default` is current local compatibility only; Step 7 introduces opaque per-org refs
- API key: `$env:WAHA_TEST_API_KEY` (extract from container if lost)
- Group discovery: `GET /api/default/groups` — response uses `Name`/`JID`/`ParticipantCount`
- Send image: `POST /api/sendImage` — body includes `session`, `chatId`, `file.data` (base64), `caption`
- Corporate trust: AMD Corporate Root CA in Docker trust store (`SSL_CERT_FILE`)
- Phone-number pairing works; custom device names break it
