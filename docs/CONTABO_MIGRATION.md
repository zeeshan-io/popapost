# Contabo migration

## Current state

The VPS is deployed and the existing public domain now reaches Contabo.
The separate public marketing site now serves https://popapost.com/ on private
port 3047; the application remains on 3045. See [marketing deployment](../deploy/marketing/README.md)
for the static release and rollback. Publishing it did not restart the application,
WhatsApp provider, scheduler or the independently running Covenant service.
Current web release: `666368cf14bb6249` (December 5 cross-number schedule
clash warnings in bulk planning and individual creation/editing, plus the earlier
image-first form, upload feedback, returning sessions, connection/group UI,
invitation previews and persistent Server Actions compatibility repair).
Previous web release `04d2f9cf915c3d56` is retained for rollback. The clash update
needed no database migration and did not change existing scheduled posts.
Worker image `0518f58c3eda9cfc` is now running continuously after the confirmed
cloud test. Earlier web releases are retained for rollback.
Verified in the November 24–25 deployment: strict SSH key authentication,
Ubuntu 24.04.5 LTS, 4 vCPU, approximately 8 GB RAM and a 96 GB root filesystem.
Docker 29.10.1, Compose v5.8.0 and cloudflared 2026.11.2 were installed from
official signed repositories. The web app and private WAHA service recovered
automatically after a host reboot. The laptop public web process and connector
are stopped; local development and other projects were left alone.

Public health/sign-in return 200 and unsigned Content/Schedule redirect to
sign-in. The existing Developer account opened its recorded support session and
loaded the hosted Content library and America/Toronto monthly planner. Existing
Supabase data/accounts were retained; no database export, reset or schema change
was needed. The owner approved a group, saved/scheduled their test and explicitly
authorized its one-shot dispatch. VPS submitted one message; the owner confirmed
receipt exactly once. The test has one submitted delivery and its post is sent.
The paired session recovered after a real provider restart without pairing again.
Continuous dispatch is enabled, its completed polls report no repeat send, and
the pilot banner is disabled. All compute/provider calls are on the VPS.

The selected configuration before checkout was Cloud VPS Core 4, one-month
term, US Central, 4 vCPU, 8 GB RAM, 100 GB SSD and Ubuntu 24.04. The user removed
Auto Backup. The displayed recurring price was EUR 6.55, plus EUR 2 setup.
Verify the delivered server and invoice before configuring it; a payment
confirmation alone does not establish all delivered specifications.

This replaces OVH as the selected provider. `OVH_MIGRATION.md` records the older
option, not an OVH purchase. Do not place another order.

## Access and release preparation

Latest web archive: `666368cf14bb6249`, 238 files, SHA256
`a55afc42d0c7e4f815a5eb109cb734fc83df7fd414903d4d72463aa134111f47`.
Production build, 38-action backward compatibility, public health and live
read-only warning/acknowledgement checks passed. The provider, worker, public
marketing site and Covenant container identities/start times were preserved.
Earlier image-first archive: `04d2f9cf915c3d56`, 232 files, SHA256
`bf5def75b5a47622622c1dee3c79a552b0a06e9632a3fefa8437307f264cb65b`.
The earlier UI-only candidate `68b1a222b6a6dc70` was not activated. Final build,
38-action compatibility and private health checks passed. Public activation and
legacy invitation pages serve the branded metadata at their new preview URLs.
Web-only cutover preserved the running worker and provider container identities.
The latest update also passed public health/anonymous redirect checks and a real
returning Developer session entered directly from the root. Automatic scheduling
remains enabled and its completed polls are healthy. The preceding web release
`6e30d52d3c862835` remains available for rollback.

Current dispatch: `popapost-worker-1`, original worker image, healthy completed
polls and `unless-stopped` restart policy. `POPAPOST_DISPATCH_PAUSED=0` in the
private web config removes the pilot banner. The user authorized this activation
after confirming the exact cloud test receipt. No submitted/held item was replayed.

