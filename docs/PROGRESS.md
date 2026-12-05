# PopaPost Implementation Progress

> Single source of truth for implementation status. Update after each sub-step, review, migration, build, and runtime verification.

**Last updated:** December 5, 2026
**Current phase:** Cloud publishing enabled on Contabo after the confirmed single-send test and paired-session restart proof
**Current focus:** Content-first publishing with reusable messages, week/month/agenda planning, shared times and date overrides, native JPEG/PNG posters and text-only updates. The owner confirmed the first hosted test arrived once. The continuous worker is healthy and the pilot banner is disabled. Connection UI and invitation preview polish is being released. The [current release scope](MASJID_KHADIJAH_CLOUD_RELEASE.md) governs this work.

## December 5 - Cross-number schedule clash warnings

- Added a tenant-scoped, read-only check of selected group/time combinations
  against posts from every sender in the workspace. Matching uses the private
  WhatsApp group identity, not the sender-specific channel row or display name.
  The browser receives only post title/ID, group name, sender label and time.
- Bulk review displays an amber warning and requires acknowledgement to continue.
  Confirmation rechecks for newly introduced clashes. Individual creation/edit
  forms use the same warning and recheck on submission. Changing the reviewed
  schedule or conflict details clears acknowledgement. Canceled/draft posts,
  the edited post itself, and retries of the same bulk request are excluded.
- No schema, existing schedule or delivery-worker changes. This is an advisory
  check at review/submission time, not a database uniqueness rule or an atomic
  reservation across simultaneous administrators. Failed or truncated checks
  ask the operator to retry instead of claiming that no clash exists.
- Nine focused domain tests, web TypeScript and the VPS production build passed.
  Web release `666368cf14bb6249` is live. All 38 existing Server Actions remain
  compatible with the persistent key. Public health/sign-in protections passed;
  worker, WAHA, marketing and Covenant container identities/start times stayed
  unchanged during the web-only cutover.
- The owner explicitly approved the one-hour recorded Developer support session
  after automatic review required specific access authorization. Live draft-only
  verification showed the real December 11 clash across both sender labels and
  both Masjid groups. Confirmation was disabled until acknowledgement, a free
  time cleared the warning, and a new review reset acknowledgement. No schedule
  or message was saved/sent. The draft was closed and support access ended.

## December 3 - Public Popapost website and contact email

- Prepared the accumulated cloud application, branding, migrations and website
  source for the owner-requested GitHub push. Private runtime files remain
  ignored. Focused package checks passed (73 core, 16 adapter, 23 worker tests),
  and the web TypeScript check passed. Git publication does not redeploy services.
- Built and published https://popapost.com/ with the approved Spark branding,
  non-profit positioning, existing WhatsApp groups, pay-what-you-want/$0 pricing,
  and explicitly upcoming Instagram/Facebook integrations. Omitted the unsupported
  "only tool" claim after primary-source checks. All demo content is illustrative.
- Kept the public website static and independent under apps/marketing, with
  no framework bundle or database calls. Metadata, social image, sitemap,
  robots, compression, caching, HTTPS/www canonical redirects and scoped CSP
  are in place. The validated workspace chooser leads to existing sign-in.
- Separate read-only Nginx container on loopback3047 has 32 MB / 0.25 CPU limits.
  Current website release fa64ba9b0624cd38. Existing app/worker/WAHA/Covenant
  container identities remained unchanged; app health and continuous scheduling
  were verified after deployment. The existing Masjid tunnel route is preserved.
- Configured owner-authorized info@popapost.com inbound forwarding to the already
  verified Gmail destination. Exact rule Active; catch-all disabled; new public
  MX records resolve. Overall dashboard status still Syncing at last observation;
  end-to-end delivery was not tested. No outbound mail service was configured.
- Desktop and 390px layout, FAQ, workspace routing, all public assets, compression
  and redirects pass. No browser errors or broken loaded images. See
  [marketing deployment](../deploy/marketing/README.md) for release/rollback details.

## November 28 - Covenant shared-host coordination

- At the user's request, coordinated with the Covenant hosting chat. Read-only
  live checks found 6,822 MiB available RAM, 85G available disk and negligible CPU
  load; Popapost web/worker/WhatsApp remain running. No service or DNS changes.
- Agreed a separate Covenant runtime, database/keyring, loopback port 3046,
  connector, release/rollback and resource limits. The verified Covenant baseline
  is lightweight but local-only; wait for its tested invite-only hosted release.
- Recorded the runtime contract, security gates, responsibility split and the
  unconfirmed off-server backup destination in [Covenant co-hosting](COVENANT_CO_HOSTING.md).

## November 25 - Image size feedback and returning sessions

- User suspected their failed poster exceeded 6 MB. The live private bucket is
  limited to 6,291,456 bytes and JPEG/PNG. Scoped Storage logs showed successful
  signing/list/info calls, with no failed upload in that inspected window; the
  original rejection cause is not conclusively established from server logs.
- Added a safe error classifier and explicit selected-size/6 MB messages before
  upload and for Storage size rejections. Invalid image errors block submission;
  transient upload errors remain retryable. Provider error text/tokens/URLs are
  never reflected in the user message. Duplicate submit clicks share the existing
  in-flight guard/idempotent request flow.
- The optional poster picker is the first content section on desktop/mobile.
  Invalid replacements retain the prior image with a Keep current poster action;
  an invalid first selection can explicitly continue without an image. Caption
  text is preserved in both recovery flows.
- Returning authenticated visitors previously saw the static public homepage's
  Sign in link. Middleware now routes verified sessions from both / and /login
  directly to Content, or the Developer console for a live Developer grant.
  Existing getUser verification, tenant/role checks and refreshed-cookie copying
  remain intact. Password-manager autocomplete fields are explicit; saved
  passwords are not treated as authenticated sessions.
- Five focused UI checks passed with actions/storage disabled, including the
  image-first 320px layout, clear oversized rejection, no upload/save fallthrough,
  text-only recovery and preserving a valid prior image. Size/error classifier
  boundaries, safe redaction and retry behavior passed. No production fixture
  content or image was created for these checks.
- Web release `04d2f9cf915c3d56` is live, changing only four application files.
  Production build passed and all 38 existing action IDs remain compatible.
  Private/public health and anonymous protected-route redirects passed. The
  running worker and WhatsApp container identities were preserved; automatic
  scheduling remains enabled with successful empty polls and no test replay.
- A fresh browser visit to the public root with the existing Developer session
  went directly to the Developer console without a Sign in step. No credentials,
  support grants, invitations, content saves or messages were created for it.

## November 25 - Separate SMS research chat

- At the user's explicit request, created SMS tool — Popapost context and research
  (01a21571-7879-7713-96e3-6e7e5142c417), with architecture/deployment/roles,
  scheduling/idempotency, privacy, cost priorities and the likely separate-product
  direction. It has begun Canada-first SMS/MMS research and may read non-secret
  code/docs only. It must not change this app, read credentials or send messages.

## November 25 - Cloud delivery confirmed and scheduling enabled

- The user explicitly authorized one late cloud test of their scheduled Test
  post to the selected MK Donations group, then automatic scheduling only after
  receipt confirmation. A temporary guarded runner checked the exact post,
  sender, destination and payload before allowing a single claimed delivery.
- VPS result: claimed 1, submitted 1, failed/held/deferred 0. The user confirmed
  the image and Test Message arrived exactly once. Persisted evidence: one
  delivery row, post sent, delivery submitted. No manual delivered-status write
  or automatic replay was performed.
- Restarted the private WhatsApp service once while dispatch was stopped; its
  saved paired session returned to WORKING without re-pairing or a new message.
  Enabled the continuous worker only after the user's receipt confirmation.
- Worker polls complete successfully with no repeat test delivery. It uses the
  unless-stopped restart policy. Set the private web pause flag to 0 and recreated
  web so the pilot banner is removed. The laptop public app/tunnel remain off.
- Connection UI now distinguishes primary Fetch groups, neutral Refresh status,
  quiet Edit label, amber Reconnect and red outlined Disconnect, with icons and
  44px controls. Approved groups have a green checked section above discovery;
  unavailable groups use an explicit amber state. Confirmations/permissions are
  preserved. Six isolated UI/layout checks and TypeScript pass.
- Invitation pages already served the image to anonymous WhatsApp and Facebook
  crawlers; the reported raw-address preview appears to be a retained client
  preview. New invitations/replacements/bootstrap links use a public preview
  version query while keeping the credential solely in the fragment. Public
  page-specific Open Graph URLs preserve shared branding and avoid aliasing the
  activation page to the homepage. Existing credentials are not revoked or
  regenerated. No invitation is created or sent by this change.
- Final combined web candidate: `6e30d52d3c862835`. `68b1a222b6a6dc70` was built
  before the preview follow-up and was not activated. Compare the final action
  manifest before cutover; keep the running worker/provider unchanged.
- The final combined release is live. Production build/type/lint checks passed,
  all 38 existing form actions match, and health passed after web-only cutover.
  The running worker and provider identities were preserved. The scheduler is
  healthy, has no restarts, and reports no repeat submission of the test.
- Fresh activation/invitation URLs passed public HTML checks for both WhatsApp
  and Facebook crawler user agents: branded image/title in the head, correct
  versioned public route URL, no credentials/identities and noindex retained.
  Actual client previews in previously sent messages may remain cached.

## November 25 - Public sharing metadata and open-form deployment repair

- Added 1200×630 public share cards using the approved Spark lockup, with the
  actual Masjid logo/name on its known hostname and generic Popapost branding
  for other tenants. Added PNG browser/Apple icons, absolute Open Graph/Twitter
  metadata and a current product description. No authenticated data is queried
  for metadata and no invitation token, email or content appears in previews.
- Share release `7772b892d55bdee9` built and was published without restarting
  WhatsApp. A WhatsApp-style anonymous crawler followed a protected link to
  login and received the expected metadata in the HTML head. All image/icon
  URLs returned public PNGs with the intended dimensions. This is a crawler
  check; no WhatsApp message was sent to test an actual client preview.
- The user then reported the Content form's unconfirmed-save error. Sanitized
  server logs proved two rejected Server Action IDs, both from release
  `94dc7634a323adb5`. No origin-validation, fetch or storage error was found in
  those logs. The earlier share deployment had changed Next's action IDs while
  the owner's form was open. This is a deployment compatibility incident.
- Preserve the affected release's existing Next encryption key privately on the
  VPS and supply it as a BuildKit secret in tunnel builds. Never print it, use a
  public build variable or put it in an archive. The key is embedded only in the
  server build as Next expects. Existing tenant/auth/RLS checks are unchanged.
- Repair release `86fb18a49f7eca55` retains both previous features and changes
  only build/deployment configuration. Verify identical action IDs/key against
  the affected release before activation; retain the previous image for rollback.
  The actual user's content is not submitted by the diagnostic.
- Verification completed: all 38 action IDs and the private key match the
  affected release. Production build/type/lint checks passed; the repair is
  live and private health passes. WhatsApp's container identity/start time is
  unchanged, and the delivery worker remains stopped. User asked to retry the
  original form without refreshing; actual save receipt is pending that retry.
- Hosted readiness observed: one working number, zero approved active groups and
  zero scheduled posts. Dispatch remains stopped pending approved-group/test setup.

## November 25 - Connection progress and status latency

- Added immediate, accessible progress text and animated spinners for QR/code,
  status refresh, startup and group fetching, including reassurance after six
  seconds and recovery to enabled controls after failures. Reduced-motion users
  receive the same text without the animation.
- Status refresh returns a sanitized, authorization-checked observation and
  updates its card directly. It no longer revalidates four routes or requests a
  second full page refresh. Pairing polls wait for the preceding check; manual
  refresh shares an in-flight status request instead of adding another.
- QR/status authorization no longer fetches unused group-consent metadata.
  Operations that require that metadata load it alongside the sender runtime.
  Owner/tenant checks and the post-QR authorization check remain in place.
- Eight isolated UI checks pass against the actual component with delayed fake
  responses, including no overlapping polls, completion, retry and 320px layout.
  TypeScript passes. No real pairing credentials, provider sends or database
  fixture writes were used. Evidence: `tmp/connection-loading-proof` outside repo.
- Web-only release `94dc7634a323adb5` changes exactly three application files;
  production build/cutover verification is recorded in the VPS runbook below.
  Worker and WhatsApp images/configuration are unchanged.

## November 25 - Contabo web cutover verified

