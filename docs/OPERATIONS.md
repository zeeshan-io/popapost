# PopaPost Operations Runbook

Local Team checkpoint: owners can revoke unused invitations or remove
administrators from `/dashboard/team`. Removal preserves existing schedules and
audit history; it does not cancel scheduled content. Lost invitation links must
be revoked and recreated. Do not promote memberships manually. This feature is
locally verified; the team migration has not been applied to the hosted pilot.
Use [local development](LOCAL_DEVELOPMENT.md) for the isolated test stack.

These procedures preserve the core delivery rule: provider acceptance is
`submitted`, not confirmed delivery, and submitted or ambiguous post-dispatch
work is never automatically resent.

The `dispatch` Compose profile keeps the sender out of initial infrastructure
startup. It does not disable an already running worker. Review overdue work and
connection readiness before explicitly starting the worker; once enabled, its
restart policy remains automatic. WAHA requires both its private service network
and outbound egress network, with no host-published API port.

## Routine Checks

- HTTPS monitor: alert after two consecutive failures of `/api/health`.
- Worker monitor: alert when no `delivery_worker_completed` aggregate event is
  observed for two minutes.
- Immediate alerts: `delivery_worker_failed`, non-zero `failed`, or non-zero
  `reconciledAmbiguous`.
- WAHA: separately verify the configured session is `WORKING`; web health does
  not assert WhatsApp readiness.
- Review disk usage and bounded container-log retention weekly.

Never print environment values, provider responses, destination identifiers,
captions, signed URLs, or message IDs while diagnosing an incident.

## Web Health Failure

**Symptom:** HTTPS health fails twice or Caddy reports web unavailable.

**Safe checks:** Verify DNS/TLS externally, then run `docker compose -f
deploy/compose.yaml ps`. Inspect aggregate process state, not environment
values. The health endpoint must return HTTP 200 and exactly
`{"status":"ok"}`.

**Recovery:** Recreate only the unhealthy web service with the current
immutable image, then verify HTTPS health and authentication flows.

```sh
docker compose -f deploy/compose.yaml up -d --no-deps --force-recreate web
curl --fail --silent --show-error "https://${APP_DOMAIN}/api/health"
```

**No-resend guard:** Do not restart or scale the worker for a web-only outage.

**Escalate when:** The process repeatedly exits, TLS cannot renew, or production
Auth callbacks fail after health returns.

**Record:** Image digest, outage interval, health results, and affected routes.

## Worker Silence Or Failure

**Symptom:** No completion event for two minutes, a failure event, or the
container is not running.

**Safe checks:** Confirm only one intended production worker boundary exists.
Check container state and aggregate worker events. Compare due, claimed,
submitted, failed, and ambiguous counts without selecting content or provider
identifiers.

**Recovery:** Restart the single worker. Its normal startup order reconciles
expired claims before claiming due work.

```sh
docker compose -f deploy/compose.yaml --profile dispatch up -d --no-deps --force-recreate worker
docker compose -f deploy/compose.yaml ps worker
```

**No-resend guard:** Never reset submitted deliveries. Never manually requeue a
post-dispatch claim. Let fenced reconciliation classify expired claims.

**Escalate when:** Failed/ambiguous counts increase, the service-role boundary
cannot reach Supabase, or repeated restarts do not restore completion events.

**Record:** Silence interval, aggregate state before and after recovery,
container restart count, and first successful completion timestamp.

## WAHA Session Not Working

**Symptom:** Authorized group sync fails, pre-dispatch provider calls fail, or
the configured session is not `WORKING`.

**Safe checks:** Use the authenticated WAHA status endpoint from inside the
private network. Do not print startup logs because they may contain generated
credentials or destination metadata. Confirm the persistent session volume is
mounted and WAHA has no host-published port.

**Recovery:** Stop the worker before restarting WAHA. Start the existing named
session explicitly after WAHA is healthy. Re-pair only when the persisted
session cannot be recovered and the WhatsApp-session owner approves it.

```sh
docker compose -f deploy/compose.yaml stop worker
docker compose -f deploy/compose.yaml up -d --no-deps --force-recreate waha
# Confirm the named session is WORKING through the authenticated private API.
docker compose -f deploy/compose.yaml --profile dispatch up -d worker
```

**No-resend guard:** Inspect aggregate delivery state before starting the
worker. Submitted and ambiguous work must remain untouched.

**Escalate when:** Re-pairing is required, the encrypted session backup cannot
be restored, or provider acceptance occurred immediately before the outage.

**Record:** Session state transitions, restart time, backup used, worker stop
and start times, and aggregate delivery state.

