# PopaPost Design System

> Read this file before writing or modifying any UI. Match the tokens, type
> scale, spacing, and component patterns defined here. This is the source of
> truth for all visual decisions.

## Design Philosophy

PopaPost is a scheduling tool for non-profits. The UI should feel:
- **Warm and approachable** — not cold SaaS gray
- **Confident and clean** — Notion-like document rhythm
- **Alive with color** — green primary, pastel accents for energy
- **Never generic** — no default Tailwind gray. Every surface has intention.

Inspiration blend: Notion's warm minimalism + Miro's colorful confidence.

### Account access

Public entry points offer Sign in only, with a secondary password recovery
control. Do not expose Create account or self-service signup on invitation
pages. Invited users activate accounts at /activate using a private link. Existing
users sign in with their current password. Developer support is visually distinct
from the tenant identity and always displays the actual acting account.
Hosted Supabase must also disable public signup; hiding controls is insufficient.

### Content and planning workspace

- WhatsApp connection actions have a clear hierarchy: primary Fetch groups (or
  pairing), outlined Refresh status, quiet Edit label, amber Reconnect/replace
  and red outlined Disconnect. Use decorative icons plus explicit text; retain
  the existing confirmation dialogs and 44px targets. Separate connection
  management from everyday actions, stacking the groups on smaller screens.
- Approved publishing groups appear above discovery in a tinted checked section.
  Use a checkmark and a visible group name; unavailable approvals have an explicit
  amber state. Available groups retain separate plus/Approve controls. Approved
  badges are status displays, not new clickable removal controls.

- Library metadata uses a muted dashed-border panel labelled Team only. Call the
  private title Internal name and category Library category. The sent message
  and poster use separate white sections; save actions distinguish creation
  (Save to library) from editing (Save changes).
- The WhatsApp-style preview uses isolated chat tokens: beige #efeae2 canvas,
  #d9fdd3 outgoing bubble, #111b21 text, #667781 secondary, #f6f6f6 header,
  #d9ddd3 borders and #e1e5e3 avatar. Preserve poster aspect ratio, line breaks and
  right-aligned bubble placement. Icons are decorative, not working controls.
  Label it Example layout and explain device/theme variation. A static example
  time must never imply actual submission or receipt; do not show delivery ticks.
  Sources: https://www.meta.com/design-at-meta/blog/whatsapp-user-interface-update/
  and https://blog.whatsapp.com/chat-themes-to-reflect-your-style/ .

- Content is the primary workspace; delivery history is secondary. Library cards
  use a consistent 4:3 poster preview, category, title, caption excerpt and clear
  Schedule/Edit actions. Text-only items have a restrained typographic preview.
- The planner separates Content, Sender/groups, Dates/times and Review. Use a
  bordered two-column desktop layout and stacked mobile sections. All date and
  time controls retain 44px targets. Selected dates show a check as well as color.
- Week/Month/Agenda form one view control. Planning is an explicit primary action;
  viewing a calendar must never create or submit a schedule.
- Popapost is the primary product brand in the sidebar and mobile header. The
  masjid name and optional small logo are secondary workspace identity. Keep
  the product spelling Popapost; never replace its wordmark with a tenant name.
- Organization appearance may override primary/ring tokens using an approved
  preset. The current Masjid workspace uses Popapost Verdant. Navy and Jade are
  optional presets rather than a Masjid-specific global rebrand.
- Content posters use authenticated same-origin preview routes, not public
  storage or expiring storage URLs. Text, JPEG and PNG are supported.