- Verified SSH access with the dedicated restricted deployment key and strict
  host checking. Installed signed official Docker/Compose/cloudflared packages.
- Packaged the current dirty source as release `0518f58c3eda9cfc` with a verified
  manifest/archive hash, excluding secrets/data/session files. Built web and
  worker sequentially on the VPS; production compile/type/lint checks passed.
- Web and private GOWS WAHA started with restart policies and persistent sessions.
  Both recovered after a real VPS reboot. Only SSH is a public TCP listener;
  web origin and tunnel metrics bind loopback, and WAHA publishes no host port.
- Reused hosted Supabase and the existing worker-only credential; no accounts
  recreated, schema/data exports, resets or migrations. Worker key validated
  with a read-only tenant count, never included in web config or build args.
- Stopped the laptop public connector, enabled the VPS tunnel service for the
  existing domain, then stopped the old public web process. Public health and
  login return 200; protected routes redirect unsigned requests. The existing
  Developer login loaded Content and Schedule via an audited support session.
- The hosted workspace has no paired phone. Worker remains stopped and the UI
  pause banner remains enabled. No WhatsApp send or delivery-claim RPC ran.
  Next: pair intended phone, approve a test group, authorize one scheduled test,
  prove reconnect/unattended sending, and arrange protected off-server backup.
- See [current VPS runbook](CONTABO_MIGRATION.md). Screenshot evidence is in
  ignored `deploy/run/contabo-schedule-live.png`.

## November 24 - Contabo purchased; migration prepared

- User-provided confirmation shows EUR 8.55 paid and provisioning in progress.
  The selected monthly US Central configuration excludes paid Auto Backup.
  No server access, installation or public cutover has been performed.
- Prepared a tunnel Compose override with loopback-only web, private GOWS WAHA,
  persistent sessions and restart behavior. Dispatch remains opt-in and stopped.
- Focused Compose rendering passed with placeholder-only env files: default
  services exclude worker/Caddy, web binds 127.0.0.1:3045, WAHA publishes no
  host port and retains sessions, and dispatch includes the restarting worker.
  No containers were started and no broad application tests were rerun.
- See [Contabo migration](CONTABO_MIGRATION.md) for release, access, cutover,
  rollback and backup work. Existing hosted accounts/data are retained.

## November 24 - Developer activated; Masjid Owner invitation ready

- User completed their own Developer password activation and signed into the
  public Developer console. The console visibly confirms the authorized account
  has the global Developer role. No password was entered or read by the agent.
- At the user's explicit request, selected Masjid Khadijah and Owner, entered the
  supplied operations mailbox and created its activation link through the actual
  Developer console. The UI confirmed readiness, then confirmed Copy link.
- Owner Auth identity/invitation are reserved; Owner access is pending that
  recipient choosing a password and activating. The link expires in seven days,
  works once and is on the clipboard for the user to share privately. No email
  or external message sent; no real Owner activation attempted by the agent.
- The masked link remains in the retained Developer tab. No bearer token is
  copied into this document, chat or screenshots. Screenshot evidence is in
  ignored deploy/run/owner-invitation-ready.png. Dispatch remains paused.

## November 24 - Manual activation and global Developer access

This supersedes the earlier SMTP blocker: the user explicitly chose manually
shared activation credentials, with the supplied personal email as Developer
and operations mailbox as the Masjid Owner. Email matching alone is not treated
as identity proof; the private single-use token is the activation credential.

- Added a separate private Developer grant, a Developer console, one-hour scoped
  support sessions with reasons, live RLS/write checks and actor-specific audit.
  Developer data access requires entering support; no client impersonation or
  password disclosure. New workspaces can be created with domain setup pending.
- Owners/admins may invite admins. Developer may invite the initial Owner or
  Admin. Ordinary admins cannot grant Owner/Developer, remove other admins or
  manage phone connections. Public signup remains disabled.
- Private activation links reserve a new Auth account, then let the recipient
  confirm the invited identifier and choose a password. Existing accounts must
  sign in with their current password; invitation links cannot reset it.
- Broker runs in the existing Supabase Edge runtime; no privileged key added to
  Next/browser. Link tokens are hashed, expire, single-use, revoked/replaced;
  invalid domains, removed inviters and revoked Developer grants fail closed.
  No mail service is involved. Password help now directs users to their owner
  for identity-checked recovery instead of offering an unconfigured email send.
- Four new hosted migrations bring the chain to 31. Seven delivery records and
  six stored objects remain; zero scheduled posts, no public/private table without
  RLS. The manage-access function is deployed and rejects anonymous create (401)
  and invalid activation (400). No reset or test fixtures used on hosted data.
- Focused real-local Auth/Postgres proof passed 33 boundaries, including first
  Developer activation and Developer-to-Owner onboarding. Fixture cleanup is
  complete. Two core authorization tests and TypeScript pass. Database lint has
  one non-blocking unread-variable warning, no errors. No WhatsApp or SMTP calls.
- Real Developer Auth account and invitation are now reserved using the operator
  bootstrap. No password assigned, no email sent, and no platform privilege
  granted before activation. Its secret link is held only in ignored
  deploy/env/developer-activation.json. Never paste that credential into logs.
- Production build passes. A browser check found same-tab hash navigation did
  not consume a replacement activation link; the client now handles hashchange
  and strips it before inspection, with stale-response protection. Final production
  build passed and public web is restored. Hosted broker inspection confirms
  the exact Developer invite is ready/new-account; the real browser displays
  Activate your account / Popapost Developer with the expected email. It is
  handed to the user for password entry; never enter a real password for them.
  No Developer grant is active until that submission succeeds. The Owner account
  still awaits an invitation from the signed-in Developer console. Screenshot
  deploy/run/developer-activation-ready.png contains no token or password.
  See [manual access details](MANUAL_ACCOUNT_ACCESS.md).
- Current public checks pass: login/activation 200, unsigned developer/dashboard
  navigation redirects to sign-in. Security-advisor notices for the new private
  tables are intentional deny-all RLS; existing legacy public-definer/password
  warnings are recorded in the manual-access document. No claimed clean global
  security audit or production unattended-send proof.


## November 24 - Sign-in-only access

- User explicitly requires authorized accounts only and no public Create account.
  Disabled hosted Supabase public signup. Read-only Auth settings verification
  returned `disable_signup=true` and email confirmation still required. Anonymous
  signup remains disabled. No existing users or memberships were changed.
- Removed the browser signUp path and Create account controls from the shared
  login/invitation form. Landing CTA is Sign in; password recovery stays available.
  Invitation and Team copy now distinguish a team access link from an activated
  login account. Both email addresses remain absent from hosted Auth as of the
  preceding scoped account check; no invitations/accounts were created here.
- Default local Supabase config also disables signup on its next Auth restart;
  existing local preview Auth is not restarted just to change a fixture setting.
  Create test users through the isolated operator/test helpers, not public signup.
- Resend is not selected or required as a specific vendor. Account activation,
  verified email ownership and password recovery still need an agreed delivery
  method. Do not bypass verification or claim shared team links create accounts.
- Final production build/type checking passed; public landing, login and health
  return 200. Browser review confirms Sign in, password recovery and invitation-only
  helper text with no Create account. Screenshot: ignored deploy/run/sign-in-only.png.
- New-account onboarding is not complete: the current Team link flow can join
  an existing verified account, while new accounts require controlled activation.
  Do not reopen public signup to make that incomplete flow appear operational.

## November 24 - Public laptop pilot, hosted schema and account email blocker

This checkpoint supersedes earlier local-only and pending-approval notes below.

- User explicitly approved the named Cloudflare tunnel and schema-only backup.
  Created `popapost-masjid-khadijah`, routed only
  `https://masjidkhadijah.popapost.com` to native Next on loopback 3045.
  Cloudflare confirmed the route and proxied DNS record; connector is healthy
  with four connections. Supabase and WAHA are not exposed by this route.
- Approved public schema backup saved privately at
  `deploy/backups/2026-11-24-public-schema.sql` (65,241 bytes). No table rows,
  Auth data, media or full application export. Backup, env, token, tool and log
  directories are excluded from Git/Docker builds.
- Hosted project `pojsyndmkinrsgtfvyks` now has all 27 migrations. Seven legacy
  delivery records and six storage objects preserved, zero queued posts, no
  disabled publisher guards and no public table missing RLS. Brandmydrip and
  EasyCampus projects were not changed.
- CLI migration22 originally failed closed during metadata backfill because its
  temporary deployment login differs from postgres. Corrected the unapplied
  migration to suspend only the two publisher row guards under DDL lock during
  backfill and re-enable them before commit. Local rollback proof
  `supabase/tests/migration_backfill_guards.sql` passed before the hosted retry.
  The complete retry succeeded; no runtime authorization guard was weakened.
- Created a separate empty Masjid Khadijah org, slug `masjid-khadijah`, Toronto
  timezone, approved Verdant branding and actual tenant logo. Its UUID is
  `4a0a82c1-33d0-4926-8548-64631d8c9146`. Bound the approved hostname to that
  organization; no legacy dev content, phone or group approvals were copied.
- Public web uses hosted publishable credentials only. Privileged initial-account
  setup credentials stay in a separate ignored operator-only env file. No
  Supabase secret/service key is in the web process or image build.
- Supabase Auth Site URL is the HTTPS masjid origin. Exact callback, reset and
  invite redirects are configured without wildcard origins. Email confirmation
  remains enabled. The signed-in dashboard confirms custom SMTP is OFF; the
  default mailer restricts recipients to infrastructure-team addresses. Initial
  owner/admin invitations and memberships are NOT complete. Asked which existing
  sender service is available or whether to assess a free one; never bypass
  verification or grant masjid admins infrastructure access to evade that limit.
- Added real invitation callback completion for browser token fragments, trusted
  public-origin redirects and approved next-route allowlisting. Found and fixed
  loopback redirects in session middleware during the public HTTPS check. Final
  production build passed and public web was restarted with dispatch paused.
  Five bounded read-only HTTPS checks passed: login, health, protected dashboard
  redirect, password invitation callback and rejection of an external next URL.
  A fresh in-app browser tab also opens the public login and redirects protected
  dashboard navigation correctly. The earlier failed tab retained its old
  loopback error state. No passwords or invitation/session tokens logged.
- Approved Spark mark/divider/tenant-badge header integrated, including the design
  chat's latest 56px mobile refinement. Internal name and Library category now
  live in a Team only panel; message and poster are separate. Save to library
  and Save changes distinguish create/edit. WhatsApp-style example preview uses
  official UI references, preserves image ratio and text line breaks, and never
  implies real delivery status. Existing saved images render in editor/preview.
- Mobile 390px visual/bounds check passes without horizontal overflow; no content
  was saved for UI checking. The design chat owns its narrow media-picker update.
  Its stable picker source is included in the successful final release build;
  the design chat also reported all 10 isolated picker interaction checks
  passed, including 320/390/1440px layouts, invalid images, replacement, removal,
  preview fallback and disabled controls. A final layout-only picker change
  limits long filenames to two lines and aligns the small-screen action row;
  the affected 320px bounds/touch-target check also passed. No real uploads
  or saves in those proofs.
- Native Next and cloudflared run hidden from ignored `deploy/run` launch files.
  No OS autostart service installed. The laptop must remain awake/online. A PID
  is diagnostic only: verify executable/arguments before stopping/restarting.
- Continuous dispatch remains OFF. No new WhatsApp messages, paid service
  purchases, Git push or full data backup occurred. The public pilot is not
  proof of unattended operation while the laptop is off.
- [Cloudflare Containers comparison](CLOUDFLARE_CONTAINERS_COMPARISON.md) now keeps
  Supabase Free in the total, confirms the new OVH VPS-1 2027 CA$7.30 monthly
  catalog price and models Cloudflare's US$5 base plus provisioned-resource cost.
  No paid plan enabled. OVH remains the simpler continuously connected pilot fit.

## November 23 - Initial hosted Masjid account inputs

- Owner supplied an operations mailbox and a personal administrator address.
  Saved the exact addresses only in ignored
  `deploy/env/masjid-khadijah-setup.env`; do not commit that file or copy the
  addresses into public repository documentation.
- Intended launch roles: operations mailbox as initial owner; supplied personal
  address as administrator. Neither address currently has an Auth account in
  hosted Popapost. Do not confuse local test sign-ins with hosted users or mark
  either email verified through SQL.