Initial deployed immutable source release: `0518f58c3eda9cfc`, 224 files.
Archive SHA256: `7d975f122944a33809fed49adc8ca9660a54865c27bd7e590ddb0f7b0e9290a2`.
`deploy/package-release.py` packages the dirty workspace with a per-file manifest
and excludes real configuration, sessions, dependencies and operator artifacts.
The artifact was transferred over verified SSH and its checksum checked before
extraction. Both production images built on the VPS, including Next type/lint
validation. Image references: `popapost-web:0518f58c3eda9cfc` and
`popapost-worker:0518f58c3eda9cfc`.

The November 25 connection loading/status update is web release
`94dc7634a323adb5`, also 224 files, with archive SHA256
`e519ff3abf129add598fb182983914b409ddc50706bed2017ec7ee2f0ae691e6`.
Its manifest differs in only the connection manager, connection actions and
connection server orchestration. The worker remains on the initial image;
the initial web image/release is retained for rollback. Activation uses
`up -d --no-deps web`, with private health and an unchanged provider-container
identity/start-time assertion. Never restart the phone service for this UI fix.

Runtime layout:

- `/opt/popapost/releases/<release>`: immutable application snapshots.
- `/opt/popapost/current`: symlink to the active web release.
- `/opt/popapost/shared`: root-only directory; separate mode-600 env/token files.
- `/opt/popapost/shared/compose`: operator wrapper with both Compose files and
  explicit shared runtime env paths. Never print its rendered secret config.
- `popapost-tunnel.service`: enabled host service using `--token-file`, the
  existing tunnel and loopback metrics. Docker is enabled at boot.

The existing `popapost_delivery_worker_1` Supabase credential was retained only
in private worker configuration and validated with a read-only tenant count.
It is absent from web configuration/build arguments. The worker was kept stopped
during initial migration; the current enabled state and authorized test receipt
are recorded above. Do not use the preparation pause state as the live state.

The preparation checklist below remains useful for rebuilding or moving again:

- Wait for the assigned server and confirm its address in the Contabo panel.
  The user handles password entry. Generate a dedicated SSH deployment key,
  keep its private half outside the release artifact, and install the public
  half through authorized server access. Verify the server host key before
  trusting the connection. Do not disable host-key checking.
- Prepare an immutable release from the current workspace, including its
  uncommitted implementation. The old Git HEAD is not the current application.
  Exclude `.git`, dependencies, build outputs, local Supabase state, real env
  files, credentials, activation JSON, sessions, uploaded media and operator
  evidence. Transfer runtime credentials separately over SSH.
- Keep the existing hosted Supabase project, organization UUID, Auth accounts,
  invitation flow, Storage and deployed access function. Moving compute does
  not require a database export, reset, new tenant or new accounts.
- Install Docker Engine/Compose and cloudflared from official sources. Configure
  reboot startup and preserve SSH/recovery access. Build the release on the VPS
  sequentially, to avoid using the laptop's Docker resources for another build.

## Tunnel deployment

Use `deploy/compose.yaml` plus `deploy/compose.tunnel.yaml`. The override uses
the phone-tested GOWS-only WAHA image and loopback port 3045 for web. Caddy is
an optional `direct-https` profile; do not start it with the tunnel deployment.
WAHA has no host-published port. Its named session volume survives container
replacement; never use `down -v`.

Create separate operator-owned, mode-600 web, worker and WAHA env files from
the examples. Web uses `WAHA_BASE_URL=http://waha:3000`, the existing hosted
public Supabase configuration, the correct tenant mapping/public HTTPS origin,
and `POPAPOST_DISPATCH_PAUSED=1`. Do not copy the laptop's loopback WAHA URL.
Never place the privileged Supabase worker key in the web env or build args.
Supply any required proxy env path during Compose validation, even though
Caddy is inactive.

From the release directory, after setting non-secret image tags to this release:

```sh
docker compose --env-file deploy/env/web.env -f deploy/compose.yaml -f deploy/compose.tunnel.yaml config --quiet
docker compose --env-file deploy/env/web.env -f deploy/compose.yaml -f deploy/compose.tunnel.yaml build web
docker compose --env-file deploy/env/web.env -f deploy/compose.yaml -f deploy/compose.tunnel.yaml --profile dispatch build worker
docker compose --env-file deploy/env/web.env -f deploy/compose.yaml -f deploy/compose.tunnel.yaml up -d web waha
curl --fail --silent --show-error http://127.0.0.1:3045/api/health
```

Build commands do not start dispatch. Do not target `worker` in `up` until
the real sender connections and pending queue are reviewed. Explicit targeting
can activate a profiled service. The pause banner is not a worker kill switch.

Run cloudflared as a host service using the existing named tunnel and its
current `http://127.0.0.1:3045` origin. Stop the laptop connector before starting
the VPS connector so requests do not alternate between hosts. Preserve the
old origin for rollback. Do not expose provider or local database ports.
The domain stays `masjidkhadijah.popapost.com`.

## Pairing, verification and rollback

- Verify private health before switching the connector, then public sign-in,
  Content and Schedule. Do not recreate the Developer or client accounts.
- Pair/confirm the intended phones and explicitly approve the publishing groups
  in the hosted workspace. Local test approvals are not production approval.
  Do not run the same linked session on two active providers.
- The override enables WAHA's restart-of-previously-running-sessions behavior.
  Confirm it with an actual service/host restart; persistent files alone do not
  prove a successful reconnect. Logged-out phones still need human pairing.
- Before unattended dispatch, obtain authorization for one bounded scheduled
  test with its intended sender/group. Review overdue and held items. Keep
  exactly one delivery worker, and verify the public app/send with the laptop
  off plus restart persistence. Do not automatically release connection holds
  or replay submitted/ambiguous deliveries.
- Roll back by stopping the VPS worker and connector first, then restoring the
  laptop connector and compatible app. Never run both workers during cutover.
  Retain both origins until the VPS is proven.

## Backups and open work

### Server Actions across web releases

Content saving from an already-open form failed when a later build changed
Next's Server Action IDs. The deployment now preserves a private base64 AES key
at `/opt/popapost/shared/server-actions.key` (root-only mode 600). The affected
release's existing key was retained, rather than printing or rotating it.
`compose.tunnel.yaml` supplies `server_actions_key` as a BuildKit secret; the
Dockerfile exports `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` only for `next build`.
It is never a public variable or Docker build argument. Next embeds it in its
server output; it does not need to be a browser/runtime configuration value.

All production tunnel builds must provide that protected file. Future deliberate
rotation requires an open-form/reload plan. Include this file in protected
configuration recovery when backups are arranged. Before promoting a build,
compare the retained action IDs and key privately against the affected image;
never dump either manifest into logs. No authorization check is bypassed.
See [Next's documented deployment failure](https://nextjs.org/docs/messages/failed-to-find-server-action).

The repair source archive is `86fb18a49f7eca55`, SHA256
`28dfeab3869c1deebbf03dbe990fda982dccf63707a1b01b6fe739cc9d38779c`.
All 38 action IDs match the affected `94dc7634a323adb5` image with the same
private key. The repair built successfully and passed private health after a
web-only activation; the provider container and stopped-worker state were
asserted unchanged. Ask the user to retry their original draft; the diagnostic
does not create production fixture content. The new share metadata/assets also
pass the anonymous WhatsApp-style crawler check on the repaired deployment.

The user declined Contabo Auto Backup. Do not re-enable or purchase it. Docker
volumes are persistence, not an off-server backup. Arrange protected, encrypted
configuration and session backups with a defined destination and restore check.
No session/credential export or off-server backup has been performed by this
preparation. Restore only with the corresponding active provider stopped;
re-pairing may still be necessary. Supabase data needs its own recovery plan.

Remaining: protected off-server backup/recovery setup and operational ownership.
The Docker host boot path was tested before pairing, the paired provider restart
was tested after receipt, and worker restart policy is configured. A full host
reboot with the newly enabled worker has not been run.
The current idle sample was about 140 MiB web plus 442 MiB WAHA; this is a
single deployment snapshot, not a capacity guarantee for multiple masjids.
