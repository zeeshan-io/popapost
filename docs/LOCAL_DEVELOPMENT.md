# Local Popapost development

Use this repository's isolated `popapost-local` Supabase project. Its API is
55631, database 55632, and shadow database 55630. Do not reuse another project's
containers or hosted database for fixtures. Docker Desktop must be running.

```powershell
npx --yes supabase@2.122.1 start -x realtime,studio,postgres-meta,edge-runtime,logflare,vector,imgproxy,supavisor,mailpit
```

Only Database, Auth, REST, Storage and gateway run. Public signup is disabled
in the local config as well. Operator-created local fixtures can use test-only
auto-confirm; hosted accounts require real email confirmation.
Keep CLI status credentials in process memory; never paste keys into chat/logs.

For a clean **fixture-only** database, replay all 27 migrations:

```powershell
npx --yes supabase@2.122.1 db reset --local --no-seed --yes
Get-Content -Raw supabase/tests/team_access.sql | docker exec -i supabase_db_popapost-local psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q
Get-Content -Raw supabase/tests/whatsapp_senders.sql | docker exec -i supabase_db_popapost-local psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q
npx --yes supabase@2.122.1 db lint --local --schema public,private --level warning --fail-on error
```

The SQL scripts roll back synthetic fixtures. Run sequentially, not alongside
browser tests. Never reset a database containing pairing-preview data without
review. A reset does not delete provider credentials in a separate Docker volume.

Browser commands:

```powershell
pnpm --filter @popapost/web verify:team
pnpm --filter @popapost/web verify:connections
```

The harness checks loopback Supabase on 55631 and refuses non-fixture
organizations. It owns its Next.js server on 3040 and a loopback fake WhatsApp
service. Elevated database credentials and the fake control key stay outside
the web process. The connection proof invokes the worker only against that fake
service; it cannot send real WhatsApp messages. An occupied preview port fails
closed. Synthetic accounts, media, and organizations are removed after tests.
Screenshots omit invitation tokens/pairing secrets; traces/video are disabled.
Outputs are ignored under `apps/web/test-results/`.

## Real phone pairing preview

Start the local Supabase stack above, then:

```powershell
pnpm --filter @popapost/web dev:whatsapp-test
```

This starts only `popapost-whatsapp-test`, with the pinned GOWS-only 2026.10.1
image, a random API key held in memory, no provider logs/dashboard/Swagger, and
loopback port 55888. The first run downloads its image. Next.js uses only the
local public database credentials at `http://127.0.0.1:3040`. The launcher removes
elevated database keys from its web environment. **No delivery worker starts.**

1. Use the operator-created local test account and sign in. Public account
   creation is unavailable. Hosted accounts are separate; local fixture
   auto-confirm is test-only. Never reset existing paired preview data to
   create another test account.
2. Open **WhatsApp numbers**, add a label such as **Test announcements**, and
   accept the organization's connection policy.
3. Show the QR and use the dedicated test phone's WhatsApp Linked devices flow.
   Pairing data clears after 20 seconds. Do not include it in chat, screenshots,
   traces or logs. Refresh status after linking.
4. Fetch groups and approve only the dedicated test group. Discovery sends
   nothing. A second number needs its own connection and group approval.
5. Before a live test send, agree the exact image/caption, sender, test group and
   time. Scheduling here alone sends nothing while the worker is off. Never
   start a continuous worker as a shortcut.
6. Reconnect/replace creates a fresh sender. Pair it, approve its groups, and
   explicitly review unprocessed schedules. Old work never changes numbers or
   rematches groups by display name automatically.
7. Ctrl+C stops this preview and its own WhatsApp container, retaining its
   dedicated session volume. Stop only `popapost-local` afterwards to free RAM.