- Hosted project `pojsyndmkinrsgtfvyks` is active, still at the 17-migration
  baseline with one legacy development organization and no queued posts. Its
  seven existing delivery records and six storage objects must be preserved.
  No memberships, accounts or invitations were created by this checkpoint.
- Public domain setup is pending Cloudflare access. Prior Computer Use stopped
  because its browser-URL policy check could not identify the current URL;
  no tunnel or DNS record was created. User was asked to open the domain's
  dashboard. No credentials have been requested in chat.
- Continue the requested laptop-hosted pilot using managed Supabase for durable
  accounts/content/schedules, a production web process behind a named tunnel,
  and private WhatsApp/worker processes. Finish hosted migrations/backup and
  verified-email onboarding before granting either address a role. Monthly
  content/dates/times and destinations are still awaiting the owner's details.

## November 23 - Content library, monthly planner and product identity

- Content replaces the dashboard post list; Delivery history keeps existing posts.
  Add/edit/archive programs, events and announcements, with text-only messages
  or private JPEG/PNG posters up to 6 MB. Existing two posters are library items.
- Month, Week and Agenda views; one reviewed batch selects content, a number,
  its approved groups, multiple dates, up to three shared times per day, and
  individual date overrides (including different weekend times).
- Atomic batches snapshot content and sender, reject duplicate group/time slots,
  retain request IDs for retries, validate Toronto DST, and support cancellation
  of unprocessed occurrences without changing submitted history.
- Popapost is the primary product identity; Masjid Khadijah is the secondary
  workspace name/badge. Reusable organization appearance settings retain that
  hierarchy. Default product green is used locally; no masjid-specific rebrand.
- User explicitly requested a separate Figma logo-design chat, created as
  `01a20bc7-e306-7bc1-b6b8-e7b477b825a9` in this project. Brief: one large square
  and one small square conveying a sending message. Logo review remains there;
  do not assume a candidate is approved or overwrite its assets.
- Migrations 22–27 applied locally, without a database reset. Hosted pilot still
  has the original 17 migrations. Native PNG asset preparation preserves format,
  private storage, immutable paths, authorization and same-format retry identity.
  Worker detects bytes and sends matching MIME/filename; text skips image reads.
- Focused core checks: 16 passed; worker checks: 23 passed, using fake senders.
  Rolled-back SQL proves library access, asset format retries, PNG snapshots,
  batch idempotence, duplicate slots, cancellation and text dispatch fences.
  The new PNG fixture initially changed an old aggregate assertion; narrowed
  that assertion to its intended IDs and the full focused proof passed.
- Browser proof: content creation, reviewed two-date batch in 2099, Toronto UTC
  conversion, date-specific override, Month/Week, and mobile overflow passed.
  Cancellation was checked separately after a test navigation race; passed.
  Read-only images/branding/mobile checks passed. All future fixtures removed;
  the two existing sent posts and two active senders were preserved.
- Final production web and worker builds pass, including PNG, private previews
  and hostname binding. No hosted changes,
  purchases, new real sends or continuously running worker from this milestone.
- User confirmed both prior real test posts worked. Provider acceptance remains
  distinct from recipient receipt in application statuses. Local preview still
  says automatic sending is paused. Target launch: November 24, subject to
  [the concrete launch checklist](LAUNCH_NOVEMBER_24.md).


## November 23 - Preview correction and domain release preparation

- Owner reported broken Content images in the in-app browser. Replaced external
  storage links with `/api/content/[contentId]/image`, which authorizes the
  current publisher/org and streams validated JPEG/PNG bytes with private,
  no-store caching. Library, editor and planner use the same-origin route.
  Both original images now render in desktop/mobile screenshots. Posters stay
  private. No signed media URL is exposed by Content DTOs.
- PNG browser proof passes: actual form upload, immutable `.png` path, correct
  private Storage MIME and exact original bytes. Its content/object/draft are
  removed afterwards; no message or queue entry was created. A save-handler
  reference error was corrected during the proof. Hidden lazy-loaded sidebar
  images are excluded from visible-image checks.
- Added explicit server-only `POPAPOST_TENANT_DOMAINS` hostname→org UUID registry.
  Once configured, malformed/unknown hosts fail closed; current membership must
  match the bound org in shared server context, middleware, layout and groups.
  Tenant-host onboarding is invitation-only. Generic local development remains
  available with the registry unset; hosted example config requires a real UUID.
- Migration 27 adds domain-scoped invitation review/accept RPCs, preserving the
  original email verification, expiry, idempotency and owner-removal boundaries.
  Wrong-host invitations cannot grant membership through the tenant UI.
- Focused hostname checks: 4 passed. Transactional scoped-invitation proof and
  public/private schema lint pass. Production-mode temporary web server proved
  member access, wrong-org denial (including forwarded-host spoof), unknown-host
  denial, closed onboarding, authenticated image MIME/no-store, anonymous and
  cross-org image denial. Temporary server stopped; no fixture data/provider
  calls in that check. Web and PNG-capable worker production builds both pass.
- Local 27 migrations only. Hosted project remains at 17; automatic sending OFF.
  Hostname code is ready but must be configured/verified against the actual HTTPS
  origin tomorrow. Real text/PNG round-trip, cloud/reboot/persistence, backups and
  notification delivery remain launch checks; no OVH purchase or deployment yet.

## November 23 - Second sender live submission verified

- Owner scheduled a second Home Affairs test using sender label FFT as the next
  step of the same test workflow. Checked that it was the only queued post,
  bound to the second active/consented sender and its separately approved group,
  already due, with no hold or prior attempts. Reviewed its JPEG and caption.
- Ran one guarded invocation: exactly one provider send call, one submitted,
  zero held/deferred/failed. Provider acceptance ID stored privately; second post
  is sent. The original submitted post remains sent and was never replayed.
- Transient provider identity comparison confirms two distinct WhatsApp accounts;
  phone numbers/account IDs were not printed or persisted in app fields.
- Both numbers now have live pairing/discovery/submission proof. Recipient
  confirmation still belongs to the owner. Continuous sending remains OFF;
  this does not yet prove unattended scheduling or cloud operation.

## November 23 - First authorized live test submitted

- The owner scheduled one JPEG/caption post to the approved Home Affairs test
  group, then explicitly asked to check it and run the test. Authorization covers
  that one saved post, not ongoing dispatch or other groups.
- Reviewed the private JPEG visually (Ontario logo), caption, one sender and one
  approved group, matching tenant/sender binding, due Toronto schedule, no hold,
  and zero prior delivery attempts. Did not alter the saved content or time.
- The first bounded local launcher stopped before claiming anything because of
  its working-directory/path setup. Verified zero delivery attempts/dispatch
  markers before correcting it. This was not a provider retry.
- Ran the existing production dispatch pipeline once with batch size one and
  additional guards for the reviewed sender, destination, caption and JPEG hash.
  Readiness/group permission, claim fencing, send slot and final dispatch gate
  passed. Exactly one provider send call; one submitted; zero held/deferred/failed
  or reconciled-ambiguous. Provider message ID recorded privately. Parent post
  status is sent. This proves provider acceptance, not recipient delivery.
- Asked owner to check the test group for receipt. Continuous worker was never
  started; no other sends, hosted changes, deployment or purchases occurred.
  Keep the paired local preview for the owner's receipt confirmation.
- One organization-scoped number has live pairing/discovery/submission proof.
  A second real number, recipient receipt, unattended scheduling/cloud deployment
  and owner notifications remain separate checks. Do not automatically repeat
  the submitted test or reset its history.

## November 23 - Test phone paired; label editing and discovery correction

- Owner paired the dedicated test number; local DB observation and direct
  provider status both confirm WORKING. No message sends are authorized.
- Added **Label this number**, helper text, and owner-only **Edit label**.
  Migration `20261124024416_rename_whatsapp_sender.sql` is applied locally
  without resetting paired data (migration 20). Rename preserves every sender
  field except its display label, rejects duplicate/stale labels, and leaves
  pairing/groups/schedules intact. Focused rollback SQL and web type check pass.
- The owner sees no groups despite confirmed group membership (test group name
  supplied privately). Direct provider requests return HTTP 200 and empty lists,
  including after one metadata refresh. This is not a disconnected phone.
- Upstream `GroupEphemeralOnlyStorage.GetAllGroups` returns an empty array when
  `storage.groups=false`; the previous privacy configuration blocks discovery.
  Message history can remain disabled, but this engine needs private group
  metadata storage for listing/permission checks. The owner explicitly approved private
  group metadata caching. Added migration 21
  `20261124025404_whatsapp_group_metadata_consent.sql`, recording owner, policy
  version and acceptance time. Existing numbers have an explicit Enable group
  discovery action; new pairings disclose and record the separate metadata policy.
  Source: https://github.com/devlikeapro/gows-plus/blob/master/src/gows/storage_groups_ephemeral_only.go
- Enabled group metadata for the consented local test session using PUT config,
  retaining paired credentials. Provider returned WORKING; all conversation,
  contact, chat, label and message-secret storage flags remain false. The actual
  Popapost adapter discovered 119 groups, found the owner's specified test group,
  and verified posting permission as allowed. No group names, JIDs, participant
  IDs, QR values or secrets were printed in diagnostics.
- Narrow verification: adapter suite 16 passed, web type check passed; the focused
  label/consent SQL proof checks owner-only consent, policy version and retained
  routing identity. No full browser suite or reset was run over paired data.
- Do not run fixture browser tests or db reset over the paired preview. Keep
  the delivery worker off. Existing hosted data and EasyCampus remain untouched.
- Also requested for later UI work: shared tenant template with masjid name,
  logo and colors loaded by subdomain; start with Masjid Khadijah.

## November 23 - Multiple WhatsApp senders (local implementation)

- Added migration `20261124010238_multiple_whatsapp_senders.sql` (migration 19).
  Owner-created immutable sender generations, policy consent, CAS status updates,
  per-number group approval, explicit sender routing and cleanup retries replace
  the global/default session assumption. At most ten active numbers per org.
- Added **WhatsApp numbers** owner controls and read-only admin status. Pairing
  data is transient; discovery uses bounded actor/org/sender-scoped memory tokens
  expiring after five minutes. No phone/account IDs are persisted by the app.
- Create/Edit Post require a sender and filter groups to that number. Changing
  sender clears selected groups. Database triggers reject mixed senders and
  freeze the routing snapshot after materialization. Existing legacy schedules
  are unbound and held for explicit review; no automatic backfill.
- Worker probes due senders, verifies group membership/posting permissions before
  dispatch, and uses the post's stored sender. Offline due work holds for review;
  reconnect does not release it. Manual recovery retains the original sender;
  replacement never reroutes old work. Submitted/ambiguous outcomes never retry.
- Updated deployment pin to WAHA 2026.10.1. GOWS >=2026.8.1 is required because
  upstream issue 2207 documented ineffective storage flags in earlier releases.
  Runtime checks require all incoming storage disabled, no debug/webhooks and
  ignored incoming event classes. Credentials remain in the private volume.
- Focused core/adapter/worker checks passed (95 before the additional provider
  version guard; adapter suite now 15). All 19 migrations reset; sender isolation,
  reconnect races, no-fallback dispatch fencing, and Team SQL proofs passed.
  Public/private schema lint is clean. Desktop connection browser proof passed.
  Mobile connection browser proof and the web production build also passed.
  Visually reviewed desktop/mobile screens; no overflow or browser exceptions.
  Removed synthetic worker records in dependency order (history FKs are RESTRICT);
  verified zero local organizations, Auth users and storage objects afterwards.
- A mobile run encountered a temporary source encoding error during editing;
  repaired UTF-8 and reran only that failed target. The first desktop run also
  caught a test helper's label-based alternate-sender selection; fixed it to use
  IDs. These are local proof issues, not claims of live WhatsApp verification.
- Added an opt-in `dev:whatsapp-test` launcher and separate loopback-only
  `popapost-whatsapp-test` Docker project. No worker starts. The owner has their
  dedicated phone ready for manual pairing; no real send has been approved.
- Real pairing preview now running at `http://127.0.0.1:3040/login` after the
  owner confirmed their phone is ready. Its separate GOWS 2026.10.1 provider is
  loopback-only on 55888; login returned HTTP 200. The delivery worker is OFF.
  No accounts/numbers/groups have yet been paired or approved in this preview.
  Do not run synthetic worker tests/reset its database after manual pairing.
  The foreground launcher owns Next.js and the test WhatsApp container; stop
  that launcher when the owner finishes, then stop only `popapost-local` for RAM.