## Ambiguous Delivery

**Symptom:** `reconciledAmbiguous` is non-zero or a delivery has an ambiguous
post-dispatch failure classification.

**Safe checks:** Confirm dispatch was recorded and no submitted outcome exists.
Do not guess a WAHA lookup route or expose the provider response.

**Recovery:** There is no automatic resend. Keep the delivery terminal and ask
an authorized operator to verify the consenting destination outside PopaPost.
Choose any manual follow-up as a new, explicitly reviewed publication rather
than mutating the original attempt.

**No-resend guard:** Never move ambiguous work back to scheduled or claimed.

**Escalate when:** Human verification is inconclusive, ambiguity repeats, or
the provider contract changes.

**Record:** Delivery ID only in restricted incident storage, aggregate timing,
human decision, and corrective action. Do not record content or provider IDs.

## Backup And Restore

- Verify managed Supabase backups and perform a documented restore exercise on
  a non-production project before beta launch.
- Back up the `waha_sessions` volume encrypted to access-controlled storage.
- Do not back up runtime environment files with general application artifacts.
- Test WAHA restore without starting the delivery worker.
- Record backup timestamp, encryption owner, retention, and restore evidence.

## Host Reboot Recovery

**Symptom:** Planned reboot or host outage.

**Safe checks:** Before a planned reboot, stop the worker and record aggregate
delivery state. After boot, confirm Docker, Caddy, web health, volume mounts,
and WAHA `WORKING` state before allowing delivery polling.

**Recovery:** Start WAHA/web/Caddy first. Start exactly one worker only after
the WhatsApp session and ownership boundary are confirmed.

```sh
docker compose -f deploy/compose.yaml up -d waha web caddy
curl --fail --silent --show-error "https://${APP_DOMAIN}/api/health"
# Confirm the named WAHA session is WORKING.
docker compose -f deploy/compose.yaml --profile dispatch up -d worker
docker compose -f deploy/compose.yaml ps
```

**No-resend guard:** Do not create a test resend after reboot. First prove the
previous submitted delivery remains submitted and was not reclaimed.

**Escalate when:** Persistent volumes are missing, WAHA requires re-pairing,
ambiguous work appears, or more than one worker is active.

**Record:** Reboot interval, service readiness order, health/session checks,
worker recovery timestamp, and aggregate before/after delivery counts.


## Public laptop pilot (November 24)

`masjidkhadijah.popapost.com` currently reaches loopback web port 3045 through
the named Cloudflare Tunnel. It uses the hosted database and a new empty tenant;
local test schedules and pairings are not copied. Dispatch is paused and no
worker is running. Keep the laptop awake, its Internet connection active, the
web process and connector running to keep the link available. A web app on the
laptop is not a background service after reboot.

Private runtime configuration lives in `deploy/env/masjid-web.env`; connector
credentials are in `deploy/env/cloudflare-tunnel.token`. PID files and logs live
under `deploy/run`. Before stopping any recorded PID, verify its current command
and executable: operating systems can reuse PIDs. Never print raw provider logs,
connector tokens or setup keys. The paired WAHA Docker volume must survive any
web restart. Stopping web/tunnel does not erase hosted content or schedules.

During migration, stop dispatch first and preserve accepted/uncertain outcomes.
Start the new web origin with the same hosted project and hostname mapping,
then redirect the tunnel/origin only after private health checks. WhatsApp
session state needs deliberate transfer or fresh approved pairing; never start
the same linked session on laptop and server simultaneously. Resume exactly one
worker only after destination/queue review and a bounded authorized test.

Auth uses the configured trusted `POPAPOST_PUBLIC_ORIGIN` for absolute redirects
behind the tunnel. Supabase Auth Site URL and exact callback variants must match.
Custom SMTP is required for real-user invitations; the default restricted mailer
is insufficient. Initial verified sign-in and later Team invitations remain a
launch gate. Never mark emails verified directly to bypass delivery.


## Manual account activation supersedes the SMTP prerequisite

The owner chose private activation links. Follow [manual account access](MANUAL_ACCOUNT_ACCESS.md)
for the Developer bootstrap, client Owner invitation, token replacement/revocation
and recorded support sessions. Do not reopen public signup or require Resend.
Manual delivery is trusted invitation delivery, not an independent mailbox check.
Existing users must use their existing password when joining another workspace.
The earlier SMTP notes apply only if email-based invitations/recovery are enabled
in the future. Current password help directs users to the workspace owner for an
identity-checked recovery process; do not mint recovery access merely from an
email address typed into a public form.