The provider guard requires GOWS >=2026.8.1, incoming conversation storage disabled,
no webhooks/debugging, and ignored incoming event classes. Earlier GOWS builds
could echo flags without honoring them: see [issue 2207](https://github.com/devlikeapro/waha/issues/2207)
and [release history](https://github.com/devlikeapro/waha/releases). The deployment
pin was upgraded from 2026.7.1 to 2026.10.1. Actual phone/runtime storage checks
remain distinct from configuration checks. Private provider credentials still
exist in the session volume; encryption, backups and HTTPS are release work.

Sender snapshots become immutable when delivery processing starts. Held,
unsubmitted work can resume only with its original enabled sender after review.
Retired senders cannot be rebound; review outcomes before making a replacement.
Cancellation after processing starts and owner outage notifications are not
implemented in this slice.

## Team and release status

Owners create/revoke verified-email-bound, seven-day administrator invitations
and copy links themselves; no email service sends them. Only token hashes are
stored. Acceptance retries preserve access; replay cannot restore removed access.
Admins publish to approved groups. Owners control connections, group approval
and team membership. Existing schedules survive access removal. One organization
per user remains the current account model.

The hosted pilot remains on its original 17 migrations; Team and senders are
local only. Complete hostname scoping, production Auth origins/email confirmation,
connection/queue review and cloud operation before release. OVH ordering is
deferred until launch preparation; no purchase is authorized now.

```powershell
npx --yes supabase@2.122.1 stop --project-id popapost-local
```

Never use all-project stop or Docker prune. Stopping retains local volumes and
cached images, frees runtime RAM rather than disk, and leaves EasyCampus alone.


Group discovery correction: GOWS returns no groups when its group storage is
false. Owners now separately approve private caching of group names and membership
metadata; a versioned policy, actor and timestamp are stored. The service keeps
that metadata until its session is deleted. Publishing tables still contain only
approved groups. Existing paired numbers use Enable group discovery; newly added
numbers disclose this in their connection policy. Conversation/message-secret,
contact, chat and label storage remain false. Do not disable the metadata cache
as a privacy shortcut: discovery and permission checks depend on it.

The real test phone is paired. After explicit owner approval, provider config was
updated without replacing its session. The adapter verified group discovery and
posting permission for the designated test group; no real message was sent.


First live test checkpoint: the owner explicitly authorized the saved Home Affairs
post. It was visually checked and submitted through one guarded invocation of the
production dispatch pipeline, with batch size one and exact content/routing guards.
One provider call was accepted, delivery is submitted, and the parent post is sent.
Recipient confirmation is pending; never repeat that submitted test automatically.
The normal continuous worker remains OFF. Earlier no-send notes describe prior
checkpoints, not this later specifically authorized test.

## Content and planner preview checks

The current paired preview has 27 migrations. Do not reset it or run the clean
fixture-only Team/Connections harness against it. Automatic sending stays off.
The focused transactional proof is safe to run when no other tests are mutating:

```powershell
Get-Content -Raw -Encoding UTF8 supabase/tests/content_planner.sql | docker exec -i supabase_db_popapost-local psql -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq
```

With the dedicated preview already running, these narrow checks use its local
owner session in memory. No password reset/email send and no provider requests:

```powershell
node apps/web/scripts/verify-content-preview.mjs --read-only
node apps/web/scripts/verify-png-preview.mjs
```

The first checks existing images and responsive views. The second creates and
removes one native PNG content fixture and its exact private object/draft.
The optional full content preview script creates two dates in 2099, reviews and
cancels them, then removes only its own fixture. Use it for relevant planner
changes, not as a routine test for unrelated tweaks. `--cancel-only` narrows it.
JPEG/PNG posters stay private; only optional organization logos are public.
Popapost is the product brand and the masjid name/logo is a workspace badge.

Content previews now stream through the web origin with membership authorization
and private/no-store headers. This fixes embedded-browser access to the separate
local Storage port and avoids expired preview links. The visible-image check
ignores hidden lazy-loaded sidebar images.

After a production web build, domain isolation can be checked without a worker:

```powershell
node apps/web/scripts/verify-tenant-preview.mjs
```

It owns a temporary production web server on loopback 3041, sets a two-host
registry for existing owner vs nonexistent org, checks routing/private images,
and stops its server. It makes no fixture writes or provider requests. Leave
`POPAPOST_TENANT_DOMAINS` unset in generic local development; configure explicit
hostname→hosted-org UUID mappings for the masjid installation. Do not copy local
organization IDs into hosted deployment configuration.

If only the web preview stopped while the dedicated provider and local Supabase
are still running, `node apps/web/scripts/resume-local-preview.mjs` resumes the
web without recreating the provider. It fails closed if port 3040 is occupied;
check the in-app browser before assuming a shell loopback probe proves failure.
It records its own process IDs under ignored `deploy/run` and starts no worker.
