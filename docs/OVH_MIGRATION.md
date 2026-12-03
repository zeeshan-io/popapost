# OVH migration: purchase and deployment handoff

> Provider decision superseded: the user purchased Contabo instead. Follow
> [Contabo migration](CONTABO_MIGRATION.md). No OVH purchase was made.

Prepared November 24, 2026 after the user chose OVH. No OVH order, payment,
server provisioning or SSH session has been performed. The live app remains
on the laptop through Cloudflare Tunnel, with dispatch paused.

## Order specification

- OVHcloud Canada, VPS-1 **2027** (`vps-2027-model1`), standard region.
- 2 vCores, 4 GB RAM, 40 GB NVMe; Canadian location such as BHS if in stock.
- Plain Ubuntu 24.04 LTS; no licensed hosting panel or Windows add-on.
- Month-to-month / zero commitment: CA$7.30 before tax in the public Canadian
  catalog checked today. CA$6.20 is the 12-month upfront mode, not monthly
  billing. Confirm actual checkout total, availability and renewal terms.
- Keep the included daily backup; inspect any optional paid backup/monitoring
  selections rather than adding them automatically.

[Product](https://www.ovhcloud.com/en-ca/vps/),
[Canadian order catalog](https://ca.api.ovh.com/v1/order/catalog/public/vps?ovhSubsidiary=CA),
[First connection](https://docs.ovhcloud.com/en/guides/bare-metal-cloud/virtual-private-servers/starting-with-a-vps).

Needed from the user: OVH account/billing checkout, access to the new server
using its IP and an SSH key, and the intended WhatsApp phone(s) available for
pairing. Generate/install the deployment public key during server setup; keep
the private key local and separate from the release artifact. No new domain,
Vercel subscription, Supabase project/plan or email-sending service is needed.

## Migration sequence

1. Prepare a reviewable immutable release from the current dirty workspace.
   Do not deploy the older Git HEAD by itself: current activation, Developer,
   content, planner and sender work is not committed there yet. Exclude .git,
   local secrets, activation credentials, media, browser evidence and paired
   session volumes from any source/image artifact.
2. Configure SSH-key access, Docker Engine/Compose and reboot startup. Keep the
   same hosted Supabase project, tenant UUID, Auth settings and Edge function.
   No account or content recreation and no database data export are required
   merely to move the web/provider processes.
3. Build web and worker sequentially; use the pinned GOWS-only WAHA image already
   used in the phone proof, not the larger generic image by accident. Keep the
   provider API private and its session volume persistent. Separate web/public
   config, private WAHA credentials and dedicated worker credentials.
4. Start only web and WAHA with dispatch paused. Reuse the existing named
   Cloudflare Tunnel and hostname for the first cutover. Its current remote
   origin is http://127.0.0.1:3045: bind the VPS web port only on that loopback
   address and run cloudflared on the host as a restarting service. No public
   web/provider port is needed for this tunnel route. Existing Caddy/direct
   HTTPS remains a separate documented deployment path, not an extra service
   required alongside the tunnel.
5. Verify the VPS origin privately. Stop the laptop connector before activating
   the VPS connector for this same tunnel, to avoid traffic alternating between
   the two machines. If cutover fails, stop the new connector and restore the
   old laptop connector. Never let laptop and VPS dispatch workers run together.
6. Sign in on the unchanged public URL. Pair the intended number(s) and approve
   the intended publishing groups in the hosted Masjid workspace. The earlier
   local test database's phone approvals are not production authorization and
   must not be copied automatically. Do not move a live linked session to two
   active providers at once.
7. Review the actual pending queue and request/perform one bounded, authorized
   scheduled-send test with the laptop off. Prove restart/reboot pairing and
   delivery history before enabling the sole unattended worker. A process
   starting automatically is not itself evidence of a successful send.
8. Protect session backups/credentials, set monitoring and document rollback.
   OVH's server backup does not back up the separate Supabase database. Retain
   Supabase Free for this pilot and its existing availability/quota limits.

The public hostname, Developer and client accounts, content, schedules and
Supabase function can remain unchanged. This moves the always-on web and
WhatsApp processes off the laptop and frees its Docker resources after a
successful cutover; it is not a new standalone app.