- Pending: real phone pairing/permission and storage behavior verification,
  second real test number if available, owner notifications, final hostname/Auth
  scoping, backup controls, and cloud deployment. A post with delivery snapshots
  cannot move to a retired sender's replacement; review before creating new work.
  Cancellation after materialization is not added here.
- Hosted pilot remains unchanged on 17 migrations. No commit/push/deploy,
  purchases, real WhatsApp sends, or EasyCampus changes occurred.

## November 23 - Team access implemented and verified locally

- Installed the frozen dependency baseline: all 80 existing tests and all five
  package type checks passed before implementation.
- Initialized `supabase/config.toml` for the isolated `popapost-local` stack on
  ports 55630-55634. Replayed all 17 baseline migrations twice before adding
  authorization changes. The minimal stack uses Database, Auth, REST, Storage,
  and gateway only; no worker or real WAHA session is started by tests.
- Added `20261124001431_owner_managed_team.sql` (UTC-generated filename).
  Owners create/revoke seven-day, verified-email-bound administrator invitations
  and remove administrators. Membership writes are RPC-only; owner access is
  protected. Token hashes, explicit grants/RLS, audit records, retry handling,
  and shared organization/user locks protect acceptance and revocation races.
- Added `/dashboard/team` and `/invite`. Invitation secrets use URL fragments,
  are removed from the address bar, and remain in browser memory. Owners copy
  links themselves; no email provider or automated invitation sending is used.
  Existing accounts can sign in; new accounts can sign up and confirm email.
- Centralized owner/admin publishing privileges in core and database helpers.
  Owners control team membership, organization settings, group discovery and
  approval. Administrators can prepare/schedule/edit posts using approved groups.
  Legacy member-authored posts do not grant publishing or media write authority.
- Removed administrators lose database/server access with their existing JWT;
  accepted invitation replay cannot restore access. Existing organizational
  schedules and audit evidence are retained. In-flight authorized post writes
  hold membership locks until completion, serializing them with removal.
- Browser testing found and fixed two issues: random server-generated React keys
  remounted Create Post after action revalidation, and same-page invitation
  fragments did not rerun the initial effect. Draft identity now stays stable
  until Create another; invitation navigation handles hash changes and stale
  responses. Login and new Team controls meet 44px mobile touch targets.
- Validation: 82 unit tests; all package type checks; full 18-migration local
  reset; rollback-only SQL authorization/media/isolation/expiry/replay tests;
  local public/private schema lint and security advisors with zero issues; successful web
  production build. Desktop 1440px and mobile 390px browser tests pass, including
  existing-account sign-in, new-account signup, scheduling a synthetic JPEG,
  keyboard dialog behavior, existing-session removal, revoked-link handling,
  and concurrent HTTP accept/revoke requests. No hydration/runtime errors.
- Visually reviewed Team and invitation screens. Verified cleanup: zero local
  organizations, memberships, posts, Auth users, invitations, or stored objects.
  The temporary web process is stopped by the harness. Local test-stack memory
  measured approximately 439 MiB, separate from other projects' containers.
- Stopped only `popapost-local` with backups retained after verification, releasing
  its runtime memory. Other projects' containers remain running. Use the local
  runbook to resume; no development server is left on port 3040.
- Hosted pilot remains on its original 17 migrations. No hosted data, DNS,
  hosting subscription, real team account, or WhatsApp session was changed;
  no external messages were sent. Code is uncommitted on
  `codex/masjid-cloud-release`; existing preparation changes are preserved.
- The owner confirmed a dedicated test number and small test group will be
  available for later connection verification. This is availability, not an
  approval of any particular message/send. Multiple-number routing, connection
  replacement, privacy-minimizing discovery and holds/recovery now have a local
  implementation above. Real pairing, hostname scoping and cloud deployment
  remain next. See [local testing](LOCAL_DEVELOPMENT.md).

### Durable development lessons

Repository memory is not mounted in this environment; keep these lessons here.

- The Windows sandbox blocked pnpm's self-managed-version symlink. Reviewed
  dependency installation outside the sandbox succeeded with the lockfile intact.
- Server-action revalidation can refresh the current RSC page even when another
  path is invalidated. A new random React key resets a mounted form. Preserve the
  submission identity in client state and reset only by explicit operator action.
- Hash-only navigation does not remount a page. Consume `hashchange`, retain the
  current router history state, and ignore stale invitation responses.
- An RLS-denied update can affect zero rows rather than raise. Check persisted
  state; use an owned legacy fixture when testing a write guard itself.
- Popapost's shared Alert uses `tone`, not `variant`. Read the local primitive.
- Next's route announcer also has `role=alert`. Scope browser assertions to the
  feature's main region instead of assuming a globally unique alert.

## November 23 - Free development before OVH launch

- Owner prefers OVH and asked to defer paid hosting until changes are ready.
  Recorded local development/testing first, retaining Supabase Free; order OVH
  only for final cloud verification and launch deployment. No purchase is
  authorized by this planning discussion.
- Checked OVH ordering/billing documentation. A VPS subscription is paid when
  ordered; an unpublished app does not postpone server billing until launch.
- No services were ordered, started, or deployed and no messages were sent.

## November 23 - Google VM versus OVH assessment

- Owner confirmed Supabase Free remains in use and requested a direct VM
  comparison. Clarified that both VMs keep WAHA running; start/reconnect/stop
  concerned Cloud Run, not Compute Engine's free VM.
- Rechecked OVH's public catalog: standard 4 GB model CA$7.30 monthly and 8 GB
  model CA$13.70 monthly without commitment. Compared against Google's eligible
  1 GB e2-micro VM plus approximately CA$5.24 monthly IPv4.
- Recommended OVH's extra memory/CPU for the existing multi-container app and
  future numbers/tenants, at about CA$2.06 additional base monthly cost. This is
  a recommendation, not a purchased/benchmarked deployment or capacity promise.
- Read-only extension inspection found neither `pg_cron` nor `pg_net` installed
  on Popapost. Local VM scheduling or the existing worker requires no separate
  Google scheduler. No extensions/jobs were created or modified.
- Updated research and release scope. No application/runtime change or test was
  needed for this documentation-only assessment; `git diff --check` passed.

## November 23 - Lean budget correction and Google research

- Owner rejected CA$60-90/month and asked for cheaper cron-oriented hosting,
  including Google Cloud. Paid Supabase and operating add-ons are no longer
  assumed for the pilot. Updated release scope and hosting research accordingly.
- Verified eligible Google e2-micro compute/disk allowances and separately priced
  IPv4: approximately CA$5.24 for 730 hours before other usage. Verified free
  Cloud Scheduler allowance and modeled low-volume Cloud Run compute.
- Found advertised RackNerd annual VPS prices equivalent to CA$3.35/month for
  2.5 GB and CA$5.75/month for 4 GB; recorded annual upfront totals and the order
  link's generic-page redirect. Availability is not confirmed.
- Reconfirmed that the existing delivery worker has a bounded run-once entry;
  persistent VPS cron is feasible without replacing the delivery state machine.
  Scale-to-zero WAHA reconnect/persistence remains an unproven experiment.
- No purchases, provisioning, deployments, database mutations, or sends occurred.

## November 23 - Multiple numbers and commercial hosting research

- Owner requested multiple connected numbers with sender selection per post and
  future service for Rowdah Centre/other masjids. The release scope now supersedes
  both the prior owner-only launch and single-sender restrictions.
- Owner confirmed Vercel and Supabase are currently Free; Cloudflare is also
  already used. Research compares reuse of these vendors with VPS, managed
  containers, self-hosted database, and managed per-number WhatsApp providers.
- Added `docs/WHATSAPP_HOSTING_COST_RESEARCH.md` with primary sources, public OVH
  catalog term/currency verification, indicative CAD conversion, explicit
  assumptions, resource guidance, and untested scaling arithmetic.
- Verified current WAHA docs: former Plus features, including unlimited sessions,
  are included free from 2026.6.1. This is documentation evidence; the pinned
  image's multi-session behavior still needs staging proof.
- Identified Supabase organization billing: a separate one-project Pro
  organization starts around US$25; the existing organization with EasyCampus
  and Popapost active on Micro would be roughly US$35 total. No transfer or
  upgrade was performed.
- The Stripe Directory lookup and required feedback attempt both returned
  permission denied. Research used provider documentation/public price catalogs.
- No runtime code, database rows, hosting plans, DNS, or WhatsApp sessions were
  changed by this research. Hosting, multi-number routing, and commercial tenancy
  remain unimplemented/unverified. No capacity is promised by the cost model.
- Added executable research arithmetic at `docs/research/hosting-cost-model.mjs`.
  Its one/two-project billing and included-credit checks pass; reproduced all
  comparison/scaling totals. Node syntax, Markdown local-link checks, and
  `git diff --check` passed. Application tests/build were not rerun because this
  research changed requirements/documents and a standalone calculator only.

## November 23 - Release scope and deployment preparation

- Owner prioritized daily WhatsApp publishing, weekly/monthly planning, unattended
  cloud operation, sender replacement, and adding/removing administrators before
  fundraising integrations. Recorded scope and acceptance in
  `docs/MASJID_KHADIJAH_CLOUD_RELEASE.md`.
- Downloaded the existing GitHub `main` baseline `5ef3ca2` into a new checkout and
  created local branch `codex/masjid-cloud-release`. No commit or push performed.
- Completed the owner-authorized restoration of Popapost's existing Supabase
  project and pause of Brandmydrip's project. Verified Popapost `ACTIVE_HEALTHY`
  and Brandmydrip `INACTIVE`.
- Hosted migration inventory matches all 17 tracked migrations. Exact read-only
  counts found 1 organization, 1 membership, 115 channels, 6 posts, 7 destinations,
  and 7 deliveries. All posts are `sent`, all deliveries `submitted`, and there
  are zero overdue scheduled destinations. No persisted rows were changed.
- Read-only Docker inventory found other project containers but no Popapost/WAHA
  containers. No sender was started and no queued posts were changed.
- Fixed Compose's WAHA topology to include outbound egress while keeping its API
  unexposed. Added an explicit `dispatch` profile so initial infrastructure startup
  does not create a sending worker. Updated deployment and recovery commands.
- Connection/admin schema and UI, local migration reset proof, hosting selection,
  DNS/TLS/Auth cutover, and end-to-end cloud sending remain outstanding.
- Validation passed: default Compose normalizes to Caddy/WAHA/web without worker;
  the explicit dispatch profile includes worker with `unless-stopped`; WAHA has
  private plus non-internal egress networks and zero host-published ports.
  Markdown link checks and `git diff --check` passed. No runtime services were
  started; app tests/build were not rerun for this topology/documentation change.
- Diagnostic lessons: restored-table row estimates returned zero even though
  exact SQL counts found the pilot data; use exact aggregate queries for queue
  decisions. Compose JSON represents bare network memberships as null values;
  validate property presence rather than testing their values for null.

The August implementation history below remains useful evidence of the existing
code. Its owner-only product scope is superseded by the November release scope.

## Phase 1 Plan

| Step | Scope | Implementation | Build/type-check | Runtime verification |
|---|---|---|---|---|
| 1 | Organization onboarding | Complete | Passed | Passed |
| 2 | WhatsApp Channels discovery and sync | Complete | Passed | Passed |
| 3 | Create Post flow | Complete | Passed | Passed |
| 4 | Posts list and post states | Complete | Passed | Passed |
| 4E | Edit scheduled posts before delivery starts | Complete | Passed | Passed |
| 5 | WhatsApp delivery orchestration and scheduling worker | Complete locally | Core/adapter/worker/web checks passed | Fake end-to-end and controlled real timing proof passed |
| 6 | Schedule view and MVP launch | In progress | Schedule and production images pass | Local runtime passed; domain/VPS production proof blocked externally |
| 7 | Team foundation, self-service WhatsApp, and outage safety | Team verified locally; connection/safety work next | Team checks/build passed | Real connection/cloud proof remains required |

## Completed

### Foundation

- Next.js App Router application in a pnpm/Turborepo monorepo.
- Supabase browser, server, and middleware clients.
- Email/password authentication, password reset, protected dashboard routes.
- Organization-scoped schema with RLS and `org_id` tenancy.
- Verdant design tokens and UI rules documented in `DESIGN.md`.
- WAHA GOWS delivery and local scheduling proofs completed.

### Step 1 — Organization onboarding

