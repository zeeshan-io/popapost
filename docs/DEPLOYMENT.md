# PopaPost Deployment Runbook

This runbook deploys the beta topology in `deploy/compose.yaml`: Caddy, the
Next.js web app, one continuous delivery worker, and WAHA on a private Docker
network. Supabase remains managed.

Current readiness: Team, sender routing, connection/group controls, Content and
week/month planning are implemented and verified locally. Local migrations 18–27
have not been applied to the hosted pilot. See the [November 24 checklist](LAUNCH_NOVEMBER_24.md).
Hostname scoping now passes a local production-mode check; configure and verify
it on the actual origin. Hosted Auth, unattended/restart proof and release gates
remain before live dispatch. The production worker must be upgraded with the web app:
the claim RPC now returns message kind and permits text-only payloads.
Include `/auth/callback?next=/invite` in the intended origin's allowed Auth
redirects and verify email confirmation separately from local auto-confirm tests.

The current Masjid Khadijah release target is
`https://masjidkhadijah.popapost.com`; see
[the release scope](MASJID_KHADIJAH_CLOUD_RELEASE.md). Set `APP_DOMAIN` to
`masjidkhadijah.popapost.com` for that installation and configure Supabase Auth
origins accordingly. Set server-only `POPAPOST_TENANT_DOMAINS` in web.env to a
JSON map of this hostname to its real hosted organization UUID (see the example).
Unknown hosts, malformed mappings and users outside that organization are denied.
Tenant onboarding is invitation-only; forwarding a Host header does not grant
membership. Caddy accepts only the configured app domain. The public hostname is an application entry point, not
authorization to access its organization.

WAHA joins the private service network and an outbound egress network so it can
reach WhatsApp. It has no host-published port. The worker uses the `dispatch`
profile: ordinary `up -d` starts infrastructure without creating a sender.
Explicitly targeting `worker` also enables its profile, so do not target it
before reviewing the queue. Once deliberately started, its existing restart
policy still supports unattended process/host recovery. This profile does not
stop a worker that is already running and does not replace connection holds.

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
- Use `staging.popapost.com` for private staging and
  `masjidkhadijah.popapost.com` for the Masjid installation. Keep
  `app.popapost.com` reserved for the general product. Create DNS records only
  when their real origins exist.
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
  and API key. Sender sessions come from organization-scoped database rows. It must not contain `SUPABASE_SECRET_KEY` or the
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

The web build needs the public Supabase URL and publishable/anon key at build
time; Next.js embeds these two public values in browser bundles. Supply the
web env file to Compose when building. Never pass worker secret keys as build
arguments. Rebuild the web image if the public Supabase project changes.

Apply reviewed forward-only migrations before code that requires them. Compare
local and remote migration history after applying them. Then build immutable
images and record their digests:

```sh
docker compose --env-file deploy/env/web.env -f deploy/compose.yaml --profile dispatch build web worker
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
docker compose -f deploy/compose.yaml --profile dispatch up -d worker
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
sign-out, callback, password reset, Content, Schedule, Team, WhatsApp numbers, publishing groups, and Edit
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
docker compose -f deploy/compose.yaml --profile dispatch up -d --no-build worker
docker compose -f deploy/compose.yaml ps
```

Do not use `docker compose down -v`; it deletes persistent WAHA/Caddy volumes.
Record the failed revision, restored image digests, health result, worker
restart time, and aggregate delivery counts after rollback.


## Trusted public origin behind a tunnel

Set server-only `POPAPOST_PUBLIC_ORIGIN` to the exact HTTPS app origin and retain
`POPAPOST_TENANT_DOMAINS` binding. Session middleware and invitation callbacks
must redirect to that public origin, not the proxy's loopback address. The public
pilot uses one configured tenant origin; a future shared multi-host deployment
must select a trusted origin for each registry-bound host instead of reusing one
fixed origin. Supabase redirect allowlists must explicitly include each origin.

The bounded read-only release check is
`node --use-system-ca apps/web/scripts/verify-public-link.mjs` on this Windows
pilot. It checks login/health and safe redirect destinations, without signing in,
changing data or calling WhatsApp. It does not prove real invitation delivery or
real-user sign-in; those remain required after custom SMTP setup.


## Initial account email setup

Hosted custom SMTP is currently off. Supabase's built-in mailer only permits
infrastructure organization team addresses and has a restrictive test quota.
Keep email verification enabled and do not invite masjid staff into the hosting
organization just to bypass this rule. Initial app accounts are still pending.
[Supabase SMTP requirements](https://supabase.com/docs/guides/auth/auth-smtp).

If no existing sender is available, Resend Free is a suitable small-pilot
candidate: currently 3,000 transactional emails/month and 100/day, with SMTP.
This is a researched option, not an account already created or a vendor selected
by the owner. Use a verified Popapost sending subdomain for app invitations and
password resets; a single product sending identity can serve multiple tenant
workspaces. Do not alter the masjid mailbox's existing MX routing.
[Resend pricing](https://resend.com/pricing),
[SMTP settings](https://resend.com/docs/send-with-smtp).

After the owner supplies/authorizes the sender service: verify its prescribed
DNS records, configure SMTP in the Popapost Supabase project's Auth settings,
retain exact redirect allowlists and send invitations only to the two authorized
initial addresses. `apps/web/scripts/invite-initial-accounts.mjs` is an
operator-only first bootstrap, using the separate ignored setup env; it refuses
non-empty workspaces and stops on failures. It creates the intended initial
roles only for the returned matching invite account and never marks an email
verified or assigns a password. If it stops after partial completion, inspect
only those authorized accounts and finish the missing step; do not repeat
invitations blindly. Afterwards use the owner-managed Team workflow.

The recipient must open the emailed invitation and choose their own password.
Verify owner/admin access on the actual HTTPS hostname before scheduling or
pairing production numbers. Never paste invitation links or credentials into
chat or repository logs.


## Sign-in-only policy (November 24)

Public signup is disabled in hosted Auth (`disable_signup=true`). Email
verification stays required. Landing/sign-in/invite screens provide no public
registration. Keep this backend setting during migration; UI hiding alone does
not enforce it. Existing accounts can still sign in and use password recovery.
Initial accounts must use a controlled operator activation process, with real
email verification; the two supplied initial identities are not created yet.
Team invitation links authorize membership for existing verified identities;
they do not themselves create Auth users. The full new-user onboarding path
remains pending an agreed verification/delivery mechanism. Resend is optional.


## Manual-link release (current)

SMTP is no longer required for the chosen onboarding model. The verified
`manage-access` Supabase function generates activation sessions only for the
specific invitation's reserved, unactivated identity. It requires the existing
password for active identities. Deploy with its explicit handler credential
checks; gateway JWT verification is disabled only because activation precedes
sign-in. Create/regenerate routes still validate real user JWTs and live roles.
No service key belongs in web.env; Supabase supplies it to the Edge runtime.
See [manual account access](MANUAL_ACCOUNT_ACCESS.md) for scope and operational
limits. Continuous WhatsApp dispatch remains paused during account setup.
