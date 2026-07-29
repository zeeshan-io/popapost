# Step 7 - Self-Service WhatsApp And Connection Safety Plan

> Status: Approved for implementation after the July 29 pilot
> Decision date: July 29, 2026
> Governing guidance: `DESIGN.md`, `/ui-development`, `/backend-development`, `/supabase`
> Priority: Fastest safe path to a hosted MVP

## Goal

Allow an organization owner to connect an organization-owned WhatsApp Business
number inside PopaPost, explicitly fetch and approve publishing groups, delegate
bounded permissions, and schedule safely through connection outages. The first
production beta send is blocked until this complete safety slice passes staging.

## Fixed MVP Scope

- One PopaPost-managed private WAHA instance with one opaque session per
  organization.
- QR pairing as primary authentication and phone-number pairing code as an
  explicit fallback.
- Multiple admins and members, one organization per user, and one-at-a-time
  copyable invitation links.
- Five permission groups: Content, Channels, WhatsApp connection, Team, and
  Settings.
- Explicit Fetch groups followed by separate publishing-group approval.
- Thirty-minute connection monitoring, mandatory pre-dispatch readiness checks,
  and authorized manual refresh.
- Destination-level holds for confirmed group access failures and post-level
  holds for connection outages.
- Race-safe Send now, Reschedule, and Cancel recovery actions.
- Minimal Resend outage, held-post, and recovery notifications.

## Explicitly Deferred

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

A delegated user with WhatsApp connection permission confirms a shorter
operational warning on every pairing or replacement attempt.

## Permission Model

Owner permissions are immutable and include all five groups.

- **Admin preset:** all five permission groups.
- **Member preset:** Content only.
- Presets can be customized per non-owner membership.
- A delegated Team admin can manage only non-owners whose complete permissions
  are a subset of their own.
- Delegated admins cannot edit themselves, modify the owner, grant Owner, grant
  permissions they lack, or manage a more privileged user.
- Capability removal applies immediately to reads, mutations, and future alerts.

### Permission Groups

- **Content:** create/schedule posts; view organization Posts and Schedule;
  manage all posts for owners/admins. Members edit or cancel only their own work
  before delivery exists.
- **Channels:** approve or remove persisted publishing destinations.
- **WhatsApp connection:** view health, perform initial pairing, Fetch groups,
  manually refresh, and request recovery.
- **Team:** create one-at-a-time invitation links and manage eligible non-owner
  memberships and permission groups.
- **Settings:** update non-destructive organization settings.

Replacing the sender, logging out, permanently disconnecting, and changing
owner-level settings remain owner-only.

## Invitation Contract

- Links expire after seven days and are single-use.
- Persist only a token hash, organization, normalized invited email, role,
  permission groups, creator, expiry, and terminal state.
- Resend/revoke/accept atomically invalidates the prior token.
- The raw link is shown only at creation for the inviter to copy and share
  through a trusted channel.
- The link does not authenticate. Acceptance requires a signed-in, confirmed
  Supabase user whose normalized email exactly matches the invitation.
- Reject users who already belong to another organization without revealing its
  identity or changing either membership.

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

Owner/admin recovery actions are database-fenced and idempotent:

- **Send now** after a fresh readiness check;
- **Reschedule** to a future organization-local time;
- **Cancel** while preserving post, destinations, media, and audit history.

Cancellation locks the same parent post as editing/materialization and rejects
once any delivery exists. Members may cancel their own eligible posts; owners
and admins with Content may cancel any eligible post.

## Notifications

Use Resend for outage, held-post, and recovery alerts. Recipients are resolved
from current authorization: the owner plus every active user with WhatsApp
connection permission. Permission revocation stops future alerts and cancels
unsent queued notifications.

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
- Deploy isolated staging with separate Supabase data, secrets, volumes, and
  dispatch disabled.

### 7B - Team And Permission Foundation

- Add stable capability keys, presets, membership capability storage, helper
  functions, and RLS/RPC authorization.
- Add copyable invitation generation/acceptance and Team UI.
- Prove delegation ceilings, token replay protection, email matching, and
  one-organization membership.

### 7C - Self-Service WhatsApp Connection

- Add organization connection/session records and versioned policy acceptance.
- Extend the WAHA adapter for session lifecycle, QR, pairing code, and sanitized
  status normalization.
- Add Settings/Connections UI and opaque session routing.
- Replace global `WAHA_SESSION=default` assumptions.

### 7D - Privacy-Minimizing Group Approval

- Replace permanent full-inventory sync with short-lived candidate sessions.
- Persist only explicitly approved groups and preserve current selected-group
  privacy for ordinary members.

### 7E - Readiness, Holds, Cancellation, And Alerts

- Add 30-minute monitoring and immediate pre-dispatch readiness checks.
- Add outage/destination hold states and database-fenced recovery actions.
- Add race-safe cancellation and minimal Resend outbox delivery.

### 7F - End-To-End Staging Proof

- Run full tests and fake-WAHA lifecycle scenarios.
- Pair a dedicated staging test number and explicitly approve consenting groups.
- Prove disconnect-before-due hold, recovery without auto-send, destination-only
  failure isolation, restart/reboot no-resend, invitation security, permission
  revocation, deletion tombstones, and seven-day backup expiry procedure.

## Shipping Gate

No production beta send occurs until:

- all five permission groups are enforced at database/server boundaries;
- self-service pairing and explicit group approval work over HTTPS;
- no phone/account identity or unapproved group inventory is retained;
- disconnected due work is held and never auto-released;
- cancellation and recovery actions are race-safe and authorized;
- notifications contain only approved minimal fields;
- one worker survives restart/reboot without resending submitted or ambiguous
  work;
- operations and privacy notices match actual deletion/backup behavior.