- Atomic `create_organization` RPC creates an organization and owner membership.
- Onboarding form, authentication guard, membership guard, and dashboard redirect.
- Fixed recursive membership RLS policies using security-definer helper functions.
- Browser-tested organization creation and dashboard access.

### Step 2 — Channels

#### A. Database reconciliation

- Added unique channel identity on `(org_id, platform, external_id)`.
- Added authorized, security-invoker `sync_whatsapp_channels` RPC.
- Sync atomically marks stale WhatsApp groups inactive and upserts discovered groups.
- Review: organization authorization is explicit; RLS remains active; repeated syncs cannot create duplicate identities.

#### B. Server orchestration

- Authenticates the current user and requires an owner/admin membership.
- Reads WAHA configuration only on the server.
- Delegates group discovery and normalization to `@popapost/adapter-whatsapp`.
- Delegates atomic persistence to the Supabase RPC.
- Review: WAHA calls remain outside browser code; errors are mapped to safe operator messages.

#### C. Thin server action

- Server action delegates to orchestration and revalidates the Channels route after success.
- Review: Next.js transport logic remains thin and contains no WAHA/domain implementation.

#### D. Channels UI

- Added loading, error, empty, pending, success, active, and unavailable states.
- Added responsive channel list and disabled pending button state using semantic design tokens.
- Review: no hardcoded JSX colors, card shadows, or browser-side secrets.

#### E. Validation evidence

- Adapter type-check passed after adding DOM libraries required by native `fetch`.
- Production web build passed.
- Empty state rendered correctly in the browser.
- First live WAHA sync completed and saved 114 groups.
- A second sync returned HTTP 200 and retained 114 unique groups with no duplicates.
- After laptop recovery, Docker and the persisted WAHA `default` session returned to `WORKING`.
- Hardened the adapter to validate/deduplicate group identities, derive participant counts from GOWS `Participants` when `ParticipantCount` is zero, and retain valid groups with blank names using a stable fallback.
- Hardened the RPC with boundary validation and duplicate input reconciliation in migration `20260727144322_harden_whatsapp_channel_sync.sql`.
- Removed raw WhatsApp destination identifiers from the normal Channels UI.
- Direct adapter runtime check: 115 groups, 115 unique identities, 115 groups with non-zero participant counts, one fallback name.
- Authorized owner RPC check: 115 inputs reconciled successfully.
- Persisted final state: 115 saved, 115 active, 115 unique, zero duplicate identities, and 115 non-zero participant counts.
- Final adapter type-check and production web build passed.
- Fixed deterministic freshness after sync: the Channels route is force-dynamic with no revalidation cache, the server action invalidates the route, and the client refreshes after every successful action.
- Fixed development asset corruption by separating `next dev` output (`.next-dev`) from production build output (`.next`). This prevents validation builds from replacing a running dev server's chunks and CSS.
- Browser regression passed: an in-app sync returned HTTP 200, refreshed the mounted page to current counts, and restored Unicode group names through the real adapter.
- Concurrency regression passed: a production build completed while development remained active; the next reload retained all CSS/chunks and returned HTTP 200. Both `.next-dev` and `.next` remained present independently.
- Participant labels now distinguish unavailable metadata and use correct singular/plural grammar.

#### F. Business-selected publishing channels

- Added `channels.is_selected` in migration `20260727153555_select_business_channels.sql`, separating private WAHA discovery inventory from organization-approved publishing destinations.
- Added the owner/admin-authorized `set_whatsapp_channel_selected` RPC; sync preserves existing selection state and removal does not delete provider discovery history.
- Added privacy migration `20260727155501_protect_discovered_channels.sql`: owners/admins may browse discovery inventory while members can read only selected channels.
- Verified all seven migrations are synchronized between local and remote Supabase migration history.
- Added shared shadcn-style Button, Input, Label, Textarea, Checkbox, Dialog, and Alert primitives in `@popapost/ui` with semantic design tokens.
- Added searchable Add Group dialog, selected-only main list, and reversible Remove flow. The Create Post plan now permits only active, selected WhatsApp channels.
- Moved WhatsApp-specific controls out of the platform-neutral page header. Add group is the single persistent WhatsApp card action; provider discovery refresh is a contextual maintenance action inside the Add Group dialog.
- Management controls are role-aware in the UI and remain protected by authorized RPCs. Channel reads are explicitly scoped to the resolved current organization.
- Fixed the dashboard mobile shell: desktop sidebar is hidden below 768 px and replaced with an accessible top bar/navigation dialog; channel content no longer compresses or overflows.
- Runtime validation passed at desktop and 390 px mobile widths with zero horizontal overflow. Search returned the expected single match, mobile navigation was keyboard-dismissable, contextual refresh synchronized 115 groups, and the selected publishing group persisted.

### Step 3 — Create Post

#### A. Shared publication domain

- Replaced stale Event/Schedule types with schema-aligned `Post`, `PostChannel`, `Channel`, `Delivery`, and status types.
- Added framework-independent publication constraints and validation for title, caption, unique channel IDs, JPEG MIME/size, timezone conversion, and future scheduling.
- Added deterministic Temporal-based timezone handling; invalid, skipped, and repeated DST wall times are rejected rather than silently shifted.
- Added JPEG magic-byte validation for server-side media verification.
- Review passed: no app-framework/provider imports in domain code, Unicode is preserved, and shared types match the ordered migration chain.
- Validation passed: 7 focused tests, `@popapost/core` type-check, and editor diagnostics.

#### B. Tenant integrity and private media workflow

- Applied `20260728015312_harden_post_tenancy.sql`: organization-scoped submission idempotency, composite post/channel tenant foreign keys, publication length/completeness checks, and tightened post/post-channel RLS.
- Applied `20260728015320_create_post_media_workflow.sql`: private `post-media` bucket, JPEG-only 6 MB limit, immutable organization/post object policies, idempotent `prepare_post_draft`, and atomic `finalize_post`.
- Review passed: users cannot spoof `created_by`, cross-org destinations fail at the database constraint, only active selected WhatsApp groups can be scheduled, and Step 3 creates no delivery rows or WAHA calls.
- Authenticated verification passed: draft preparation is idempotent, invalid organizations are rejected, finalization without media is rejected without partial rows, and private bucket limits match the domain contract. The disposable draft was removed.

#### C. Shared UI primitives

- Reused the shared shadcn-style Button, Input, Label, Textarea, Checkbox, Alert, and Dialog primitives established in Step 2F.
- No duplicate app-local primitives or new design-system rules were required.

#### D. Post orchestration and thin actions

- Added server-side current-user/organization/timezone resolution, repeated publication validation, and explicit selected-channel verification.
- Added idempotent draft preparation and short-lived signed private upload token creation; retries reuse immutable uploaded media rather than overwrite it.
- Added server-side private object download, JPEG signature/size validation, invalid-media cleanup, and atomic finalization.
- Added thin prepare/finalize Server Actions with targeted Posts/Create/Schedule revalidation.
- Memoized the browser Supabase client so interactive components do not create a new client per operation.
- Review passed: no trusted client tenancy fields, no service-role use, safe logs, no WAHA/delivery work, and retries preserve draft/finalization idempotency.
- `@popapost/web` type-check and editor diagnostics passed.

#### E. Create Post page and form

- Added the force-dynamic `/dashboard/posts/new` server page with organization timezone resolution, explicit selected-channel scoping, load failure handling, no-channel guidance, and one random submission key per fresh render.
- Added the accessible client form for optional title, required caption, private JPEG selection/preview, approved WhatsApp destinations, organization-local scheduling, review details, and staged prepare/upload/finalize feedback.
- Added matching loading skeleton and a dashboard Create Post entry point/scheduled-success notice; the actual Posts list remains Step 4 scope.
- Added complete client validation summaries, focus management, field-linked errors, immediate stale-error clearing, disabled double-submit states, and a fresh Create Another flow.
- Hardened media UX after browser review: the native picker remains hidden, and MIME/size are validated before preview because the browser picker `accept` hint can be bypassed. Domain, bucket, and server byte validation remain authoritative defense in depth.
- Review passed against `DESIGN.md`: semantic tokens, flat bordered cards, no gradients/raw gray utilities/card shadows, single-column form, responsive actions, and minimum 44 px mobile action targets.

#### F. End-to-end validation and closeout

- Authenticated browser happy path passed with a consenting JPEG, Unicode caption, one approved destination, and a future America/Toronto schedule. The success state rendered and Create Another returned a fresh blank form.
- Persistence assertions passed: one scheduled post, one destination row, one private object, and zero delivery rows. The `post-media` bucket remained private.
- Finalization replay returned the same post and retained one destination row, proving the exercised finalize path is idempotent.
- Security/negative evidence passed across browser, domain, authenticated RPC, and server boundaries: aggregate empty-field errors, immediate correction of stale ARIA state, non-JPEG picker bypass rejection, oversized/wrong-MIME unit coverage, spoofed JPEG signature rejection, past/DST-invalid schedule coverage, duplicate channels, missing-object rejection, unauthorized organization rejection, and same-org selected-channel verification.
- Browser regression passed at 390 px and 1440 px with no horizontal overflow. Mobile navigation opened and dismissed by keyboard, cards/actions stacked correctly, and post-build reload retained styling and authenticated data.
- The isolated production build completed while development remained active; the subsequent Create Post reload returned fully styled content without missing chunks.
- Final quality gates passed: 7 core tests, core/UI/web type-checks, production web build, and zero editor diagnostics.
- Logical/visual defects found during review and fixed before closeout: async `File` narrowing, non-ref-forwarding error summary, early-return validation hiding other errors, duplicate native/custom file controls, stale `aria-invalid` state, and invalid files receiving a broken preview.
- No WAHA send occurred and Step 3 created no delivery attempts.

### Step 4 — Posts list and post states

- Authoritative implementation plan: `docs/STEP_4_POSTS_LIST_PLAN.md`.
- Reviewed `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`, the complete ordered post migrations, Step 3 persistence, current dashboard shell, and repository mistakes/lessons.
- Scope is read-only: organization-scoped finalized-post list, persisted post-state labels, URL-based status filtering, 20-row pagination, destination counts, and organization-local schedule summaries.
- Technical upload drafts remain hidden until Save/Resume Draft and stale-draft lifecycle semantics exist.
- Step 4 will not expose private media, join channel discovery metadata, create delivery rows, derive delivery outcomes, call WAHA, add edit/cancel/delete controls, or implement the calendar/detail route.
- Planned query boundary is one paged posts read plus one bounded post-channel read, both explicitly scoped to the resolved organization under RLS. No migration or RPC is currently justified.
- Planned implementation sequence: A contract/baseline, B shared semantics, C secure retrieval, D presentation, E state/pagination accessibility, F end-to-end closeout. Each sub-step has an explicit review and documentation gate.

#### A. List contract and query baseline

- Verified all nine ordered migrations are synchronized between local and remote history.
- Verified aggregate baseline without exposing content or identifiers: one finalized scheduled post, one post-channel row, zero technical drafts, and zero deliveries.
- Locked the visible list contract to `scheduled`, `sent`, and `canceled`; technical upload drafts remain hidden until a real draft lifecycle exists.
- Locked selected fields to safe post summary data plus `post_id`/`scheduled_at` destination rows. Media paths, submission keys, creator IDs, emails, channel records, and provider metadata are excluded.
- Approved a fixed page size of 20, `created_at DESC` plus `id DESC` ordering, exact parent count, and organization-local time display.
- Reviewed existing `idx_posts_org_id` and `idx_posts_status (org_id, status)` indexes as sufficient for MVP scale. No migration or RPC was created.
- Review passed: the read model is independent of channels and deliveries, remains accurate after destination deselection, uses two bounded reads rather than N+1 queries, and preserves Step 5 boundaries.
- Tooling lesson recorded: the Supabase CLI is currently invoked through `npx`, not `pnpm exec`, because it is not a workspace dependency.

#### B. Shared post-list semantics

- Added `FINALIZED_POST_STATUSES` and `isFinalizedPostStatus` in `@popapost/core`, deriving the list-status type from the schema-aligned `PostStatus` source of truth.
- Added `summarizePostSchedules` to count destinations and derive earliest/latest valid schedule instants without sorting or mutating input.
- Defensive behavior counts destination rows while ignoring null or malformed schedule values for range calculation.
- Review passed: no Next.js, React, Supabase, locale, Tailwind, browser, delivery-transition, or status-inference logic entered the shared domain.
- Validation passed: 14 total core tests, core type-check, and editor diagnostics. Focused cases cover accepted/rejected list states, empty/one/equal/ranged schedules, malformed values, and input immutability.

