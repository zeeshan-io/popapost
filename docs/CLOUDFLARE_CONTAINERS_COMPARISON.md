# Cloudflare Containers versus OVH for Popapost

Checked November 24, 2026. Keep Supabase Free for this pilot. No paid plan,
server or email service was purchased. The public pilot currently uses the
laptop through Cloudflare Tunnel; Containers is a separate paid product.

## Recommendation

Use the free laptop pilot now, then the month-to-month OVH VPS for continuous
operation. Cloudflare Containers can run the bridge, but is not the cheapest
straight transfer of this Docker deployment. Its strongest saving requires
sleeping between batches, persistent credentials outside the container, and a
proven reconnect-before-send implementation. Popapost has not proven that mode.

## Prices and assumptions

Amounts exclude tax, currency conversion/card fees, existing domain renewal,
optional backups and any WAHA license. Supabase remains Free, so no US$25
database charge is included. CPU figures are hypothetical, not measured usage.
730 running hours means 2,628,000 seconds.

| Option | Monthly infrastructure cost | Fit |
| --- | --- | --- |
| Existing laptop + Cloudflare Tunnel + Supabase Free | No new hosting subscription | Pilot only; laptop, web, tunnel and WhatsApp service must stay awake/online. |
| OVH VPS-1 2027, standard region, monthly | CA$7.30 | 2 vCore, 4 GB RAM, 40 GB disk; current Compose topology and persistent session volume fit this model. Stock/final checkout still need confirmation. |
| Cloudflare, one basic container running continuously | About US$12.63 | 1 GiB RAM, 4 GB ephemeral disk, average active CPU 0.02 vCPU. This is one container's compute estimate, not a validated full-stack quote. |
| Cloudflare, one standard-1 running continuously | About US$34.65 | 4 GiB RAM, 8 GB ephemeral disk, average active CPU 0.05 vCPU. Same resource-arithmetic qualification. |
| Cloudflare, short daily batches within allowances | From US$5 | Potential future experiment; rebuilding/reconnecting WhatsApp and booting only at due times are not currently verified. |

OVH's public Canadian order catalog was read directly. Select plan
`vps-2027-model1`, default renewal mode, zero commitment: CA$7.30/month.
`upfront12` is CA$6.20/month equivalent with 12 months commitment. The older
`vps-2025-model1` is a different CA$10.25 plan; Local Zone is also differently
priced. Do not mix those quotes. Catalog access does not prove regional stock.
[OVH catalog](https://ca.api.ovh.com/v1/order/catalog/public/vps?ovhSubsidiary=CA),
[OVH specifications](https://www.ovhcloud.com/en-ca/vps/).

Cloudflare requires Workers Paid, US$5/month, then container resource usage.
Monthly included allowances per account: 25 GiB-hours memory, 375 vCPU-minutes,
200 GB-hours disk. Overage is US$0.009/GiB-hour memory,
US$0.072/active-vCPU-hour CPU and US$0.000252/GB-hour disk. Memory/disk charge
for provisioned capacity while running; CPU charges active usage.
North America/Europe egress includes 1 TB, then US$0.025/GB. Worker, Durable
Object and log usage also apply; these estimates assume their allowances cover
the light pilot and exclude any overage. [Cloudflare pricing](https://developers.cloudflare.com/containers/platform/pricing/).

Basic example: $5 + (730 - 25) × $0.009 memory +
(730 × 4 - 200) × $0.000252 disk +
max(0, 730 × 0.02 - 6.25) × $0.072 CPU = $12.63.
Standard-1: $5 + (730 × 4 - 25) × $0.009 +
(730 × 8 - 200) × $0.000252 + (730 × 0.05 - 6.25) × $0.072 = $34.65.
Allowances are subtracted once across all containers, not once per tenant.
A 30-day example of five 60-second batches daily totals 2.5 running hours;
one basic container would fit the included resource allowances, but that is
arithmetic, not a measured WhatsApp startup/send duration or reliability result.

## Why a cron alone is not the full server requirement

Supabase Cron or an OS timer can trigger due work. The WhatsApp linked-device
service still needs its paired credentials and a live/re-established connection
when the trigger fires. A cron schedule does not retain pairing or make an
offline provider available. Our current test bridge uses persistent local
session files. Keep one active owner for each paired session, use the existing
database claims and outcome fences, and never duplicate a submitted/uncertain
message when restarting.

Cloudflare disks are ephemeral by default and reset after sleep. Immutable
snapshots are point-in-time, not continuously durable volumes. R2/FUSE is
possible, with different filesystem performance. WAHA documents PostgreSQL
session storage; using that would require scoped private credentials, a
compatible engine/version, migration and restart tests, and an appropriate
storage budget. Do not put session credentials in public object storage or in
app-facing tables. [Cloudflare FAQ](https://developers.cloudflare.com/containers/faq/),
[WAHA storage](https://waha.devlike.pro/docs/how-to/storages/).

Containers use Worker/Durable Object routing and lifecycle code; the present
Compose web/worker/WAHA services do not transfer unchanged. Instances can run
without a fixed maximum duration, but maintenance/exits can stop them. Automatic
restart and session restoration still need implementation.
[Lifecycle](https://developers.cloudflare.com/containers/concepts/architecture/).

## Growth to other masjids

Both options can serve multiple tenant workspaces. Tenant count does not require
one server/container per masjid. The existing organization membership, hostname
binding, per-number routing and group approval remain the authorization model.

OVH: share the initial host, measure RAM/CPU/reconnect behavior, resize when
needed, then shard WhatsApp sessions across hosts with exactly one owner per
session. OS patching, monitoring and persistent-volume backups remain ours.
Five workspaces sharing CA$7.30 compute is CA$1.46 each before other costs;
this division is not a tested five-customer capacity promise.

Cloudflare: reuse one paid account and choose shared or isolated instances.
Five continuously running basic containers at the same 0.02 active-vCPU average
would be about US$46.06 combined before ancillary overages. A shared container
can be cheaper but shares capacity/failure impact. Additional instances must
never load the same WhatsApp session concurrently. Its managed infrastructure
is useful, but it does not eliminate session coordination or tenant isolation.

An OVH VPS failure affects all tenants on it; a separate Cloudflare container can
limit process failures, while shared database/provider dependencies still exist.
Neither pilot configuration is high availability. Supabase Free inactivity
pausing and quotas remain relevant whichever compute host is chosen.

Provider Directory was attempted first; the installed CLI could not access its
configuration in this sandbox. No installation or purchase was made to unblock
research; primary provider docs/catalog supplied the comparison.
