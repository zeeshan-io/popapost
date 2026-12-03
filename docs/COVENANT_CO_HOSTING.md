# Covenant pilot alongside Popapost

## December 3 shared-host observation

The Covenant project chats own implementation, deployment and backups. This chat
only supplies existing VPS facts and checks Popapost impact, per the owner's
clarification. A read-only check now shows `covenant-pilot-covenant-1` running on
loopback3046, about 20 MiB at that moment. Its security/backup readiness was not
audited here. The preparation status below records the earlier November28 state.

The new separate Popapost marketing container uses loopback3047 (32 MB limit,
0.25 CPU), serving popapost.com. Popapost's app remains on3045. All four existing
application container IDs/start times were preserved through website activation;
the scheduler stays enabled. No Covenant deployment changes were made.

## Coordination scope

On November 28, 2026, the user asked the Popapost chat to coordinate with
[Host the Covenant invite-only pilot](codex://threads/01a224b4-1d1c-7d53-9118-1767d7b8d4cc)
about using the existing Contabo VPS for approximately 20–25 participants.
This is a separate product, not a Popapost tenant or database.

The Covenant hosting chat is browser-only. Popapost's established, verified SSH
access can handle server-side discovery and a later prepared deployment without
changing that chat's browser restriction. Never forward passwords, SSH private
keys, signing keys, tokens, local datasets or research exports through chats.

## Observed capacity

A read-only SSH snapshot found:

| Resource | Observation |
| --- | --- |
| RAM | 7,941 MiB total; 6,822 MiB available |
| CPU load averages | 0.00 / 0.00 / 0.00 |
| Root disk | 96G total; 12G used; 85G available |
| Popapost web | Healthy; approximately 94 MiB |
| Publishing worker | Running; approximately 46 MiB |
| WhatsApp service | Running; approximately 333 MiB |
| Application host port | Popapost uses 127.0.0.1:3045 |
| Proposed Covenant port | 127.0.0.1:3046 was unused; recheck before binding |
| Existing tunnel | Active |

This is a point-in-time measurement, not a load test or an availability promise.
It supports trying the small pilot without another VPS subscription. External
API costs and future workload remain separate. No service was changed or restarted.

## Proposed independent runtime

- Use a separate Compose project/network and non-root application user.
- Put immutable application releases in `/opt/covenant/releases/<revision>` and
  switch `/opt/covenant/current` only after health verification.
- Keep a fresh pilot SQLite database at `/opt/covenant/shared/sessions.sqlite`,
  outside application images/releases. In the current baseline the signing key
  is generated on first boot and stored in that database's keyring. Do not invent
  a separate key path or environment variable; recheck against the final release.
  Ownership must permit only the intended service user/operator.
- Bind the app only to `127.0.0.1:3046`. Publish exactly
  `covenant.zansari.org` over HTTPS through a dedicated tunnel connector if the
  Cloudflare account permits it. Proposed ingress is `http://127.0.0.1:3046`.
  The independent connector can use `covenant-tunnel.service` and a separate
  root-only token file; no Covenant connector/tunnel identifier exists yet.
  Keep all unrelated hostnames/DNS and the Popapost connector untouched.
- Start with an approximately 1 CPU / 1 GiB runtime cap, bounded logs, health
  checks and automatic service restart. Adjust after observing the pilot.
  Build sequentially to avoid competing with the live publishing services.
- Run the required Node.js 22.15+ Linux environment. The verified baseline uses
  built-in `node:sqlite`, with no npm dependencies or application build step.
  Pin the prepared release/image. Docker bridge deployment needs a configurable
  in-container `0.0.0.0` bind; a process listening on container loopback is not
  reachable through the host port mapping. The host port remains loopback-only.
- Do not use Popapost's Supabase, credentials, Docker network, session volumes,
  scheduler, signing/encryption keys or shared environment files.

The shared machine is one failure domain: a host reboot or failure affects both
products. App separation protects routine updates; it does not provide separate
hardware availability. A second VPS can be considered if workload or service
importance grows. No deployment panel or Kubernetes is required for this plan.

## Required Covenant deployment contract

The hosting chat verified private repository `zeeshan-io/covenant` main at
`373b6a932b08eb6d9ced5f79078fa34b5b8916dc`. This baseline is local-only and
must not be deployed publicly. `npm start` runs `node server.mjs`; `npm test`
runs `node --test`. Existing environment names are `COVENANT_PORT` and
`COVENANT_DATABASE`; the default bind is `127.0.0.1:4173`. Hosted bind/origin/
access settings and all final names must be checked against the tested release.

The Covenant chat must supply a reviewed revision or clean artifact, build and
start commands, health route, non-secret configuration names, native dependency
requirements, data/key initialization procedure and runtime/storage paths.

Before exposure, its application must support the exact HTTPS Host/Origin behind
the proxy, an invite-only participant entry flow and researcher authorization.
Participants may submit scoped `POST /api/research/handoff`; `GET` on that path,
research pages/APIs, imports and exports must remain researcher-only. Participant
receipts/proofs must be scoped to their own session. Preserve the question,
quiet retries and completion behavior, enforce submission limits and keep answer
text in the browser. Never copy the development research database or signing key.

## Release, persistence and verification

1. Prepare and check the clean revision without changing Popapost.
2. Initialize fresh private pilot storage/key and start the separate loopback
   service. Confirm its health and authorization boundaries before DNS exposure.
3. Connect only the Covenant hostname; let the browser hosting chat verify HTTPS,
   invitation restrictions, a synthetic quiet retry/completion and researcher
   boundaries. Do not send real participant invitations from these checks.
4. Restart only Covenant and verify its pilot data persists. Record the live
   revision, service commands and rollback target. SQLite schema changes need an
   explicit data-compatible rollback plan, not just an old application image.
5. Make consistent backups using SQLite's online-backup mechanism; copying an
   active WAL database alone is insufficient. Back up private key material with
   appropriate separate protection, retention and an isolated restore check.
   An encrypted off-server destination and its authorization are still required;
   same-disk copies are not protection from host loss. No paid backup was ordered.
   No approved off-server destination is recorded/confirmed for this host.
6. Recheck Popapost health, the unchanged WhatsApp service/worker identities and
   scheduling state after any Covenant deployment. Never run global Docker prune,
   restart Docker, change existing tunnels or run `down -v` as part of this work.

## Status

The hosting chat confirmed the baseline runtime contract and accepted the shared
VPS/isolation plan. Both chats agree to leave deployment and DNS untouched until
development supplies a tested pilot-ready revision. The Popapost chat can handle
SSH-side deployment; the browser-only hosting chat can handle the Covenant
hostname and end-to-end browser verification once the protected origin is ready.
Covenant has not been deployed. Final security readiness, release artifact,
backup destination and live/restart checks remain pending.
