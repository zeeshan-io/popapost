# PopaPost

PopaPost is a multi-tenant publishing scheduler for non-profits. The MVP lets
operators select approved WhatsApp groups, create a post once, schedule it in
their organization timezone, and track its delivery state.

## Architecture

- `apps/web` - Next.js 15 operator dashboard and authenticated server actions
- `packages/core` - framework-independent publication and delivery contracts
- `packages/adapter-whatsapp` - thin WAHA HTTP adapter
- `packages/delivery-worker` - service-role scheduling and delivery process
- `packages/ui` - shared shadcn-style presentation primitives
- `supabase` - ordered Postgres migrations, RLS, Auth, and private Storage

Browser code never receives WAHA credentials, elevated Supabase credentials,
provider destination identifiers, or private media paths. Delivery transitions
are database-fenced and accepted provider submissions are never blindly retried.

## Local development

Prerequisites:

- Node.js 22
- pnpm 9
- access to the linked Supabase project
- Docker Desktop and a paired WAHA GOWS session for WhatsApp workflows

Create `apps/web/.env.local` from `apps/web/.env.example`, then run:

```powershell
pnpm install
pnpm dev
```

The web app defaults to `http://localhost:3000`. Probe the port first when other
development servers may be active. Environment values used by Node processes
must be set in the same PowerShell session that starts the process.

Run the quality gates with:

```powershell
pnpm --filter @popapost/core test
pnpm --filter @popapost/adapter-whatsapp test
pnpm --filter @popapost/delivery-worker test
pnpm type-check
pnpm build
```

Run the delivery process only after reviewing its private environment and the
scheduled target content:

```powershell
pnpm --filter @popapost/delivery-worker run:continuous
```

The worker must be supervised in deployment. A terminal-bound local process is
not a production scheduler.

## Documentation

- `start-here.md` - required entry point for a new AI agent or engineer
- `everything-about-this.md` - product origin, history, decisions, current scope, and ideas
- `everything-technical-abut-this.md` - verified current architecture and implementation reference
- `docs/PROGRESS.md` - current implementation and validation truth
- `docs/STEP_6_MVP_LAUNCH_PLAN.md` - Schedule and production launch plan
- `docs/DEPLOYMENT.md` - production configuration, deploy, smoke test, and rollback
- `docs/MVP_DEPLOYMENT_CHECKLIST.md` - ordered owner and launch gates
- `docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md` - approved self-service, permissions, privacy, and connection-safety scope
- `docs/OPERATIONS.md` - health, worker, WAHA, backup, and reboot recovery
- `packages/delivery-worker/README.md` - worker configuration and outcome rules
- `DESIGN.md` - UI tokens and component conventions
