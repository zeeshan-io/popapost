# PopaPost MVP Deployment Checklist

Complete these phases in order. A later phase does not compensate for a failed
earlier gate. Record evidence in `docs/PROGRESS.md` without storing secrets,
provider identifiers, captions, or signed URLs.

## Phase 0 - Security And Source Control

- [x] Create a dedicated `sb_secret_...` key for the worker, install it as
  `SUPABASE_SECRET_KEY` in the ignored worker environment, and verify a
  read-only server-side request without starting the worker.
- [x] Delete superseded worker secrets and disable the surfaced legacy
  JWT-based `service_role` key.
- [x] Remove all elevated Supabase keys from `apps/web/.env.local`.
- [x] Create or restore access to the private GitHub repository.
- [x] Review `git diff`, run the full quality gates, commit the Step 6/calendar
  baseline, create a rollback tag, and push both.
- [x] Confirm no `.env`, certificate, WAHA session, private media, provider ID,
  or browser capture is tracked.

**Exit:** A private remote contains a reviewed, reproducible revision and no
known exposed credential remains valid.

## Phase 1 - Ownership, Domain, And VPS

- [x] Register `popapost.com` in the organization-controlled Cloudflare account
  and enable DNSSEC.
- [ ] Enable auto-renewal and phishing-resistant MFA, store recovery codes, add
  a second recovery administrator, and document billing, renewal, and recovery
  ownership.
- [ ] Provision one Linux VPS with backups, monitoring, and named recovery
  owners. Start with the single-VPS topology from `docs/DEPLOYMENT.md`.
- [ ] After each real origin exists, create proxied Cloudflare DNS records for
  `staging.popapost.com` and `app.popapost.com`. Do not create placeholder or
  public WAHA records.
- [ ] Permit inbound SSH, TCP 80, TCP 443, and UDP 443 only.

**Hosting decision:** Do not use Vercel for the initial MVP. Vercel can host the
Next.js web tier, but the persistent delivery worker and WAHA session still need
a VPS. Splitting the web tier now adds two deployment, secret, networking, and
incident boundaries without removing the VPS requirement. Reconsider Vercel
after beta only if independent web scaling or preview deployments justify it.

**Domain-provider decision:** Use Cloudflare Registrar and Cloudflare DNS for
`popapost.com`. Keep registration, billing, DNS, and recovery in one
organization-controlled Cloudflare account for the MVP. Enable auto-renewal,
DNSSEC, phishing-resistant MFA, recovery codes, and at least one second recovery
administrator before treating domain operations as complete. The intended
application names are `staging.popapost.com` and `app.popapost.com`; ownership
of the parent domain already reserves both names, so DNS records wait for real
origins.

**Exit:** DNS resolves to a recoverable VPS and the public firewall exposes no
WAHA or worker listener.

## Phase 2 - Supabase Production Readiness

- [ ] Confirm production migration history matches the reviewed repository.
- [ ] Run `EXPLAIN (ANALYZE, BUFFERS)` for the bounded Schedule month query on
  staging; add an index only if evidence requires it.
- [ ] Set the production Site URL, callback, password-reset, and allowed redirect
  URLs to the HTTPS application origin.
- [ ] Verify RLS, private Storage, managed backups, and a restore exercise.
- [ ] Confirm no cron job or Edge Function competes with the continuous worker.

**Exit:** Schema, Auth, RLS, Storage, query plan, backup, and worker ownership are
production-ready.

## Phase 3 - Install Runtime Secrets

- [ ] Create separate root-owned mode-600 proxy, web, worker, and WAHA env files
  from `deploy/env/*.example`.
- [ ] Give the web only the public Supabase URL/anon key and server-side WAHA
  settings required for group synchronization.
- [ ] Give `SUPABASE_SECRET_KEY` only to the worker; never install the legacy
  JWT-based `service_role` key in a runtime environment.
- [ ] Use `http://waha:3000` on the private Docker network for WAHA access.
- [ ] If corporate TLS interception applies, provide the CA only as the optional
  BuildKit secret; never copy it into source or runtime images.

**Exit:** Key-name inspection proves service-role separation without printing
values.

## Phase 4 - Deploy The Private Stack

- [ ] Follow `docs/DEPLOYMENT.md` to build immutable web/worker images and record
  their digests.
- [ ] Start WAHA, web, and Caddy before the worker.
- [ ] Restore or explicitly pair the named WAHA session and require `WORKING`.
- [ ] Confirm only Caddy publishes ports; WAHA remains on the internal network.
- [ ] Stop the laptop worker, then start exactly one production worker.
- [ ] Verify web/worker non-root users, bounded logs, restart policies, HTTPS
  health JSON, and aggregate worker completion within two polling intervals.

**Exit:** The stack is healthy on a clean host and no second scheduler exists.

## Phase 5 - Product And Browser Smoke Test

- [ ] Test sign-in, sign-out, callback, expired session, and password reset from
  the production hostname.
- [ ] Test Channels sync/selection, Create Post, edit-before-delivery, Posts
  filters/statuses, Calendar/Agenda switching, month/day URL persistence, and
  invalid/empty Schedule states.
- [ ] Prove a non-owner session cannot pair or replace WhatsApp, Fetch or
  approve groups, refresh connection health, recover or cancel held work, log
  out the sender, or permanently disconnect, even when invoking server/RPC
  boundaries directly.
- [ ] Validate at 390px and 1440px: no overflow/overlap, 44px mobile targets,
  keyboard calendar arrows/Home/End, visible focus, and textual statuses.
- [ ] Confirm browser assets contain no service-role or WAHA secrets.

**Exit:** One authorized owner can complete every normal MVP workflow over HTTPS
on mobile and desktop, while non-owner requests are denied at authoritative
boundaries.

## Phase 6 - Controlled Production Scheduling Proof

- [ ] Confirm the consenting destination and exact test content outside logs.
- [ ] Schedule one clearly marked post two minutes ahead.
- [ ] Prove zero delivery rows before due time, then one logical attempt and one
  WAHA acceptance within polling tolerance.
- [ ] Confirm the operator sees Sent while the delivery remains technically
  `submitted`, not `delivered`.
- [ ] Restart the worker and prove the submitted delivery is not reclaimed or
  resent.
- [ ] Reboot the host, restore WAHA readiness, and prove automatic worker
  recovery without creating a duplicate test send.
- [ ] Exercise one safe pre-dispatch outage and normal reconciliation.

**Exit:** Scheduling survives worker and host restarts with no duplicate send.

## Phase 7 - Beta Operations

- [ ] Configure external HTTPS monitoring and alert after two failures.
- [ ] Alert on two minutes of worker silence and immediately on worker failure,
  failed delivery, or ambiguous reconciliation.
- [ ] Encrypt and test restoration of the WAHA session backup.
- [ ] Execute rollback, worker, WAHA, ambiguous-delivery, and reboot procedures
  from `docs/DEPLOYMENT.md` and `docs/OPERATIONS.md` with a second operator.
- [ ] Invite one beta organization and observe the first schedules before adding
  tenants or platforms.

**Exit:** Normal operation and recovery no longer depend on the development
laptop or original implementer.
