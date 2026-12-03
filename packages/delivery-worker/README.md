# PopaPost Delivery Worker

This package runs the service-role delivery boundary that can reach both
Supabase and the self-hosted WAHA instance. Do not run it in the browser or
expose its environment variables to Next.js client code.

## Required environment

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `WAHA_BASE_URL`
- `WAHA_API_KEY`

Optional values:

Each post uses its immutable `whatsapp_senders` binding. There is no global
`WAHA_SESSION` fallback. Unbound legacy schedules require explicit review.
- `DELIVERY_WORKER_ID` defaults to `local-worker`.
- `DELIVERY_BATCH_SIZE` defaults to `10` and accepts `1` through `25`.
- `DELIVERY_POLL_INTERVAL_SECONDS` defaults to `15` and accepts `5` through
  `300` in continuous mode.

Set environment variables in the same PowerShell session that launches Node.
Create a dedicated `sb_secret_...` key for the worker. Never use the legacy
JWT-based `service_role` key or place either elevated key in the web environment.
Run one bounded invocation with:

```powershell
pnpm --filter @popapost/delivery-worker run:once
```

Run serial polling for a machine that remains connected to WAHA with:

```powershell
pnpm --filter @popapost/delivery-worker run:continuous
```

Use an operating-system service or process supervisor for restart-on-failure
in deployment. Do not use hosted Supabase cron to call a loopback WAHA URL.

## Outcome semantics

- Every invocation reconciles expired claims before claiming due work.
- Provider acceptance records `submitted` for one destination. The post appears
  to operators as `Sent` only after every destination is accepted; this does
  not prove recipient/device delivery.
- Submitted or ambiguous post-dispatch work is never automatically resent.
- Continuous mode runs one invocation at a time and logs aggregate JSON only.
- Stop continuous mode with `Ctrl+C` or the supervisor's normal termination
  signal.

Alert on `delivery_worker_failed`, non-zero `reconciledAmbiguous`, or non-zero
`failed`. A sustained absence of `delivery_worker_completed` events indicates
that the worker or its host is unavailable.

The worker probes due senders and verifies membership/posting permission before
dispatch. A due connection outage holds the post for owner review. Restoring a
connection does not release held work.

The worker must already be running before a post becomes due. If it starts
later, the overdue post is sent on the first successful poll rather than at its
original scheduled instant.