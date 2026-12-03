# Step 7 - Self-Service WhatsApp And Connection Safety Plan

> Scope update, November 23, 2026: the owner now requires adding/removing
> administrators for the Masjid cloud release. Read
> [the current scope](MASJID_KHADIJAH_CLOUD_RELEASE.md), which supersedes this
> document's owner-only launch restriction and deferred Team/invitations decision.
> Keep the connection, privacy, holds, recovery, and no-resend requirements below.
> The subsequent multi-number request also supersedes the one-number-per-org
> limit. Each schedule must retain its chosen sender; defaults/replacements must
> not silently reroute it. See the current scope and hosting/cost research.

> Status: Approved for implementation after the July 29 pilot
> Decision date: July 29, 2026
> Governing guidance: `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`
> Priority: Fastest safe path to a hosted MVP

## Goal

Allow an organization owner to connect an organization-owned WhatsApp Business
number inside PopaPost, explicitly fetch and approve publishing groups, and
schedule safely through connection outages. The owner is the only supported
operator per organization for the MVP. The first production beta send is
blocked until this complete safety slice passes staging.

## Fixed MVP Scope

- One PopaPost-managed private WAHA instance with one opaque session per
  organization.
- QR pairing as primary authentication and phone-number pairing code as an
  explicit fallback.
- Exactly one supported owner/operator account per organization and one
  organization per user.
- Explicit Fetch groups followed by separate publishing-group approval.
- Thirty-minute connection monitoring, mandatory pre-dispatch readiness checks,
  and authorized manual refresh.
- Destination-level holds for confirmed group access failures and post-level
  holds for connection outages.
- Race-safe Send now, Reschedule, and Cancel recovery actions.
- Minimal Resend outage, held-post, and recovery notifications.

## Explicitly Deferred

- Team management, invitations, backup admins, members, configurable roles, and
  the five-group capability model.
- Multiple organizations per user and organization switching.
- Ownership transfer, user groups, bulk invitations, and custom role creation.
- Multiple WhatsApp numbers per organization.
- Dedicated WAHA containers per organization.
- Incoming WhatsApp inbox, messages, contacts, and participant storage.
- Forms, payments, Stripe Connect, social adapters, and their permissions.
- Recipient/device delivery claims beyond provider acceptance.

## Connection And Privacy Model

Persist only:

- `org_id`;
- an opaque random WAHA session reference;
- a non-sensitive organization-defined connection label;
- normalized connection state and transition timestamps;
- consecutive check failures and last successful check/group fetch;
- versioned policy acceptance user and timestamp;
- deletion tombstone and safe operational classifications.

Do not persist or log:

- full or partial phone numbers;
- stable phone-number fingerprints;
- WAHA account IDs, profile names, or profile images;
- QR payloads, pairing codes, entered phone numbers, or API keys;
- incoming messages, chats, contacts, or participant lists;
- unapproved group identifiers or metadata after discovery expires.

WAHA retains only encrypted session authentication. Permanent disconnect removes
the live session immediately. Encrypted disaster-recovery backups may retain it
for at most seven days, and a tombstone prevents restoration.

## Required Policy Warning

Before initial pairing, the owner accepts the full policy version and confirms:

1. The number and phone are organization-owned and the organization authorizes
   the connection.
2. PopaPost uses an unofficial linked-device integration rather than Meta's
   official API.
3. WhatsApp can restrict, disconnect, or ban the account.
4. Publishing is limited to expected, low-volume messages in groups where the
   organization has permission.
5. Fetch groups temporarily displays account-visible group metadata; only
   approved groups are retained.
6. PopaPost does not retain incoming conversations for the MVP.
7. The organization provides an automation notice and feedback/opt-out route to
   participants.
8. Replacing or disconnecting the number pauses delivery and never releases held
   work automatically.
9. Live session deletion is immediate while encrypted backups expire within
   seven days and cannot restore a tombstoned session.

## Owner-Only Authorization Model

- The organization owner is the only supported operator for the MVP.
- Only the owner may pair or replace a sender, Fetch groups, approve or remove
  destinations, refresh connection health, release or cancel outage-held work,
  log out, or permanently disconnect.
- Existing `owner`, `admin`, and `member` database values remain for migration
  compatibility, but the MVP exposes no Team page, invitation flow, or supported
  path that creates or promotes a non-owner membership.
- New connection, group-approval, hold, and recovery reads and mutations must
  enforce owner membership at the database and server boundaries. UI hiding is
  not authorization.
- Incident notifications go only to the owner.
- Multi-user authorization will be introduced later through forward-only
  migrations and centralized capability helpers rather than expanding direct
  role checks throughout the application.

## Group Discovery Contract

1. Reaching `WORKING` does not fetch groups.
2. An authorized user explicitly chooses Fetch groups after reading a privacy
   notice.
3. The server returns display names, participant counts when available, and
   short-lived opaque candidate tokens. The browser never receives JIDs.
4. Only explicitly approved candidates become persisted channels.
5. Unapproved candidates expire on completion, abandonment, or timeout.
6. Discovery never selects a group and never sends a message.

If a later fetch omits an approved group, keep it active and show a non-blocking
verification warning. Discovery absence is not authoritative. A definitive
membership/posting-permission failure marks only that destination Unavailable,
blocks new scheduling to it, and holds only affected destinations. Other valid
destinations continue; submitted or ambiguous outcomes remain untouched.

## Connection Monitoring And Holds

- Check active sessions every 30 minutes.
- Mark an outage after two consecutive non-`WORKING` checks.
- Persist and notify only meaningful state transitions.
- Check readiness again immediately before claiming/dispatching due work.
- Permit authorized manual refresh from Settings.
- Allow operators to prepare and edit future posts while disconnected.
- Any post becoming due during disconnection enters explicit review and never
  auto-sends after recovery.