#### C. Secure server-side list retrieval

- Added `listPosts` with a safe `PostListItem` presentation model, exact-count pagination metadata, and organization timezone.
- Populated pages use one posts query and one bounded post-channel query; empty pages use only the posts query. No per-row reads or channel/delivery joins were introduced.
- Both reads use the authenticated Supabase server client under RLS and explicitly filter by the resolved `org_id`.
- Selected post fields are limited to ID, title, caption, persisted post status, and timestamps; destination reads contain only post ID and schedule. Private media, submission, creator, email, and provider fields remain excluded.
- URL status values are whitelisted by the core type guard. Page values require a digits-only positive integer and are capped defensively.
- Review found and fixed partially numeric page acceptance from `parseInt` (for example, `2abc`); the durable URL-validation lesson was recorded.
- Review passed: no Server Action, RPC, service-role client, browser query, schema change, delivery inference, or WAHA work. Web type-check and editor diagnostics pass.

#### D. App-specific posts list presentation

- Added server-rendered `PostsList` and `PostStatusBadge` components under the Posts route's private component directory.
- The responsive list shows safe title/caption summaries, created time, destination count, persisted schedule/range in the organization timezone, and textual status labels.
- Scheduled uses amber status tokens, Sent uses green delivered-family tokens while retaining the label “Sent,” and Canceled uses neutral semantic tokens.
- Unicode excerpts are truncated by code point and rendered as escaped React text. Missing title, caption, schedule, and zero-destination cases have defensive labels.
- Review found and fixed schedule-range detection based on formatted text; equality now uses persisted instants so locale/minute formatting cannot collapse distinct schedules.
- Review passed: no client state, private media, provider data, creator data, dead detail links, hardcoded colors, raw gray utilities, gradients, or card shadows. Web type-check and editor diagnostics pass; browser visual review remains Step 4F evidence.

#### E. Page states, filtering, and pagination

- Replaced the dashboard placeholder with a force-dynamic Posts page using server-validated URL filters and a page-local Suspense boundary.
- Added accessible All/Scheduled/Sent/Canceled filter navigation, a reduced-motion-aware list skeleton, populated results, initial empty, filtered empty, safe query error, and out-of-range page states.
- Added Previous/Next pagination with a fixed 20-row page, total-result context, preserved valid status, and disabled non-links at boundaries.
- Filter and pagination links intentionally drop `created=1` so the creation success notice does not repeat across later navigation.
- Review passed: navigation needs no client state or browser Supabase client; current state is textual and semantic, keyboard focus remains visible, mobile controls retain 44 px targets, and loading is scoped so it cannot replace Channels/Create Post routes.
- Web type-check and editor diagnostics pass. Runtime state, accessibility-tree, pagination-query, and responsive validation remain Step 4F evidence.

#### F. End-to-end validation and closeout

- Authenticated desktop browser validation passed at 1440 px: the finalized Step 3 post rendered with its persisted Scheduled state, one destination, and an organization-local America/Toronto schedule. Scheduled, Sent, and Canceled filters, the creation notice, invalid-query normalization, loading skeleton, filtered-empty state, and out-of-range-page recovery were exercised through the accessibility tree.
- Responsive validation passed at 390 × 844 and 768 px with zero document-level horizontal overflow. Mobile filter, Create Post, empty-state, and pagination targets retained 44 px heights; keyboard activation updated the current filter semantically.
- Real two-page pagination passed with 21 temporary canceled fixtures: page 1 rendered 20 rows with Previous disabled and a Next link; page 2 rendered one row with a Previous link and Next disabled. All temporary fixtures were immediately deleted, and the Canceled filter returned to its intentional empty state.
- Post-cleanup persistence returned to the read-only baseline: one finalized post, zero canceled posts, one post-channel row, and zero delivery rows.
- Authenticated RLS evidence returned one authorized finalized post and one authorized destination while a random cross-organization scope returned zero rows. Both production queries also retain explicit resolved-organization filters.
- Privacy and architecture review passed: only the approved post summary and schedule fields are selected; no media path, signed URL, creator identity, provider metadata, channel discovery data, service-role client, delivery query, delivery mutation, or WAHA call exists in the application path.
- Final code review found no blocking correctness, security, accessibility, or design-system issues. A repeated idempotent query normalization and a defensive status re-check were judged harmless and left in place for clear component boundaries and schema-drift protection.
- Final quality gates passed: 2 core test files with 21 tests, core/UI/web type-checks, production web build, and editor diagnostics for Step 4 files. A post-build authenticated reload retained styling, loaded one stylesheet and all observed `/_next/static` assets, rendered the real post, and had zero horizontal overflow.
- Logical defects found through review and browser validation were fixed before closeout: partially numeric pages accepted by `parseInt`, schedule ranges collapsed by comparing formatted text, and PostgREST `PGRST103` treated as a generic load failure for an out-of-range page.
- Development-only superseded React Server Component requests may still appear as `net::ERR_ABORTED`; no application 4xx/5xx or missing static asset affected the final page.
- Step 4 remained read-only throughout validation. No delivery attempt was created and no WhatsApp message was sent.

### Step 4E — Edit scheduled posts before delivery starts

- Applied `20260728032130_edit_scheduled_posts.sql`, adding author/admin authorization, immutable private replacement uploads, optimistic concurrency, edit idempotency, and one atomic post/destination update.
- Editing is allowed only while the persisted post is scheduled and no delivery row exists. The RPC locks the parent post row; Step 5 materialization must lock the same row so editing and delivery startup cannot both win.
- Added the secure edit read model, prepare/upload/update orchestration, thin Server Actions, prefilled responsive form, group/schedule/media controls, authorized list affordance, warning state, and update-success notice.
- Privacy review passed: creator IDs remain server-only, replacement paths are organization/post constrained, the Storage bucket remains private, and the browser never receives service-role or WAHA credentials.
- Runtime validation passed through the production application path: the authorized scheduled row exposed Edit, the form loaded the original content/group/Toronto-local schedule, a reversible content/schedule update persisted, and the original values were restored. Destination count remained one and no delivery processing was started.
- Fixed a runtime defect found during validation: revalidating the active edit route inside its own successful Server Action replaced the client success state. The action now revalidates downstream Posts/Schedule views while preserving the mounted `Post updated` confirmation.
- Mobile browser validation passed at 390 x 844 with zero horizontal overflow; the restored post and Edit affordance rendered with the success notice. Superseded development RSC requests may still be aborted harmlessly during navigation.
- Final quality gates passed: 22 core tests across the full suite (including 9 focused validation cases), core/UI/web type-checks, production web build, and editor diagnostics.
- Known operational limitation: a replacement image can be orphaned if a prepared upload is never committed or if cleanup fails. Step 5 planning treats bounded media housekeeping as a separate operational concern.

### Step 5 — Delivery orchestration plan

- Authoritative implementation plan: `docs/STEP_5_DELIVERY_PLAN.md`.
- Reviewed `DESIGN.md`, `/ui-development`, `/backend-development`, the delivery state machine, WAHA adapter, complete ordered migrations, scheduled-edit locking behavior, and repository mistakes/lessons.
- Planned sub-steps cover domain contracts, transactional schema/RPCs, worker boundary, adapter hardening/rate limiting, retry/reconciliation, cron/observability, operator summaries, and end-to-end concurrency/security closeout.
- Locked the critical invariant that due-delivery materialization and scheduled editing serialize by locking the same parent post row.
- Locked conservative provider semantics: WAHA acceptance is `submitted`, confirmed delivery is separate, and submitted/ambiguous outcomes are never automatically retried.
- Identified an implementation blocker to resolve in Step 5C: hosted Supabase Edge Functions cannot reach a WAHA service bound to local `127.0.0.1:8888`; the secure worker/network deployment boundary must be selected before remote sends.

### Step 5A/5B — Delivery contract and database fencing

- Replaced the placeholder delivery semantics with explicit transition, retry, capped-backoff, and aggregate helpers in `@popapost/core`.
- Deployed three synchronized migrations: `20260728114725_materialize_and_claim_deliveries.sql`, `20260728115353_fence_delivery_outcomes.sql`, and `20260728115512_preserve_dispatch_audit.sql`.
- Due materialization locks the same parent post row as scheduled editing, snapshots the private send contract, creates one logical delivery per destination, and claims bounded work with a lease token.
- Worker outcomes are fenced by delivery ID and current claim token. Dispatch is marked before the provider call; accepted work becomes `submitted`; expired pre-dispatch claims retry; expired post-dispatch claims become `ambiguous_post_dispatch` failures and are never automatically resent.
- Remote reversible proofs passed separately: one due claim at attempt 1, dispatch plus submission, stale-token rejection, preserved dispatch audit, pre-dispatch expiry and reclaim at attempt 2, and post-dispatch expiry to terminal failed/ambiguous state.
- The proof baseline was restored to one future scheduled destination and zero deliveries. No WAHA request occurred.
- Incident: the first combined PowerShell proof returned zero claims. Cleanup restored the baseline, and a read-back diagnostic immediately proved the PATCH eligibility and RPC claim path. Prevention: use `return=representation`, assert the affected row, and run each outcome scenario as a small separate command.

### Step 5C/5D — Runtime-neutral worker and adapter hardening

- Added `@popapost/delivery-worker` with injected delivery-store, private-media, and WhatsApp ports. It processes bounded batches serially, validates private JPEG bytes before dispatch, marks dispatch before the provider call, and records every handled outcome through fenced store operations.
- Media download failures are classified retryable before dispatch; invalid JPEG data is terminal before dispatch; every provider error after dispatch is classified ambiguous and non-retryable.
- Hardened `@popapost/adapter-whatsapp` so blank, missing, or non-string GOWS message IDs throw a sanitized typed error instead of becoming a false `submitted` result with message ID `unknown`.
- Added injectable `fetch` support for adapter contract tests without changing the production default.
- Validation passed: 36 core tests, 5 adapter tests, 4 worker tests, all three package type-checks, and zero editor diagnostics.
- Known limitations: Supabase claim/media/outcome ports are not wired to a deployable runtime; the database-backed three-second shared-session limiter is not implemented; hosted Supabase still cannot reach loopback WAHA; provider delivery confirmation and cron remain deferred.
- Next action: implement and test the Supabase delivery-store/private-media ports plus the database-backed WAHA send-slot RPC, then run the worker against a fake WAHA HTTP endpoint before requesting a controlled consenting-group send.

#### Database-backed WAHA session coordination

- Deployed `20260728120957_coordinate_waha_send_slots.sql`, adding a private service-role-only slot per `(org_id, provider_session_ref)`, idempotent reservation by current claim token, and atomic reservation consumption in `begin_delivery_dispatch`.
- The session interval begins at the persisted dispatch marker, and the next start is blocked for at least three seconds across overlapping workers. Reservation extends the claim lease and stale reservations recover after their bounded expiry.
- Deployed `20260728121633_defer_claimed_delivery.sql`, allowing only a current unexpired pre-dispatch claim to return to scheduled work at a bounded retry timestamp when the shared session is busy.
- Code review found and fixed two defects before deployment: session name `default` was initially modeled as globally unique instead of organization-scoped, and the first deferral version did not jointly lock delivery/runtime before changing both rows.
- Remote reversible proofs passed: dispatch without reservation rejected, same-token reservation idempotent, reservation consumed at dispatch, persisted interval exactly three seconds, second claim denied while the slot was closed, pre-dispatch deferral released its claim, reclaim advanced to attempt 2, and deferral after dispatch was rejected.
- Cleanup returned the linked project to zero delivery rows and zero session-slot rows. The restored post schedule is now due because wall-clock time passed it; no worker or cron is polling, and first execution remains gated behind controlled target/content review.
- Reservation and deferral are wired into `@popapost/delivery-worker` through tested Supabase ports. Private media downloads are service-role-only and reject paths outside the claimed organization prefix before Storage access.

#### Executable worker, recovery, and queue isolation

