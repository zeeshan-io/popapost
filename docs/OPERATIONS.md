# PopaPost Operations Runbook

These procedures preserve the core delivery rule: provider acceptance is
`submitted`, not confirmed delivery, and submitted or ambiguous post-dispatch
work is never automatically resent.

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
docker compose -f deploy/compose.yaml up -d --no-deps --force-recreate worker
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
docker compose -f deploy/compose.yaml up -d worker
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
docker compose -f deploy/compose.yaml up -d worker
docker compose -f deploy/compose.yaml ps
```

**No-resend guard:** Do not create a test resend after reboot. First prove the
previous submitted delivery remains submitted and was not reclaimed.

**Escalate when:** Persistent volumes are missing, WAHA requires re-pairing,
ambiguous work appears, or more than one worker is active.

**Record:** Reboot interval, service readiness order, health/session checks,
worker recovery timestamp, and aggregate before/after delivery counts.