- Approved logo: Spark with the line, from the separate Figma design chat. Reuse
  canonical SVGs under `public/branding/popapost` without changing geometry or
  aspect ratio. Verdant is the product default; Emerald (#047857, hover #065f46,
  soft #d1fae5) is an approved alternate preset. The lockup is the primary brand;
  the mark is the favicon. Keep tenant identity secondary.


---

## 01 — Color Palette

### Brand Green — Single Source of Truth

The entire app's accent derives from **3 CSS variables** in `globals.css`:
- `--color-primary` — main accent (buttons, active states, links)
- `--color-primary-hover` — pressed/hover state
- `--color-primary-soft` — light tint (badges, selected row backgrounds)

**Current selection: Verdant**

To switch themes, change the 3 primary values in `apps/web/src/app/globals.css` under the `@theme` block.

### Brand Green Alternatives

| Theme | Accent | Hover | Soft | Character |
|-------|--------|-------|------|-----------|
| **Jade** | `#0f766e` | `#115e59` | `#ccfbf1` | Teal-green, calm, institutional |
| **Emerald** | `#047857` | `#065f46` | `#d1fae5` | Classic green, nature, balanced |
| **Verdant** ✓ | `#15803d` | `#166534` | `#dcfce7` | Deep leaf green, confident, active |
| **Moss** | `#4d7c0f` | `#3f6212` | `#ecfccb` | Yellow-green, warm, earthy |
| **Pine** | `#14532d` | `#052e16` | `#dcfce7` | Very dark green, serious, premium |

### Primary Tokens (active: Verdant)

| Token | Hex | Role |
|-------|-----|------|
| `primary` | `#15803d` | Primary CTA, active nav, links |
| `primary-hover` | `#166534` | Hover/pressed state for primary buttons |
| `primary-soft` | `#dcfce7` | Badge backgrounds, selected rows, subtle highlights |
| `primary-foreground` | `#ffffff` | Text on primary buttons |

### Neutral (Green-tinted, not gray)

| Token | Hex | Role |
|-------|-----|------|
| `canvas` | `#ffffff` | Card surfaces, modals |
| `canvas-soft` | `#fbfcfb` | Page background (green-tinted off-white) |
| `canvas-muted` | `#f5f7f5` | Sidebar, inset panels |
| `ink` | `#111311` | Headings, primary text |
| `ink-secondary` | `#68716b` | Body text, descriptions, captions |
| `ink-muted` | `#68716b` | Placeholders, timestamps |
| `hairline` | `#e7e5e4` | Borders, dividers (warm, not gray) |
| `hairline-strong` | `#d6d3d1` | Input borders on hover |

### Accent Palette (pastel energy — for status, tags, channels)

| Token | Hex | Role |
|-------|-----|------|
| `accent-emerald` | `#10b981` | WhatsApp channel indicator |
| `accent-blue` | `#3b82f6` | Links, info states |
| `accent-amber` | `#f59e0b` | Scheduled/pending status |
| `accent-rose` | `#f43f5e` | Error, failed delivery |
| `accent-purple` | `#8b5cf6` | Labels, categories |
| `accent-teal` | `#14b8a6` | Instagram channel (future) |

### Status Colors (delivery lifecycle)

| Token | Hex | Role |
|-------|-----|------|
| `status-scheduled` | `#fef3c7` bg / `#92400e` text | Awaiting send |
| `status-claimed` | `#dbeafe` bg / `#2563eb` text | Worker processing |
| `status-delivered` | `#dcfce7` bg / `#16a34a` text | Successfully sent |
| `status-failed` | `#fef2f2` bg / `#dc2626` text | Send failed |

---

## 02 — Typography

Font: **Inter** (system fallback: `-apple-system, system-ui, sans-serif`)

| Token | Size | Weight | Line-height | Tracking | Usage |
|-------|------|--------|-------------|----------|-------|
| `display` | 36px | 700 | 1.1 | -0.75px | Page titles (rare) |
| `heading-1` | 24px | 600 | 1.25 | -0.5px | Section headers |
| `heading-2` | 20px | 600 | 1.3 | -0.25px | Card titles, modal headers |
| `heading-3` | 16px | 600 | 1.4 | 0 | Subsection labels |
| `body` | 14px | 400 | 1.5 | 0 | Primary body text |
| `body-sm` | 13px | 400 | 1.4 | 0 | Secondary text, table cells |
| `caption` | 12px | 400 | 1.3 | 0 | Timestamps, metadata |
| `label` | 12px | 500 | 1.0 | 0.5px | Form labels (uppercase optional) |
| `button` | 14px | 500 | 1.0 | 0 | Button text |

**Rules:**
- Headings use `ink` (#1c1917), body uses `ink-secondary` (#44403c)
- Never bold body text — use `ink` color for emphasis instead
- Page titles are `heading-1`, not `display` (display is for marketing only)

---

## 03 — Spacing

Base unit: **4px**. Primary increment: **8px**.

| Token | Value | Usage |
|-------|-------|-------|
| `xs` | 4px | Inline gaps, icon margins |
| `sm` | 8px | Tight component padding |
| `md` | 12px | Input padding, compact card internal |
| `lg` | 16px | Card padding, form gaps |
| `xl` | 24px | Section gaps within a page |
| `2xl` | 32px | Between major sections |
| `3xl` | 48px | Page top padding, hero spacing |

**Rules:**
- Sidebar width: 224px (14rem)
- Page content max-width: 960px for forms, full-width for tables/calendars
- Card padding: 16px (lg) standard, 24px (xl) for feature cards
- Form fields stack with 16px gap
- Between form label and input: 6px

---

## 04 — Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `xs` | 4px | Badges, small pills |
| `sm` | 6px | Input fields, form controls |
| `md` | 8px | Buttons, cards, dropdowns |
| `lg` | 12px | Modals, feature cards |
| `full` | 9999px | Avatar circles, pill buttons (marketing only) |

**Rules:**
- Buttons: 8px (`md`) — never pill-shaped in the dashboard
- Inputs: 6px (`sm`)
- Cards: 8px (`md`)
- Status badges: 4px (`xs`)

---

## 05 — Elevation & Depth

Predominantly flat. Depth is communicated through borders, not shadows.

| Level | Style | Usage |
|-------|-------|-------|
| 0 | 1px `hairline` border | Default cards, inputs |
| 1 | `0 1px 2px rgba(0,0,0,0.05)` | Dropdown menus, popovers |
| 2 | `0 4px 12px rgba(0,0,0,0.08)` | Modals, command palettes |
| 3 | `0 8px 24px rgba(0,0,0,0.12)` | Toast notifications |

**Rules:**
- Cards use borders, NOT shadows (Notion-style)
- Only floating elements (dropdowns, modals, toasts) get shadows
- Sidebar has a right border, not a shadow

---

## 06 — Component Patterns

### Buttons

| Variant | Style | Usage |
|---------|-------|-------|
| Primary | Green fill, white text, 8px radius | Main actions (Create post, Save) |
| Secondary | White fill, hairline border, ink text | Cancel, Back, secondary actions |
| Ghost | No border, ink-muted text | Tertiary actions, nav items |
| Destructive | Rose fill, white text | Delete, remove |
| Icon | 32x32, ghost style, rounded | Toolbar actions |

**Button sizing:**
- Default: height 36px, padding 12px 16px
- Small: height 28px, padding 6px 12px, body-sm text
- Large: height 44px, padding 12px 24px (for primary CTA on landing)

### Cards

- White surface (`canvas`) with 1px `hairline` border
- 8px radius, 16px padding
- No shadow (flat Notion style)
- Title: `heading-3` (16px/600)
- Body: `body` (14px/400) in `ink-secondary`

### Inputs

- Height: 36px
- Border: 1px `hairline`, 6px radius
- Focus: 2px ring in `primary` with `primary-light` ring-offset
- Placeholder: `ink-faint`
- Label above: `label` token (12px/500), 6px below

### Status Badges

- Inline pill: 4px radius, 4px 8px padding
- Background: status color (light), text: status color (dark)
- Font: `caption` (12px/400) or `body-sm` (13px/400)
- Examples: `Scheduled` (amber), `Delivered` (green), `Failed` (rose)

### Sidebar Navigation

- Background: `canvas-muted`
- Width: 224px, right border
- Nav items: 32px height, 8px padding, 6px radius on hover
- Active item: `primary-muted` background, `primary` text
- Hover: `canvas-soft` background
- Section labels: `caption` uppercase, `ink-muted`

### Data Tables

- Header: `label` token, `ink-muted` color, uppercase
- Rows: 44px height, `hairline` bottom border
- Alternating: no zebra stripes (too busy). Hover: `canvas-soft`
- Status column uses badge pills

### Month Calendars

- Use a Sunday-start, seven-column grid with one stable six-week layout so
	month navigation does not shift the surrounding page.
- Calendar and Agenda are URL-based view modes presented as one segmented
	control. Changing view preserves the validated month.
- Desktop day cells are at least 112px tall. Show at most two compact event
	summaries, then a textual `+N more` indicator; never expand one row based on
	event count. Within that cap, show Attention required, Sending, and Scheduled
	items before completed or canceled items so actionable work is never hidden
	behind history.
- Mobile day cells remain square and show only the day number, event count, and
	semantic status indicators. Selecting a day reveals its full agenda below
	the grid instead of forcing event text into narrow cells. Keep the count and
	at most two highest-priority status dots on one compact row inside the cell;
	the accessible day label and selected-day agenda retain the complete status
	breakdown.
- Days outside the current month remain visible but muted and non-interactive.
	The selected day uses `primary-soft`; today uses a primary outline or text
	treatment. Neither state relies on color alone.
- Use semantic status tokens and text labels. Calendar dots may support quick
	scanning on mobile, but the selected-day agenda must expose the full textual
	status. Desktop event summaries use a subtle status-colored outline so their
	meaning remains distinct from today and selected-day treatments.
- The grid must fit the viewport without horizontal scrolling at 390px. Day
	controls retain a 44px minimum target, visible focus, and an accessible date
	label.
- Month navigation, timezone context, partial-result notice, empty state, and
	query errors remain outside the reusable grid template.

### Empty States

- Centered, max-width 320px
- Icon or illustration (muted, 48px)
- Heading: `heading-3`
- Body: `body` in `ink-muted`
- Single primary CTA below

---

## 07 — Responsive Behavior

| Breakpoint | Width | Behavior |
|------------|-------|----------|
| Mobile | < 768px | Sidebar hidden (hamburger), full-width content, stacked forms |
| Tablet | 768–1023px | Sidebar collapsed (icons only, 56px), content expands |
| Desktop | ≥ 1024px | Full sidebar (224px), content area with max-width where appropriate |

**Rules:**
- Touch targets: minimum 44x44px on mobile
- Forms: single column always (never side-by-side fields)
- Tables: horizontal scroll on mobile, or collapse to card view
- Sidebar: responsive via `hidden md:flex` pattern

---

## 08 — Motion

| Property | Duration | Easing | Usage |
|----------|----------|--------|-------|
| Hover transitions | 150ms | `ease-out` | Button hover, nav highlight |
| Panel slide | 200ms | `ease-in-out` | Sidebar open/close |
| Modal appear | 200ms | `ease-out` | Scale from 95% + fade |
| Toast slide | 300ms | `ease-out` | Slide in from top-right |

**Rules:**
- No motion on page navigation (instant)
- Subtle only — this is a productivity tool, not a showcase
- Respect `prefers-reduced-motion`

---

## 09 — Do's and Don'ts

### Do

- Use `bg-background` (#fbfcfb) as page background, `bg-card` (#fff) for cards
- Use green as the ONLY primary color — everything else is neutral or accent
- Keep the sidebar minimal — icon + label, no nested menus
- Use hairline borders (`border-border` #e3e8e4) between list items, not gaps
- Make status immediately readable via color-coded badges
- Reference `--color-primary` variable — never hardcode green hex in components

### Don't

- Don't use raw Tailwind grays (gray-100, gray-200) — use green-tinted neutrals from the theme
- Don't add shadows to cards — use 1px borders
- Don't use more than 2 colors on any single screen (primary + one accent max)
- Don't make buttons pill-shaped in the dashboard (reserve for marketing)
- Don't use heavy borders (2px+) — always 1px hairline
- Don't center-align body text — always left-aligned
- Don't use gradients anywhere in the dashboard
- Don't hardcode green hex values — always use `bg-primary`, `text-primary`, etc.

---

## 10 — Token Architecture

**Single source of truth:** `apps/web/src/app/globals.css` → `@theme` block.

All components use Tailwind utility classes (`bg-primary`, `text-primary-foreground`, `border-border`, etc.) which resolve to CSS variables. To switch the brand green:

1. Open `globals.css`
2. Change the 3 primary values (`--color-primary`, `--color-primary-hover`, `--color-primary-soft`)
3. Every button, badge, nav highlight, and ring in the entire app updates instantly

```css
/* In globals.css @theme block — change these 3 to switch brand: */
--color-primary: #15803d;       /* Verdant (current) */
--color-primary-hover: #166534;
--color-primary-soft: #dcfce7;
```

**Never reference hex values directly in JSX/TSX.** Always use:
- `bg-primary` / `text-primary` / `border-primary`
- `bg-primary-soft` for light tint backgrounds
- `hover:bg-primary-hover` for button hover states

---

## 11 — Agent Prompt Guide

When building PopaPost UI:
1. Page background is always `bg-background` (warm off-white, not pure white)
2. Cards are `bg-card border rounded-md p-4` (white, bordered, no shadow)
3. Primary buttons are green: `bg-primary text-primary-foreground`
4. Text hierarchy: `text-foreground` for headings, `text-muted-foreground` for body
5. Status badges use semantic background+text pairs
6. Sidebar: fixed left, `bg-muted` background, `border-r`
7. Forms: `space-y-4` between fields, labels above with `text-xs font-medium`
8. Empty states: centered, icon + heading + description + CTA

### Selected sidebar identity (November 24)

Use the approved option 01 refinement from the Figma design chat: 28px Spark
mark only, 8px gap, 1×28px divider, 8px gap, and 163×52px tenant badge. The
shared identity is 208×52px; desktop header is 240×84px. Mobile uses a 56px
header, 193×44px brand link, 24px Spark, 20px tenant logo and 152×40px badge. Tenant badge contains the actual logo, 12px organization name and 10px
Publishing workspace caption. The product wordmark stays on sign-in/landing
pages. Header selection: https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=17-682

Mobile refinement: https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=20-748
