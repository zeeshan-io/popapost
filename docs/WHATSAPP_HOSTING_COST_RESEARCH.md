# Popapost: multiple numbers, hosting costs, and growth

Research date: November 23, 2026. Scope: existing WhatsApp groups for Masjid
Khadijah, Rowdah Centre, and other paying organizations. Both existing Vercel and
Supabase accounts are on free plans, confirmed by the owner.

## November 24 Cloudflare Containers follow-up

See [the current Cloudflare versus OVH comparison](CLOUDFLARE_CONTAINERS_COMPARISON.md).
It retains Supabase Free, confirms the new OVH VPS-1 2027 monthly quote at
CA$7.30 and separates paid Containers from the free laptop Tunnel. Historical
commercial totals below include optional database costs and are not the pilot bill.

## Current budget revision: lean scheduling pilot

The owner rejected the CA$60-90 operating-budget suggestion. That earlier figure
included optional paid database hosting and operating allowances, not the minimum
required to send a few scheduled posts. Keep Supabase Free for the pilot; do not
upgrade Vercel/Supabase or provision paid monitoring as an assumed prerequisite.
The earlier commercial comparisons below remain reference material, not the
current pilot recommendation.

| Alternative | Approximate CA$ | Qualification |
| --- | ---: | --- |
| Google Compute Engine free-tier e2-micro | 5.24/month for IPv4, plus overages | Eligible VM and standard disk free; 1 GB RAM is a lean fit requiring a real memory/restart proof. |
| RackNerd 2.5 GB annual VPS offer | 40.20 upfront/year; 3.35/month equivalent | Advertised US$27.98/year. Small pilot candidate; availability/checkout must be confirmed. |
| RackNerd 4 GB annual VPS offer | 68.94 upfront/year; 5.75/month equivalent | Advertised US$47.98/year. More memory headroom while retaining a small bill. |
| OVH 4 GB month-to-month | 7.30/month | Existing verified catalog quote, no annual commitment; free Supabase retained. |
| Oracle Always Free | 0 within eligible limits | Capacity, reclamation, and image architecture still need checking. |
| Google Cloud Run + Scheduler on demand | Potentially near-zero compute for light use | Experimental for the existing WhatsApp bridge: reconnect, persistent auth, and scheduling latency must be proven first. |

