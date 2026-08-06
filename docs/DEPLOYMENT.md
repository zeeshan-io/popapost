# PopaPost Deployment Runbook

This runbook deploys the beta topology in `deploy/compose.yaml`: Caddy, the
Next.js web app, one continuous delivery worker, and WAHA on a private Docker
network. Supabase remains managed.

## Prerequisites

- Use the organization-controlled Cloudflare account that owns `popapost.com`
  and Cloudflare DNS. DNSSEC is enabled. Before deployment, enable auto-renewal
  and phishing-resistant MFA, securely store recovery codes, add at least one
  second recovery administrator, and record billing, renewal, and recovery
  ownership.
- A VPS with recovery access and MFA.
- Linux, Docker Engine with Compose v2, Git, and an operator account with
  passwordless access to the deployment directory only where required.
- Cloudflare DNS for `APP_DOMAIN` pointing to the VPS. Allow inbound SSH, TCP
  80, TCP 443, and UDP 443 only. Do not create a public WAHA hostname or publish
  WAHA port 3000.
- Use `staging.popapost.com` for private staging and reserve
  `app.popapost.com` for production. Do not create either DNS record until its
  real origin exists; control of `popapost.com` already reserves both names.
- A reviewed immutable source revision or image tag. Do not deploy `latest` as
  the rollback reference.
- Supabase migration history synchronized and production Auth Site URL,
  redirect URLs, and password-reset origin set to the HTTPS application URL.
- The local development worker stopped before the production worker starts.

## Runtime Configuration

Copy each `deploy/env/*.example` file to its matching `.env` file on the VPS.
Replace placeholders there; never add the real files to Git. Required files:

- `deploy/env/proxy.env`: `APP_DOMAIN` only.
- `deploy/env/web.env`: public Supabase URL/anon key plus server-only WAHA URL,
  API key, and session name. It must not contain `SUPABASE_SECRET_KEY` or the
  legacy `SUPABASE_SERVICE_ROLE_KEY`.
- `deploy/env/worker.env`: Supabase URL/dedicated secret key, WAHA settings, and
  bounded worker settings.
- `deploy/env/waha.env`: WAHA API key and disabled dashboard/Swagger settings.

Make the files root-owned and mode 600. Keep the web and worker files separate.
Inspect key names without printing values:

```sh
sudo stat -c '%U %a %n' deploy/env/*.env
sudo grep -hE '^[A-Z][A-Z0-9_]*=' deploy/env/web.env | cut -d= -f1 | sort
sudo grep -hE '^[A-Z][A-Z0-9_]*=' deploy/env/worker.env | cut -d= -f1 | sort
```

`SUPABASE_SECRET_KEY` must appear only in the worker list. Create a dedicated
`sb_secret_...` key for this worker; do not install the legacy JWT-based
`service_role` key. `WAHA_BASE_URL` must use `http://waha:3000`, never a public
hostname.

## Build And Deploy

Record the revision and current migration state before changing services:

```sh
git rev-parse HEAD
docker compose -f deploy/compose.yaml config --quiet
npx supabase migration list
```

Apply reviewed forward-only migrations before code that requires them. Compare
local and remote migration history after applying them. Then build immutable
images and record their digests:

```sh
docker compose -f deploy/compose.yaml build web worker
docker image inspect popapost-web:latest --format '{{index .RepoDigests 0}}'
docker image inspect popapost-worker:latest --format '{{index .RepoDigests 0}}'
```

Behind a corporate TLS proxy, add `-f deploy/compose.corporate-build.yaml` and
set `POPAPOST_CORPORATE_CA_FILE` to an operator-controlled certificate path.
The certificate is a BuildKit secret and must not be copied into the repository
or runtime images.

Start infrastructure without creating a competing worker, pair or confirm the
WAHA session, then start exactly one worker:

```sh
docker compose -f deploy/compose.yaml up -d waha web caddy
docker compose -f deploy/compose.yaml ps
docker compose -f deploy/compose.yaml up -d worker
```

Creating or re-pairing the WAHA session is an explicit operator action. Do not
automate pairing. Confirm no hosted Edge Function, cron job, laptop worker, or
other process is also polling deliveries before starting the production worker.

## Smoke Test

```sh
curl --fail --silent --show-error "https://${APP_DOMAIN}/api/health"
docker compose -f deploy/compose.yaml ps
docker compose -f deploy/compose.yaml exec -T web id -un
docker compose -f deploy/compose.yaml exec -T worker id -un
```

Expected health body: `{"status":"ok"}`. Expected users: `nextjs` and
`worker`. Confirm an external port scan exposes no WAHA port. Test sign-in,
sign-out, callback, password reset, Channels, Posts, Schedule, Create, and Edit
from the production origin before a controlled send.

Within two polling intervals, the external aggregate monitor must observe one
`delivery_worker_completed` event. Verify only its event name and aggregate
counts; do not dump container startup logs because WAHA/provider output can
contain credentials or destination metadata. Treat silence or a failure event
as a failed deployment and follow `docs/OPERATIONS.md` before scheduling work.

## Rollback

Database migrations are forward-only. Roll back application images only when
the previous revision is compatible with the current schema.

1. Stop the worker first so no delivery starts during the change.
2. Record aggregate delivery state; never reset `submitted` or ambiguous work.
3. Set `POPAPOST_WEB_IMAGE` and `POPAPOST_WORKER_IMAGE` to the previously
  recorded immutable digests in the operator shell or root-owned deployment
  environment.
4. Recreate web, verify health, then recreate exactly one worker.

```sh
docker compose -f deploy/compose.yaml stop worker
export POPAPOST_WEB_IMAGE='registry.example/popapost-web@sha256:previous-digest'
export POPAPOST_WORKER_IMAGE='registry.example/popapost-worker@sha256:previous-digest'
docker compose -f deploy/compose.yaml up -d --no-build web
curl --fail --silent --show-error "https://${APP_DOMAIN}/api/health"
docker compose -f deploy/compose.yaml up -d --no-build worker
docker compose -f deploy/compose.yaml ps
```

Do not use `docker compose down -v`; it deletes persistent WAHA/Caddy volumes.
Record the failed revision, restored image digests, health result, worker
restart time, and aggregate delivery counts after rollback.
