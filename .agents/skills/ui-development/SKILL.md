---
name: ui-development
description: "ALWAYS invoke for UI work in PopaPost. Triggers: pages, layouts, navigation, forms, calendar, upload, responsive behavior, CSS/design tokens, and files under apps/web/src or packages/ui/src. Enforces shadcn/ui usage, token consistency, accessibility, and component boundaries."
---

# PopaPost UI Development Skill

## Purpose

Protects design-system consistency, prevents layout regressions, and keeps shared components presentational and reusable.

**Load this skill before writing ANY UI code.**

## MANDATORY: Read DESIGN.md First

Before writing or modifying ANY UI in this project, read `DESIGN.md` at the project root. It defines:
- Color palette (green primary, warm neutrals, pastel accents)
- Typography scale (Inter, specific sizes/weights)
- Spacing system (4px base, 8px increment)
- Component patterns (buttons, cards, inputs, badges, tables)
- Do's and Don'ts (no shadows on cards, no raw grays, no gradients)

**Every UI decision must trace back to a token or rule in DESIGN.md.** If DESIGN.md doesn't cover it, add a rule there first, then implement.

## Pre-Flight Checklist

1. **Read DESIGN.md** — match tokens exactly. No exceptions.
2. **Identify the surface**: All UI is in `apps/web` (single app for MVP)
3. **Component library**: shadcn/ui — check what's already installed before adding new components
4. **Token usage**: Use Tailwind semantic classes (`bg-primary`, `text-muted-foreground`). Never hardcode hex colors in JSX.
5. **Boundary**: Generic presentational components belong in `packages/ui`. Page composition, data fetching, and server actions stay in `apps/web`.
6. **States**: Define loading, empty, error, disabled, and mobile behavior before calling UI complete.

## Route Structure

```
apps/web/src/app/
├── layout.tsx              ← Root layout (font, metadata, providers)
├── globals.css             ← Design tokens + Tailwind base
├── login/page.tsx          ← Auth page (outside dashboard group)
├── auth/callback/route.ts  ← OAuth callback
├── (dashboard)/
│   ├── layout.tsx          ← Auth guard + sidebar + navigation
│   ├── page.tsx            ← Dashboard home (/)
│   ├── events/
│   │   ├── page.tsx        ← Event list
│   │   ├── new/page.tsx    ← Create event
│   │   └── [id]/page.tsx   ← Event detail/edit
│   ├── schedule/page.tsx   ← Calendar view
│   ├── groups/page.tsx     ← WhatsApp group management
│   └── settings/page.tsx   ← Org settings
└── ⛔ page.tsx at root     ← MUST NOT EXIST (bypasses dashboard layout)
```

## Component Boundaries

| Component type | Location | Examples |
|---------------|----------|----------|
| Presentational primitives | `packages/ui/src/` | Button, Card, Calendar, Dialog, Input |
| Page composition | `apps/web/src/` | EventForm, ScheduleCalendar, GroupSelector |
| Data fetching | `apps/web/src/` server components | EventListPage, DashboardPage |
| Server actions | `apps/web/src/actions/` | createEvent, scheduleDelivery |

## Forbidden Patterns

| Pattern | Why it breaks | Do instead |
|---------|--------------|------------|
| Hardcoded colors (`bg-gray-*`, `#hex`) | Breaks theming | Use semantic tokens |
| `createBrowserClient()` without memoization | New client every render | Use module singleton |
| Missing `"use client"` on interactive components | Hooks fail in RSC | Add directive |
| Data fetching inside `packages/ui` | Leaks domain into presentation | Pass data as props |
| Multiple `<form>` on one page without unique keys | Form data conflicts | Use unique `action` or key |

## Design System (shadcn/ui + Tailwind)

- Install components: `npx shadcn@latest add <component>` in the `packages/ui` workspace
- All shadcn components live in `packages/ui/src/components/ui/`
- App-specific composed components stay in `apps/web/src/components/`
- Use `cn()` utility for conditional classes
- Responsive: mobile-first (`sm:`, `md:`, `lg:` breakpoints)
- Dark mode: CSS variables via shadcn theme system