RackNerd's prices are an advertised November 2026 annual promotion, not monthly
billing. Its FAQ describes same-rate renewal, but the linked order URL redirected
to a generic hosting page during this check; treat availability as unconfirmed.
[Advertised plans and renewal statement](https://www.racknerd.com/BlackFriday/).

Google's VM free tier covers one e2-micro's monthly hours in us-west1, us-central1,
or us-east1, 30 GB standard persistent disk, and 1 GB qualifying outbound data.
External IPv4 is separately US$0.005/hour, with only one hour/month free: a
730-hour estimate is US$3.645, approximately CA$5.24. Use `pd-standard`, not an
unpriced assumption about the console's default disk. A billing account is
required; build, snapshots, networking beyond allowances, and other products
can add charges. [Google free tier](https://docs.cloud.google.com/free/docs/free-cloud-features),
[IPv4 pricing](https://cloud.google.com/vpc/network-pricing),
[VM resources](https://docs.cloud.google.com/compute/docs/general-purpose-machines).

The cron trigger can be free: Cloud Scheduler includes three jobs per billing
account. One periodic due-work dispatcher can cover many scheduled posts. A
modeled five daily batches of 60 seconds at one vCPU/one GiB uses 9,000
vCPU-seconds and 9,000 GiB-seconds per month, within Cloud Run's published free
compute allowances. This is arithmetic, not a measured startup/send duration or
a guaranteed zero bill. [Scheduler prices](https://cloud.google.com/scheduler/pricing),
[Cloud Run prices](https://cloud.google.com/run/pricing).

Popapost already has a bounded `packages/delivery-worker/src/run-once.ts` entry
point. On a small persistent VPS, cron/systemd can invoke bounded processing
while WAHA remains available. Retain database claim/outcome fences and an
overlap lock; a cron retry must not become a second WhatsApp send.

For scale-to-zero Cloud Run, preserve linked-session credentials outside the
ephemeral container, use one active owner per session, reconnect before sending,
and never return success before the bounded operation is durably recorded.
Request-based services do not provide a continuous background CPU guarantee;
merely copying the current continuous-worker container there is insufficient.
Cold startup/reconnection adds latency, so test before promising a particular
send time. [Billing/background behaviour](https://docs.cloud.google.com/run/docs/configuring/billing-settings),
[container storage contract](https://docs.cloud.google.com/run/docs/container-contract),
[WAHA PostgreSQL session storage](https://waha.devlike.pro/docs/how-to/storages/).

Current comparison recommendation: OVH's CA$7.30 monthly 4 GB VPS is the better
fit for the existing Docker app than Google's roughly CA$5.24 free-tier VM/IP
combination, for about CA$2.06 more before tax/overages. The owner confirmed that
Supabase stays Free. This is a recommendation, not authorization to purchase or
deploy. Keep Cloud Run on-demand as a separate experiment if reconsidered later.

### Google VM versus OVH for the current implementation

Both are persistent VMs: WAHA can stay connected on either. Pairing once and
retaining session data is the same basic model. The previous start/reconnect/send/
stop discussion concerned Cloud Run scale-to-zero, not Google's free VM.

| Item | Google free-tier e2-micro | OVH VPS-1 month-to-month |
| --- | --- | --- |
| Approximate base CA$/month | 5.24 IPv4; eligible compute/disk free | 7.30 server/IPv4 |
| RAM | 1 GB | 4 GB |
| CPU | Two exposed vCPUs sharing about 0.25 core sustained, with short bursts | 2 vCores; no dedicated-physical-core performance claim |
| Disk in comparison | 30 GB standard persistent disk allowance | 40 GB NVMe |
| Outbound traffic | Qualifying 1 GB monthly free-tier allowance; other pricing depends on network tier | Advertised unlimited traffic for selected standard locations, with regional conditions |
| Backup | Snapshots/backup separately priced | Advertised daily VPS backup included; not a Supabase/media backup |
| Growth | Leaving the eligible size/region adds normal compute/disk charges | 8 GB / 4 vCore standard model lists CA$13.70 monthly |

Sources: [Google free allowances](https://docs.cloud.google.com/free/docs/free-cloud-features),
[CPU/RAM](https://docs.cloud.google.com/compute/docs/general-purpose-machines),
[network prices](https://cloud.google.com/vpc/network-pricing),
[OVH public catalog](https://ca.api.ovh.com/v1/order/catalog/public/vps?ovhSubsidiary=CA),
[OVH specifications](https://www.ovhcloud.com/en-ca/vps/).

The recommendation is an engineering assessment: web + worker + WAHA + OS have
more memory margin on OVH, making it a better initial multi-number/multi-masjid
host without moving the dashboard elsewhere. Google remains a valid lean pilot
if minimum spending or an existing Google Cloud environment takes precedence.
No customer capacity or availability benchmark was run on either host.

Supabase Cron exists as a platform feature, but read-only inspection of the
Popapost project on November 23 found neither `pg_cron` nor `pg_net` installed.
Do not describe a current Supabase scheduler as already configured.
[Supabase Cron](https://supabase.com/docs/guides/cron).

Prefer the existing supervised delivery-worker loop for minimum code change,
or invoke bounded processing through local cron/systemd. Both cost the same on
a fixed-price VM. Run one scheduling mechanism; preserve claim fencing and
no-resend rules. Hosted Supabase Cron would require an authenticated HTTPS
trigger on the server, while local scheduling keeps that boundary unnecessary.

This is research and a proposed direction, not a purchase decision or a claim of
implemented multi-number/multi-tenant support. No services were provisioned,
plans upgraded, projects transferred, or WhatsApp messages sent for this research.

## Findings

Multiple connected numbers are feasible. Each phone requires its own authorized
linked session and permission to post in the selected groups. Choose a sender
for each post; do not switch automatically to another phone when a send fails.

Current WAHA documentation says its former Plus features, including unlimited
sessions, became free in Core starting at 2026.6.1. A paid per-number WAHA licence
is therefore not in this model. Verify the exact pinned image in staging before
relying on it. [WAHA version/licence feature statement](https://waha.devlike.pro/docs/how-to/waha-plus/)

Another hosting provider is optional: Cloudflare Containers can run the bridge.
However, its lifecycle/persistence model requires more integration work than a
conventional persistent server. Ordinary Workers, Vercel Functions, and Supabase
Edge Functions do not directly replace this repository's continuous Docker stack.
[Cloudflare lifecycle](https://developers.cloudflare.com/containers/concepts/architecture/),
[Vercel runtime limits](https://vercel.com/docs/functions/limitations),
[Supabase Edge limits](https://supabase.com/docs/guides/functions/limits).

## Currency, assumptions, and exclusions

Comparison totals below are Canadian dollars, before taxes. USD conversions use
the Bank of Canada's November 23 indicative rate: US$1 = CA$1.4369. Card/bank
conversion charges may differ.
[Bank of Canada observation](https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2026-11-23&end_date=2026-11-23).

Except the free pilot, self-hosted database, and explicit exceptions, totals
include a standalone Popapost Supabase Pro organization with one Micro database
project at US$25/month. The existing domain is already owned. Cloudflare DNS is
retained. Do not add a new subscription per subdomain or per masjid by default.

Prices are starting bills or arithmetic examples, not guaranteed operating
quotes. Extra traffic, retained media, email delivery, monitoring, offsite media
backups, disaster recovery, staging, developer labour, support, phone/SIM costs,
taxes, and payment fees are excluded unless explicitly included. Sending to more
destinations multiplies work even when it is one post in the dashboard.

## Your existing providers

| Provider | Reusable role | Cost and qualification |
| --- | --- | --- |
| Cloudflare | DNS, HTTPS proxy; optional web/runtime hosting | Workers Paid starts at US$5/month; this is separate from a website's Cloudflare Pro plan. Containers, Durable Objects, and other usage can add charges. |
| Vercel | Existing Next.js dashboard | Pro starts at US$20/month. Reselling Popapost is commercial use, so Hobby is not the appropriate production plan. App administrators are not Vercel developer seats. |
| Supabase | Postgres, Auth, private images, tenancy | Pro starts at US$25/month with one Micro project's compute covered. Free permits two active projects and inactivity pausing. Many masjids can share one application database with tested tenant isolation. |

Sources: [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Vercel prices](https://vercel.com/pricing),
[Vercel Hobby scope](https://vercel.com/docs/plans/hobby),
[Supabase prices](https://supabase.com/pricing).

Supabase bills at organization level. Popapost and EasyCampus currently share an
organization. Two active Micro projects there would be roughly US$35/month in
total: $25 plan + $20 compute - $10 credit. One project in a separate Pro
organization is roughly US$25. This does not require a new Popapost database for
each masjid. Transferring an existing project would need its own review; none was
performed. Paused projects do not consume compute hours.
[Organization billing](https://supabase.com/docs/guides/platform/billing-on-supabase),
[compute accounting](https://supabase.com/docs/guides/platform/manage-your-usage/compute).

Supabase also advertises Compute for Docker/long-running services, but it is
Private Alpha with unpublished final rates and no mountable persistent disks.
It is a future option, not an available production pricing baseline.
[Supabase Compute](https://supabase.com/compute).

## Earlier commercial comparison: optional paid tiers

| Option | Base monthly CA$ | What the estimate buys | Main tradeoff |
| --- | ---: | --- | --- |
| OVH server + current Supabase Free | 7.30 | 2 vCore / 4 GB server for web, worker, WAHA; existing free database | Cheapest verified paid-server pilot; database can pause and has tighter limits. |
| OVH server + standalone Supabase Pro | 43.22 | Same server, managed paid database | Lowest verified paid-compute price in this comparison; server maintenance remains ours. |
| OVH server + upgrade current shared Supabase organization | 57.59 | Server plus approximately US$35 organization bill covering two Micro projects | Includes EasyCampus's paid compute too; not all of that database bill belongs economically to Popapost. |
| Self-host app, WAHA, and Supabase | 13.70-19.80 server only | OVH 8-12 GB server, no managed database subscription | Lowest potential paid full-stack cash cost; add backups and take responsibility for database, Auth, upgrades, monitoring, and recovery. |
| Cloudflare Workers + Containers + Supabase Pro | About 54-86+, modeled | US$5 Workers base, one continuously running 1-4 GiB container example, paid database | Existing vendors only; persistent session storage, lifecycle control, and web compatibility work required. The 1 GiB end is a lean prototype, not a validated production size. |
| Vercel Pro + OVH bridge/worker + Supabase Pro | 71.96+ | Vercel dashboard, server for WhatsApp and scheduling, database | Easy Next.js deployment; two hosting runtimes to operate. |
| Railway Pro + Supabase Pro | About 65-100+, modeled | US$20 platform minimum includes that amount of usage; higher consumption adds charges | Easier container operations, variable bill and volume constraints. Not a fixed US$20 unlimited service. |
| Render + Supabase Pro | About 68-94+ | Three separately billed services; illustrative 512 MB web/worker and 512 MB-2 GB WAHA, plus 5 GB disk | Predictable per-service costs; workspace/domain/traffic charges and memory sizing still matter. |
| DigitalOcean 4 GB VPS + Supabase Pro | 70.41; 80.75 with daily VM backup | US$24 server + US$25 database; backup adds US$7.20 | Straightforward persistent Docker, higher server price than OVH. |
| AWS Lightsail 4 GB + Supabase Pro | 70.41+ | US$24 IPv4 Linux bundle + US$25 database | Familiar AWS path; snapshots and other extras separate. |
| Oracle Always Free compute + Supabase Free/Pro | 0 / 35.92+ | Free-eligible compute if obtainable; chosen database tier | Availability, idle reclamation, and ARM image compatibility prevent treating it as dependable paid-customer capacity. |
| Managed Whapi.Cloud instead of self-hosted WAHA | About 126-158+ for two phones | Advertised US$29-40/phone + US$5 Cloudflare web allowance + US$25 database | Less WhatsApp server operation, but phone count drives subscription cost; would require a new adapter and compatibility validation. |

### Verified provider prices and terms

OVH's public Canadian catalog lists month-to-month prices of CA$7.30, $13.70,
$19.80, and $37.90 for its four standard models. VPS-1 is 2 vCore / 4 GB / 40 GB;
VPS-2 is 4 vCore / 8 GB; VPS-3 is 6 vCore / 12 GB. A last-24-hour daily server
backup is listed as included. The headline CA$6.20 is the VPS-1 12-month upfront
mode, not its month-to-month rate. Region, stock, selected extras, and checkout
must still be checked. [Catalog](https://ca.api.ovh.com/v1/order/catalog/public/vps?ovhSubsidiary=CA),
[specifications](https://www.ovhcloud.com/en-ca/vps/).

DigitalOcean Basic lists 2 GB / 1 vCPU at US$12, 4 GB / 2 vCPU at $24, and
8 GB / 4 vCPU at $48 monthly. Daily basic backups add 30%; weekly add 20%.
The cheapest $4/$6 machines are not this comparison's production sizing.
[Droplets](https://www.digitalocean.com/pricing/droplets),
[backups](https://docs.digitalocean.com/products/backups/details/pricing/).

AWS IPv4 Linux bundles list 2 GB at US$12, 4 GB at $24, and 8 GB at $44.
[Lightsail bundles](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html).

Railway's published service rates, at 730 hours, work out to approximately
US$10.14/GB-month of actual memory, $20.29/vCPU-month of actual CPU,
$0.158/GB-month of volume, plus $0.05/GB service egress. Total platform bill is
at least the selected plan minimum, not minimum plus included usage again.
[Railway pricing](https://railway.com/pricing).

Render documents US$7 for 512 MB / 0.5 CPU and $25 for 2 GB / 1 CPU services.
The examples use $21 or $39 service compute and a $1.25 allowance for 5 GB disk,
plus database; recheck storage/workspace pricing at checkout. The 2026 plan IDs
are `0.5c-512mb` and `1c-2g`, replacing legacy names.
[Compute prices](https://render.com/articles/set-up-self-hosted-github-actions-runners-on-render),
[disk pricing context](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses),
[workspace changes](https://render.com/docs/new-workspace-plans).

Oracle's current documentation gives 1,500 A1 OCPU-hours and 9,000 GB-hours
monthly, equivalent to 2 OCPU / 12 GB continuously for Always Free tenancies.
Do not use the older 4 OCPU / 24 GB headline as the current general entitlement.
Idle resources may be reclaimed. [Oracle limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

Whapi's page shows US$29/phone monthly alongside a crossed-out $40 price and
offers multi-number discounts. Treat $29 as advertised, not a guaranteed
permanent renewal quote; confirm term/discount. It is also a linked-device
service, not proof of official Meta authorization.
[Whapi pricing](https://whapi.cloud/price).

Hetzner was checked but its live cost-optimized page showed unavailable models
and did not expose a reliable current price in this research. An indexed price
adjustment page returned 404. Do not rank it using older EUR2.99/EUR3.49 quotes;
get a live stock/price quote if reconsidering it.
[Hetzner current listing](https://www.hetzner.com/cloud/cost-optimized/).

### Cloudflare cost calculation

For 730 running hours, one `basic` container (1 GiB RAM, 4 GB disk) at 0.02
average active vCPU produces about US$12.63, including the $5 Workers base and
the published included container allowances. A 4 GiB / 8 GB `standard-1` at
0.05 average active vCPU produces about US$34.65. Adding $25 database gives
CA$54.07 and CA$85.72. CPU is hypothetical, not a Popapost measurement. Additional
Workers/Durable Object/log/egress usage is extra. [Container rates](https://developers.cloudflare.com/containers/platform/pricing/).

All container disk is ephemeral by default. Snapshots are point-in-time, not
continuous durable volumes. WAHA GOWS can store session data in PostgreSQL, making
an external durable store plausible, but that needs restricted credentials and
restart/migration tests. A container must remain available for due scheduling
even when nobody visits the dashboard. No 24/7 reliability has been proven here.
[Container storage/lifecycle](https://developers.cloudflare.com/containers/concepts/architecture/),
[WAHA storage backends](https://waha.devlike.pro/docs/how-to/storages/).

## How the cost can scale

The following is arithmetic using selected OVH sizes, a shared US$25 database,
and free self-hosted WAHA. It is not tested customer capacity, a high-availability
quote, or a sales-margin forecast. Assume two numbers per masjid, three posts a
day, five destinations per post, and no incoming-message archive.

| Masjids | Connected phones | Example selected server pool | Raw monthly CA$ | Raw CA$/masjid |
| ---: | ---: | --- | ---: | ---: |
| 1 | 2 | One 4 GB model | 43.22 | 43.22 |
| 5 | 10 | One 4 GB model | 43.22 | 8.64 |
| 20 | 40 | One 8 GB model | 49.62 | 2.48 |
| 50 | 100 | Two 12 GB models, sharded | 75.52 | 1.51 |

WAHA recommends a 2 CPU / 4 GB host even for one session. Its illustrative GOWS
figures are 1 GB for 10 sessions, 3 GB for 50, and 5 GB with 3-5 CPU for 100.
These support exploring shared hosting but do not measure Popapost, message
history, spikes, reconnect storms, or noisy neighbours. Load-test before any
customer-count commitment. [WAHA resource guidance](https://waha.devlike.pro/docs/overview/faq/).

Example traffic is 450 destination submissions/masjid/month. A 1 MB image fetched
for each submission is roughly 450 MB outbound media per masjid before overhead;
50 masjids are about 22.5 GB/month. Three uploaded 1 MB images/day accumulate
about 90 MB/masjid/month before retention cleanup. Extra destinations, videos,
and retained incoming media change these costs substantially.

Charge for software value, setup, training, account recovery, and support as well
as infrastructure. A second phone in self-hosted WAHA mainly adds resource and
operational load; with a managed per-phone API it adds another subscription.
Monitoring, independent backups, support time, redundancy, and database upgrades
must be budgeted above the raw table.

## Design required before serving other masjids

1. One organization per masjid, with separate membership, content, sender
   connections, approved destinations, schedules, and audit history. A branded
   hostname routes to an organization but never authorizes access.
2. Each organization may own multiple connections. Owners label and approve
   them; authorized publishers choose one sender per post. Each phone needs group
   membership/posting permission. This is application approval, not an OBA badge.
3. Persist the chosen connection/generation with a scheduled post and immutable
   delivery payload. Changing a default or replacing a phone must not reroute
   old posts. Hold affected unsent work for review. No alternate-phone fallback.
4. Replace the global `WAHA_SESSION` routing. Resolve org + connection + worker
   instance for every discovery, readiness, send, disconnect, and recovery call.
   Session data/QRs/provider responses stay behind authorized server boundaries.
5. Fence work and rate-limit per actual sender. Assign each live session to one
   active WAHA owner, shard sessions across hosts when needed, and avoid a new
   polling loop per customer/phone. A second active copy is not safe failover.
6. Keep one app deployment/database initially. Use
   `masjidkhadijah.popapost.com` and a separate Rowdah hostname with the same code.
   Offer dedicated infrastructure later when isolation/service needs justify it.
7. Prove cross-org denial, admin removal, multi-sender routing, connection holds,
   dispatch fencing, backup restore, and re-pairing before selling the service.

Existing code's `org_id`/RLS and delivery fences are useful foundations, but its
global-session assumption, missing connection management, and missing Team UI
mean the multi-customer product is not implemented yet.

WAHA is an unofficial linked-device path with account/disconnection risk; paid
hosting does not remove that risk. Official Meta Groups currently requires OBA
and caps groups at eight participants, so it is not a direct replacement for
the masjids' existing large groups. [Existing repository connection plan](STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md),
[Meta Groups limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/).

## Earlier commercial launch recommendation

This section is superseded for the current pilot by the lean budget revision at
the start of this document. It remains an optional later paid-customer model.

For lowest initial spending, pilot the existing Docker app/worker/WAHA on one
month-to-month 4 GB VPS, using current Supabase Free while testing. OVH is the
cheapest verified quote in this shortlist; validate stock, selected region,
Ubuntu/Debian licensing, and final bill before purchasing. Avoid a yearly term
until restart, session persistence, and timed sends pass.

For paying customers, keep managed Supabase and use a paid database plan with
tested tenant isolation. This preserves the existing implementation and removes
inactivity pausing. Approximate baseline is CA$43 standalone, or CA$58 if upgrading
the current shared organization, before an operating reserve. Vercel is optional.

If keeping exactly the existing providers is more valuable than minimizing
engineering work, test Cloudflare Containers + Supabase. Prefer an explicit
persistence/restart proof over assuming the present Compose stack transfers
unchanged. Self-hosting Supabase is a separate cost-saving option with much
greater responsibility; it should not be the default first release.

Provider Directory was attempted first but search access was denied. All prices
and capabilities above came from primary provider documentation or public
catalogs; derived amounts are labelled. There is no committed hosting choice.