- Added strict one-shot environment parsing and a local Node executable that assembles Supabase delivery/private-media ports with the WAHA adapter and emits aggregate-only JSON logs.
- Added a one-request fake WAHA server. The full path claimed one due delivery, downloaded and validated the private JPEG, reserved and consumed the shared slot, submitted exactly one provider request, and persisted one submitted outcome.
- Added expired-claim reconciliation before every worker claim. Pre-dispatch expiries return to retryable scheduled work; post-dispatch expiries become terminal ambiguous failures and are never resent. Worker summaries report both reconciliation counts.
- Deployed `20260728123000_isolate_invalid_due_destinations.sql`. Invalid due destinations remain unmaterialized for operator correction and no longer roll back valid materialization in the same invocation.
- One controlled consenting-group run completed against the real local WAHA GOWS session: one claim, one provider acceptance, one submitted delivery, attempt 1, released claim, preserved dispatch audit, and no failure class.
- A post-migration worker invocation reconciled zero, claimed zero, and left that real submitted delivery unchanged at attempt 1, proving the current executable does not resend accepted work.
- Added serial continuous mode with a validated 5–300 second poll interval, graceful termination signals, and aggregate JSON completion/failure events. Four consecutive five-second proof iterations reconciled zero and claimed zero without contacting the unreachable test provider.
- Added `packages/delivery-worker/README.md` with required environment, one-shot/continuous commands, process-supervisor guidance, safe outcome semantics, and alert signals.
- Provider acceptance remains `submitted`, not `delivered`. No undocumented WAHA lookup route or human assumption promotes it. The operator UI renders accepted `submitted` work as `Sent`; only currently claimed work renders as `Sending`.
- Live scheduling proof passed with the continuous worker already running: a new post persisted for `2026-07-28T19:59:00Z`, had zero delivery rows four seconds before due, was claimed by the `19:59:00.052Z` poll, began dispatch `0.892` seconds after due, and was accepted once by WAHA at `19:59:06.705Z`. Attempt remained 1 with no failure class or duplicate claim.

#### Operator delivery state

- The bounded Posts read model now loads delivery status only for destinations on the current page and derives Scheduled/Sending/Sent/Attention required through the shared aggregate helper. A post is Sent only when every destination is submitted or delivered; claimed or partially accepted work remains Sending.
- Edit is suppressed as soon as any delivery exists, matching the authoritative edit RPC guard. Canceled posts preserve their neutral Canceled presentation.
- The UI selects no provider identifiers, payload snapshots, media paths, message IDs, or runtime failure details.
- Authenticated browser validation passed: the original submitted post and the live timing post both render as Sent under the Sent filter, Scheduled is empty after completion, neither row exposes Edit, and the 390 px page has no horizontal overflow.

## Known Issues and Follow-ups

- Local Git baseline commit `8fb31be` and tag `step-5-complete` exist. The configured private GitHub remote returns `Repository not found`; no remote backup is claimed.
- The integrated browser lost its authentication cookie during the laptop shutdown; it correctly redirects to login. The authenticated action/RLS path was reverified with a disposable owner session instead of changing or requesting the account password.
- Hosted Supabase cannot reach WAHA on `127.0.0.1`. The production Compose topology resolves this with a continuous worker and web process on WAHA's private Docker network; clean-VPS and production restart proof remain pending.
- WAHA provider acceptance is persisted as `submitted`. A documented signed GOWS webhook/status contract or explicit operator confirmation is still required before implementing `delivered` transitions.
- `@popapost/web` does not yet have a unit-test harness; the delivery read-model change is validated by type-check/build and authenticated desktop/mobile browser coverage.
- The development console can show aborted superseded React Server Component requests during reload/navigation and a non-functional `/serviceWorker.js` 404. Neither affected the validated Step 3 route, static chunks, actions, or persistence flow.
- Linked PostgREST does not expose query plans. Run `EXPLAIN (ANALYZE, BUFFERS)` for the bounded Schedule query on staging before production cutover; no speculative index migration was added.

### Step 6 - Schedule and MVP launch plan

- Added the authoritative plan at `docs/STEP_6_MVP_LAUNCH_PLAN.md` after reviewing `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`, the current Schedule placeholder, delivery worker boundary, ordered migration indexes, prior plans, and repository mistakes/lessons.
- Locked the fast-MVP Schedule scope to a read-only monthly agenda with strict URL month validation, organization-timezone grouping, bounded organization-scoped reads, existing delivery aggregate semantics, complete UI states, and responsive accessibility validation.
- Deferred drag-and-drop rescheduling, recurrence, private thumbnails, realtime subscriptions, and recipient read analytics so they do not enter the launch critical path.
- Recommended one beta VPS running Caddy, Next.js, the delivery worker, and WAHA on a private Docker network while retaining managed Supabase. This keeps WAHA private and reachable by both server-side group sync and scheduled delivery.
- Sequenced private source control and a known-good rollback baseline before more launch-critical code, domain preparation in parallel with Schedule implementation, and production restart/recovery proof before beta access.
- Defined documentation gates for `docs/PROGRESS.md`, architecture decision records, deployment/operations runbooks, root README maintenance, and durable mistakes-only repository memory.
- Independent architecture/security/product-scope review found no current-code blocker and agreed with the plan's architecture. The plan was tightened with an exact 200-destination bounded query shape, half-open UTC month range, evidence-driven composite-index gate, worker-only production scheduler boundary, explicit web/worker secret separation, health response contract, private WAHA reachability proof, normal-order recovery evidence, and beta alert thresholds.
- Implementation blockers are explicit exit gates rather than unresolved design choices: Git baseline before Step 6B; query-plan/index evidence before Step 6C; and restart policy, secret separation, plus private WAHA topology proof before production scheduling.
- Exact next implementation action remains Step 6A source-control and baseline setup after plan approval.

#### 6A - Source-control and baseline gate

- Initialized a local Git repository on `main`, hardened `.gitignore`, removed the superseded privacy-sensitive `schedule-proof.mjs`, excluded generated TypeScript metadata, and replaced the obsolete research-only README with current architecture and safe development guidance.
- Staged-file review passed with zero likely secret matches, zero generated/private artifacts, and no patch-integrity errors. The test JPEG, Playwright captures, Next/Turbo output, linked Supabase metadata, logs, environment files, and WAHA state are visibly ignored.
- Full baseline passed: 36 core tests, 6 WhatsApp adapter tests, 16 delivery-worker tests, all five package type-checks, and the production Next.js build.
- Independent security review found no secret, privacy, generated-artifact, or documentation blocker. Local rollback commit `8fb31be` and tag `step-5-complete` were created.
- External blocker: the documented private GitHub remote returned `Repository not found`, so no push is claimed. The repository owner must create the private repository or grant this machine access before the local baseline can be published.

#### 6B - Schedule domain contract

- Added strict `YYYY-MM` validation and Temporal-based organization-timezone month conversion in `@popapost/core`. Ranges are explicit half-open UTC intervals with previous/next month values; local month derivation is safe at UTC boundary crossings.
- Focused validation passed 12 tests covering Toronto DST, leap year, year rollover, malformed months, invalid timezones/instants, and local month boundaries. Core type-check passed.
- The first focused test exposed an unsupported `ZonedDateTime.toPlainYearMonth()` runtime chain in the installed Temporal polyfill. The implementation now reads validated zoned year/month fields directly; the durable lesson is recorded in repository memory.
- Independent domain review found no blocker and confirmed strict validation, exception safety, half-open semantics, framework independence, and test coverage.
- Query-plan evidence remains a staging deployment gate because linked PostgREST returned HTTP 406 for the plan media type; no speculative index migration was added.

#### 6C/6D - Schedule read model and agenda

- Added an authenticated, explicitly organization-scoped, four-query bounded read model: at most 200 month destination rows followed by ID-bounded posts, selected channels, and deliveries reads. There are no per-entry queries and the model serializes no provider IDs, media paths, creator identities, message IDs, or service-role data.
- Added the read-only monthly agenda with strict `?month=YYYY-MM`, organization-local grouping, Previous/Today/Next navigation, selected group names, destination counts, existing delivery aggregate statuses, invalid-month notice, partial-results notice, load error, and empty month state.
- A capped group cannot appear fully Sent when its destination set is cut by the 200-row boundary. Edit remains optimistic UI only; the database RPC is authoritative.
- Browser review found a React streaming defect where resolved agenda markup remained zero-sized while a loading fallback stayed visible. The bounded read now resolves at the page boundary without streaming. The unused skeleton was removed.
- Production browser validation passed for populated July 2026, invalid month fallback, empty August, correct navigation URLs, two Sent badges, zero stale Edit links, semantic headings, and zero desktop overflow. The final sequential 390 px regression remains part of the closeout gate.

#### 6D extension - Calendar view

- Added Calendar as the default Schedule view while preserving the existing
	Agenda at `?view=agenda`. Both views reuse the same authenticated bounded
	month read; no Supabase query, delivery transition, worker, or WAHA path was
	added or changed.
- Added a framework-independent 42-day Sunday-first month shape and
	organization-local current-date helper in `@popapost/core`. Twenty-two
	focused Schedule tests cover stable six-week layout, leap month, Sunday
	alignment, malformed months, timezone date boundaries, DST, and navigation.
- Added the data-agnostic `MonthCalendar` template in `@popapost/ui`. It owns
	grid structure, semantic rows/cells, responsive dimensions, selected/today
	presentation, roving tab stop, Arrow keys, Home/End, visible focus, and
	render slots; it imports no PopaPost domain, Supabase, Next.js, or status
	types.
- App composition owns status markers, post summaries, selected-day agenda,
	timezone grouping, Edit links, and URL state. `month`, `view`, and a strictly
	current-month `day=YYYY-MM-DD` survive refresh/back-forward; malformed day
	values safely fall back.
- Updated `DESIGN.md` with the calendar pattern: stable six-week grid, two-item
	desktop cap, compact mobile counts, selected-day mobile details, muted
	adjacent days, semantic statuses, and no horizontal scrolling.
- Updated the Schedule Figma reference file with 1440px desktop and 390px mobile
	calendar frames. No published Figma library assets existed, so code tokens
	remained source of truth and the frames are implementation references only.
- Browser validation passed against a clean production server at 1440px and
	390x844: populated July, empty August, malformed day fallback, invalid month
	notice, Calendar/Agenda round-trip, month/view preservation, selected-day
	details, URL persistence through reload, ArrowRight focus/selection, dynamic
	calendar label, and zero horizontal overflow.
- Independent review initially found missing URL-backed day state and grid
	keyboard navigation. Both were repaired and directly retested. Final review
	reports no blocking correctness, accessibility, timezone, modularity,
	security, or tenancy finding. Residual gap: `@popapost/web` still lacks a
	unit-test harness for the Schedule read model/presentation; browser evidence
	and core tests are the current MVP gate.
- Added `docs/MVP_DEPLOYMENT_CHECKLIST.md`, sequencing credential rotation,
	private Git, domain/VPS, Supabase readiness, secret installation, private
	stack deployment, product smoke tests, controlled timing/restart proof, and
	beta operations. One VPS remains the MVP recommendation; Vercel is deferred
	because worker and WAHA still require persistent VPS infrastructure.
- Created two clearly marked validation posts through the normal authenticated
	Create Post workflow, including the private JPEG upload, client/server
	validation, approved-group selection, and atomic finalization. Exactly one is
	scheduled for July 28 at 11:30 p.m. and one for July 29 at 9:00 a.m. in
	America/Toronto. Agenda independently shows one copy of each as Scheduled and
	editable. No continuous worker was running, so no send or delivery-row
	mutation was forced during the UI exercise.
- Calendar event blocks now reuse the authoritative delivery presentation:
	amber Scheduled, blue Sending, green Sent, rose Attention required/Failed,
	and neutral Canceled. Desktop blocks include visible status/time text plus a
	status-colored inset outline. Mobile cells use a neutral count and one strong
	semantic dot per represented status; the selected-day agenda remains the
	authoritative textual status view.
- The two-item desktop cap now prioritizes Attention required, Sending, and
	Scheduled before completed/canceled history. On July 28 this made the new
	Scheduled post visible beside one Sent post with `+1 more`, instead of hiding
	actionable work behind two earlier Sent entries. Day ARIA labels also announce
	a lifecycle-neutral post count and status breakdown, for example `3 posts: 1
	scheduled, 2 sent`.
- Final production browser validation passed at 1440px and 390x844. Desktop
	rendered the scheduled block amber and sent block green with distinct outlines;
	mobile rendered 48x48 day controls, 6px amber/green dots, complete textual
	selected-day statuses, and zero horizontal overflow. ArrowRight moved URL,
	focus, pressed state, and the selected agenda from July 28 to July 29.
