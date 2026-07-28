---
name: backend-development
description: "ALWAYS invoke for server actions, Edge Functions, adapter logic, Supabase queries/mutations, authorization, delivery state transitions, and WAHA integration. Enforces thin adapters, domain logic in shared packages, explicit authorization, idempotency, and secure delivery handling."
---

# PopaPost Backend Development Skill

## Purpose

Enforces modular, scalable backend architecture. The core principle:

> **Server actions and Edge Functions are thin transport adapters. Reusable domain logic and delivery invariants live in shared packages.**

## Architecture Layers

```
┌─────────────────────────────────────────────────────────────┐
│  App Layer (Next.js specific)                               │
│  apps/web/src/...                                           │
│  • Server actions ("use server") — thin, 5-15 lines max    │
│  • API routes (webhooks, OAuth callbacks)                   │
│  • Page-level data fetching (server components)             │
└────────────────────────┬────────────────────────────────────┘
                         │ calls
┌────────────────────────▼────────────────────────────────────┐
│  Shared Domain Layer (framework-agnostic)                    │
│  packages/core/src/                                         │
│  • Types — publication, delivery, schedule, organization    │
│  • State machine — delivery lifecycle (pending→claimed→     │
│    submitted→delivered/failed)                               │
│  • Validation — schedule rules, content constraints         │
│  packages/adapter-whatsapp/src/                             │
│  • WAHA HTTP client — sendImage, getGroups, getSession      │
│  • NO "use server", NO Next.js imports, NO request context  │
└─────────────────────────────────────────────────────────────┘
                         │ called by
┌────────────────────────▼────────────────────────────────────┐
│  Edge Functions (Supabase)                                   │
│  supabase/functions/dispatch-delivery/                       │
│  • Triggered by pg_cron or HTTP                             │
│  • Reads delivery row, calls adapter, writes result         │
│  • Idempotent — checks delivery state before acting         │
└─────────────────────────────────────────────────────────────┘
```

## Code Placement Decision Framework

Before writing ANY backend code, ask:

1. Does it use Next.js APIs (cookies, headers, redirect)? → `apps/web/`
2. Is it a delivery mutation, state transition, or WAHA call? → `packages/core/` or `packages/adapter-whatsapp/`
3. Is it triggered by a timer/cron? → `supabase/functions/`
4. Could another adapter (Instagram, Squarespace) need similar logic? → `packages/core/`
5. Is it org-scoped data access? → Include `org_id` in every query, enforce via RLS

## Delivery State Machine

```
SCHEDULED → CLAIMED → SUBMITTED → DELIVERED
                  ↘               ↗
                   → FAILED ←────
```

- **SCHEDULED**: Row inserted with `scheduled_at` in the future
- **CLAIMED**: Worker picked it up (prevents double-send)
- **SUBMITTED**: WAHA accepted the request (HTTP 200)
- **DELIVERED**: Visual/webhook confirmation
- **FAILED**: Error occurred; may be retried based on error type

## Security Rules

- Every table has `org_id` + RLS policy
- Edge Functions verify the delivery belongs to the requesting org
- WAHA API key never leaves the server/Edge Function
- Never retry a delivery in SUBMITTED state (ambiguous — may have sent)
- Service-role client only in Edge Functions, never in browser
- Rate-limit WAHA calls: max 1 send per 3 seconds per session

## Package Exports

```
packages/
├── core/src/
│   ├── types.ts          ← Publication, Delivery, Schedule types
│   ├── delivery.ts       ← State machine, transitions
│   ├── validation.ts     ← Content/schedule validation
│   └── index.ts          ← Re-exports
├── adapter-whatsapp/src/
│   ├── client.ts         ← WAHA HTTP client factory
│   ├── groups.ts         ← Group discovery/normalization
│   ├── send.ts           ← sendImage, sendText
│   └── index.ts          ← Re-exports
```
