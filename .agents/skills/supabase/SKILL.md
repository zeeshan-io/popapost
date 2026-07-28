---
name: supabase
description: "Use when doing ANY task involving Supabase: Database, Auth, Edge Functions, Storage, Cron, Queues; client libraries (@supabase/ssr) in Next.js; auth issues (login, sessions, JWT, RLS); schema changes, migrations, security."
---

# Supabase — PopaPost

## Core Principles

1. **Verify against current docs** — Supabase changes frequently. Check changelog before implementing.
2. **Verify your work** — Run a test query after any schema/RLS change.
3. **Recover from errors, don't loop** — If an approach fails 2-3 times, try a different method.
4. **RLS on every table** — No exceptions. Every table in `public` schema has RLS enabled.
5. **org_id on every table** — Multi-tenant from day one.

## Security Checklist

- **Never use `user_metadata` for authorization** — it's user-editable. Use `app_metadata`.
- **Never expose `service_role` key** to browser code or `NEXT_PUBLIC_` env vars.
- **Views bypass RLS** — use `security_invoker = true` (Postgres 15+).
- **UPDATE requires SELECT policy** — without it, updates silently return 0 rows.
- **Storage upsert needs INSERT + SELECT + UPDATE policies.**
- **`security definer` functions must NOT be in exposed schemas.**

## Multi-Tenant Pattern

Every table follows this structure:

```sql
CREATE TABLE public.example (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id),
  -- ... other columns
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.example ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_isolation" ON public.example
  FOR ALL USING (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid()
    )
  );
```

## Migration Rules

- Always create with `supabase migration new <name>` — never invent filenames
- One concern per migration file
- Include `ENABLE ROW LEVEL SECURITY` and policies in the same migration as `CREATE TABLE`
- Test locally before pushing: `supabase db reset`

## Edge Functions

- Written in TypeScript (Deno runtime)
- Access Supabase via `createClient()` with service-role key (server-side only)
- Verify auth/org membership before processing
- Import shared logic from packages where possible
- Idempotent — check delivery state before acting

## PopaPost-Specific

| Table | Purpose |
|-------|---------|
| `organizations` | Non-profit tenant |
| `memberships` | User-to-org relationship + role |
| `events` | Created content/announcements |
| `schedules` | When to deliver (one-time or recurring) |
| `deliveries` | Individual delivery attempts + state |
| `whatsapp_groups` | Discovered groups linked to org |
| `whatsapp_sessions` | WAHA session metadata per org |