- Final regression gates passed: 79 tests, web type-check, complete editor
	diagnostics, `git diff --check`, and a fresh monorepo production build. The
	Schedule route remained dynamic and the changes did not modify Supabase
	queries, authorization, delivery transitions, worker behavior, or WAHA calls.
- Fixed a 390px mobile calendar containment defect: stacking the count above
	status dots required 25px inside a roughly 52px cell that had only about 16px
	left below the day number, so the dots painted across the following row/day.
	The count and at most two highest-priority status dots now share one fixed
	15px row, and the reusable content slot clips mobile paint defensively while
	remaining overflow-visible on desktop. Full lifecycle information remains in
	the day ARIA label and selected-day agenda.
- Final production geometry proof at 390x844 passed for the real mixed-status
	July 28 cell and scheduled July 29 cell: every count/dot rectangle is inside
	its 51.9px day button, indicators end about 4.9px above the next row, and
	document overflow is zero. Desktop event blocks remain visible in 128.5px
	cells. Final gates remained green: 79 tests, UI/web type-checks, editor
	diagnostics, independent review with no blockers, production build, health
	JSON, and `git diff --check` (apart from the existing lockfile CRLF warning).

#### 6E - Production packaging and private topology

- Added standalone non-root Next.js and bundled non-root worker images, Caddy, separate environment templates, restart policies, persistent WAHA state, JSON-file log rotation, and an optional BuildKit corporate-CA secret that is never copied into runtime images.
- Compose publishes only Caddy ports 80/443. WAHA exposes port 3000 only inside an internal private network. The worker bridges private WAHA access and outbound Supabase access; web bridges public proxy and private WAHA access.
- Metadata review proved runtime users `nextjs` and `worker`; the service-role key name exists only in worker configuration. Web receives only the public Supabase URL/anon key and server-side WAHA settings required for group synchronization.
- Both production images build successfully. The web runtime returns HTTP 200, `{"status":"ok"}`, and `Cache-Control: no-store` as `nextjs`. The Compose healthcheck validates the JSON payload rather than accepting any successful HTML response.
- Corporate TLS initially blocked Corepack in fresh Alpine stages. The build now mounts the CA as an optional ephemeral secret for both dependency installation and the final web build. No certificate is committed or retained in the image.
- Health validation found middleware redirecting the public health route to HTML. `/api/health` is now excluded from session middleware and the exact JSON contract is runtime-proven.
- Final independent review challenged the promise lifecycle in the Docker health command. It now uses module-mode top-level `await` plus a four-second abort; a valid payload exits 0 and an unreachable endpoint exits 1. No blocking security, tenancy, resend, or Schedule-semantic findings remain.
- Added `docs/DEPLOYMENT.md` and `docs/OPERATIONS.md` with secret-file ownership, build/deploy/smoke/immutable rollback, worker silence, WAHA recovery, ambiguous no-resend handling, backups, and reboot recovery.
- Final local gates passed: 69 tests, all five package type-checks, monorepo web/worker production builds, both Docker image builds, Compose normalization, editor diagnostics, changed-path hygiene, and client-asset secret-name scan.
- Final local-file hygiene found `SUPABASE_SERVICE_ROLE_KEY` in ignored `apps/web/.env.local`. Web source does not consume it, Git does not track the file, Docker excludes it, and production client assets/images were clean. Because the credential was surfaced during diagnostics, rotate it in Supabase and remove it from the web-local environment before deployment; only the worker environment may receive the replacement.
- The final sequential 390 px Schedule rerun redirected to login because the shared browser session expired. No credentials were requested or changed; earlier authenticated Schedule desktop evidence remains valid, and the protected-route mobile regression must be repeated after the owner restores a session.
- Local packaging is complete. Clean staging VPS, private cross-service reachability, worker restart supervision, domain/TLS/Auth cutover, external port scan, and production reboot/timed-send proof require owner-provided infrastructure and remain Step 6F-6H gates.

#### 6F - July 29 Masjid pilot and source-control recovery

- The 5:00 p.m. America/Toronto pilot was left unchanged through its send window.
	One continuous worker process chain and a `WORKING` GOWS session were verified
	before and after due time.
- The single pilot post targeted two explicitly approved Masjid groups and moved
	from Scheduled to operator-facing Sent with Edit removed. This proves two WAHA
	provider acceptances, not recipient/device delivery; human WhatsApp
	confirmation remains the final observation.
- The worker was stopped after the pilot so no later schedule can dispatch while
	the baseline is reviewed and committed.
- The empty private `zeeshan-io/popapost` repository now exists. Git Credential
	Manager stores both `zeeshan-amd` and `zeeshan-io`; this repository is scoped
	to the `zeeshan-io` credential while VS Code Copilot authentication remains
	unchanged.
- Sensitive local `.env` files, Next outputs, traces, and TypeScript build
	metadata are visibly ignored, untracked, and absent from staging. The surfaced
	service-role credential still requires rotation before any deployment.

### Step 7 - Self-service WhatsApp and connection safety

- Added the approved implementation plan at
	`docs/STEP_7_SELF_SERVICE_WHATSAPP_PLAN.md`.
- Shipping MVP now requires organization-owned self-service WhatsApp pairing,
	explicit privacy-minimizing group approval, owner-only authorization,
	connection monitoring, pre-dispatch readiness, outage/destination holds,
	race-safe cancellation/recovery, minimal owner alerts, and truthful
	permanent-disconnect retention behavior.
- The plan prioritizes speed: one PopaPost-managed private WAHA instance, one
	opaque session per organization, exactly one supported owner/operator per
	organization, no Team/invitation/capability system, no organization switching,
	no incoming WhatsApp storage, and no Forms/Payments work before the hosted
	WhatsApp MVP passes staging.

#### 7A - Credential boundary and staging prerequisite

- Removed the surfaced legacy `SUPABASE_SERVICE_ROLE_KEY` from the ignored web
	environment. Key-name verification now shows only the public Supabase URL and
	anon key in `apps/web/.env.local`.
- Migrated the delivery-worker runtime contract to require
	`SUPABASE_SECRET_KEY`. There is deliberately no fallback to the legacy
	variable, so a copied legacy key cannot silently keep a worker running.
- Updated the worker environment template and active deployment/launch runbooks
	to require a dedicated `sb_secret_...` key at the worker boundary and forbid
	elevated Supabase keys in web/proxy environments.
- Focused runner tests, delivery-worker type-check, editor diagnostics, runtime
	key-name scans, and worker-process checks pass. The worker remains stopped.
- Created a dedicated worker secret and installed it only in the ignored
	`deploy/env/worker.env`. A read-only `delivery_runtime` count through Node and
	`@supabase/supabase-js` returned HTTP 200; no dispatch code ran and the worker
	remained stopped. Repository scans found no secret in tracked content or Git
	history.
- The owner deleted both superseded worker secrets and disabled the surfaced
	legacy JWT-based `service_role` key. A second read-only Node check returned
	HTTP 200 using the retained dedicated worker key, proving revocation did not
	break worker authorization; no dispatch code ran and the worker stayed stopped.
- Credential handling rule: no secret may be sent through chat, tracked
	examples, browser code, or browser-like HTTP tools.

#### August 28 - Durable project and agent handoff

- Added `everything-about-this.md` as the human-readable product history,
	problem statement, decision record, current scope, risk summary, and idea map.
- Added `everything-technical-abut-this.md` as the verified implementation
	reference for routes, packages, schema evolution, delivery semantics, WAHA,
	deployment, validation, debt, and the next technical slice.
- Added `start-here.md` as the required AI-agent entry point with evidence
	precedence, task-specific reading paths, safety invariants, Windows/tooling
	rules, validation gates, and the current Step 7C handoff.
- Updated the root README and auto-loaded Copilot instructions to route future
	work through these documents without treating historical research or approved
	plans as implemented behavior.
- Context-document validation passed: every local Markdown link resolves,
	`git diff --check` passes, and targeted secret/terminology scans return zero.
- Independent factual review was reconciled against current code and manifests.
	The current test suite was rerun on August 28 with 79 passing tests; Compose
	WAHA URL requirements and shadcn-style Radix terminology were made explicit.

## Incidents and Lessons

### July 29 — Worker-secret verification and placement

- A hidden PowerShell verification used `Invoke-WebRequest`, whose browser-like
	user agent caused Supabase to reject the protected secret as browser usage.
	The value was not printed or persisted and the worker never started, but the
	provider-directed response was treated conservatively and the key was rotated.
- A subsequent replacement was mistakenly entered in the tracked
	`deploy/env/worker.env.example` instead of the real worker environment. It was
	removed immediately, never committed, and repository plus history scans found
	zero secret matches. Because it appeared in tracked working content and the
	assistant context, that replacement was also revoked.
- Real deployment environment files under `deploy/env/*.env` are now explicitly
	ignored. The retained dedicated worker secret lives only in
	`deploy/env/worker.env`, and the tracked example contains placeholders only.
- Secret authorization checks must use a protected Node runtime and
	`@supabase/supabase-js`, never browser code or browser-classified HTTP tools.
	Both pre- and post-revocation read-only checks returned HTTP 200 without
	loading delivery dispatch code or starting the worker.

### July 27 — Stale participant values and unstyled reload

- Symptom: the mounted Channels page still displayed pre-hardening zero participant values; a reload showed corrected values but lost all styling.
- Data cause: participant metadata was updated out of band while the page remained mounted. The database already contained corrected counts.
- UI/runtime cause: `next build` ran while `next dev` was active, and both wrote to `.next`. Production artifacts invalidated development runtime and CSS chunk references.
- Evidence: server `a[d] is not a function` errors, HTTP 500, and 404 responses for `/_next/static` chunks.
- Prevention: explicit route freshness, post-action refresh, isolated development/build output directories, and no unfiltered claims of success until browser reload/network checks pass.
- Data-repair lesson: Windows PowerShell JSON serialization replaced some Unicode group-name characters during a temporary diagnostic write. The real in-app adapter sync restored the names. PowerShell diagnostics must remain read-only for provider text; application code owns persistence.

## Next Steps

1. Complete Cloudflare account operations: enable auto-renewal and phishing-resistant MFA, store recovery codes, add a second recovery administrator, and record billing/renewal/recovery ownership.
2. Local configuration, baseline reset proof, and Team foundation are complete. Restart only `popapost-local` as needed; never use the pilot project as the first target for new migrations. Follow `docs/LOCAL_DEVELOPMENT.md`.
3. Implement Step 7C locally: multiple owner-managed connections, versioned policy acceptance, sanitized WAHA lifecycle APIs, immutable per-post sender selection, and authorization/privacy tests. The owner has a dedicated test number/group available when the pairing screen is ready.
4. Before HTTPS pairing, provision one cost-appropriate Docker-capable staging host, create the proxied `staging.popapost.com` DNS record, and deploy with dispatch disabled and separate Supabase data/secrets/volumes.
5. Keep `app.popapost.com` without a DNS record until a production origin passes the staging gates.
6. Implement Step 7D-7E: explicit group approval, then readiness/holds/cancellation/owner alerts.
7. Complete fake-WAHA and dedicated staging-number proofs, including restart/reboot no-resend and privacy/deletion gates.
8. Enable the first production beta send only after every Step 7 shipping gate and the updated deployment/operations runbooks pass.

## Key Decisions — Do Not Re-ask

- Product name: PopaPost.
- Domain provider: Cloudflare Registrar and Cloudflare DNS for `popapost.com`;
	domain purchase and DNSSEC are complete. `staging.popapost.com` is allocated
	to staging and `app.popapost.com` to production; DNS records wait for real
	origins.
- Collaboration scope: owner-managed administrators with separate accounts.
  Team invitations/removal and publishing privileges are locally verified; the
  migration is not yet hosted. Owners retain account/connection management.
  General configurable roles and organization switching remain deferred.
- MVP: WhatsApp group scheduling only.
- Framework: Next.js App Router.
- Monorepo: Turborepo with pnpm.
- Backend: Supabase Auth, Postgres, private Storage, RLS, Cron, and Edge Functions.
- Tenancy: `org_id` on all tenant data with RLS from day one.
- WhatsApp: self-hosted WAHA using GOWS; browser never calls WAHA directly.
- Architecture: thin server actions/adapters; shared domain invariants in packages; idempotent delivery processing.
- UI: shadcn/ui conventions, Tailwind semantic tokens, Verdant primary, warm neutrals, flat bordered cards, responsive and accessible states.