Owner recovery actions are database-fenced and idempotent:

- **Send now** after a fresh readiness check;
- **Reschedule** to a future organization-local time;
- **Cancel** while preserving post, destinations, media, and audit history.

Cancellation locks the same parent post as editing/materialization and rejects
once any delivery exists. The owner may cancel any eligible post.

## Notifications

Use Resend for outage, held-post, and recovery alerts. The organization owner is
the sole MVP recipient.

Email contains only:

- organization name;
- incident type;
- affected post/destination counts;
- timestamp and organization timezone;
- a secure PopaPost link.

Email excludes titles, captions, group names, phone/account details, session
references, provider identifiers, and provider errors. Email failure never
changes connection or delivery state.

## Sender Replacement And Disconnect

Replacing the sender pauses all WhatsApp delivery, marks approved groups Needs
reapproval, and holds schedules. The owner must Fetch groups and explicitly
rematch destinations; names are never automatic identities.

Permanent disconnect:

1. pauses delivery and safely holds pending destinations;
2. logs out and deletes the live WAHA session;
3. tombstones the session against backup restoration;
4. marks approved groups unavailable;
5. clears active routing identifiers after pending work is held;
6. preserves posts, media, display labels, statuses, audit history, and all
   submitted/ambiguous no-resend evidence.

## Implementation Order

### 7A - Baseline And Private Staging

- Create a dedicated Supabase `sb_secret_...` worker key, disable the surfaced
  legacy `service_role` key, and keep elevated credentials worker-only.
- Commit, tag, and push the reviewed Step 6/post-pilot baseline.
- Register the organization-owned domain and allocate separate staging and
  production hostnames without creating dangling DNS records.
- Before 7C, initialize local Supabase configuration and prove the complete
  migration chain in an isolated local database. Never test new authorization
  migrations against pilot data first.
- To control early cost, hosted staging may wait until the local 7C schema and
  adapter tests pass. Before HTTPS pairing begins, deploy isolated staging with
  separate Supabase data, secrets, volumes, and dispatch disabled.

### 7B - Team And Permission Foundation (Locally Verified November 23)

- `/dashboard/team` provides owner-created, verified-email-bound, expiring
  administrator invitations, revocation, and access removal. `/invite` supports
  separate sign-in/signup and explicit acceptance. Links are manually shared;
  only hashes are stored. No email service is required for invitation delivery.
- Publishing authorization is centralized in core and database helpers. Owners
  manage team/connections/groups; administrators publish using approved groups.
  Membership DML is RPC-only. Removed users lose access with existing JWTs;
  accepted-link replay does not restore it. Scheduled posts remain auditable.
- All 18 migrations, SQL denial/replay/media cases, desktop/mobile journeys,
  keyboard behavior, and concurrent accept/revoke checks pass locally. See
  `docs/PROGRESS.md` and `docs/LOCAL_DEVELOPMENT.md`. This is not a hosted rollout.
- General configurable roles, ownership transfer, and organization switching
  remain deferred. Historical owner-only sections above are superseded by the
  current release scope and this implementation checkpoint.

### 7C - Self-Service WhatsApp Connection

- Add organization connection/session records and versioned policy acceptance.
- Extend the WAHA adapter for session lifecycle, QR, pairing code, and sanitized
  status normalization.
- Add Settings/Connections UI and opaque session routing.
- Replace global `WAHA_SESSION=default` assumptions.

### 7D - Privacy-Minimizing Group Approval

- Replace permanent full-inventory sync with short-lived candidate sessions.
- Persist only explicitly approved groups; purge unapproved identifiers and
  display metadata when the short-lived discovery session ends or expires.

### 7E - Readiness, Holds, Cancellation, And Alerts

- Add 30-minute monitoring and immediate pre-dispatch readiness checks.
- Add outage/destination hold states and database-fenced recovery actions.
- Add race-safe cancellation and minimal Resend outbox delivery.

### 7F - End-To-End Staging Proof

- Run full tests and fake-WAHA lifecycle scenarios.
- Pair a dedicated staging test number and explicitly approve consenting groups.
- Prove disconnect-before-due hold, recovery without auto-send, destination-only
  failure isolation, restart/reboot no-resend, owner-only authorization,
  deletion tombstones, and seven-day backup expiry procedure.

## Shipping Gate

No production beta send occurs until:

- owner-only connection, group-approval, hold, recovery, and disconnect actions
  are enforced at database/server boundaries;
- self-service pairing and explicit group approval work over HTTPS;
- no phone/account identity or unapproved group inventory is retained;
- disconnected due work is held and never auto-released;
- cancellation and recovery actions are race-safe and authorized;
- notifications contain only approved minimal fields;
- one worker survives restart/reboot without resending submitted or ambiguous
  work;
- operations and privacy notices match actual deletion/backup behavior.

## Accepted Owner-Only Technical Debt

- Existing `admin` and `member` role values and broad historical role helpers
  remain in the schema and shipped code for compatibility. The MVP creates no
  supported non-owner accounts and new connection features must not depend on
  those broad helpers.
- A later multi-user release requires forward-only capability storage, owner
  backfill, centralized authorization helpers, delegation-safe RLS/RPCs,
  invitation security, capability-derived alert recipients, and replacement of
  distributed direct role checks.
- Until that migration ships, every organization has a single-person operations
  dependency: only its owner can receive incident alerts or recover held work.
- Manual database insertion or promotion of an admin/member is unsupported and
  must not be used as an operational workaround.
- Exit trigger: reopen 7B before onboarding any organization that requires a
  second operator, shared recovery responsibility, or delegated administration.
