# Engineering Research Report: Scheduled Messaging to Existing WhatsApp Groups

**Research date:** July 17, 2026
**Scope:** Scheduling messages into long-established WhatsApp groups without recreating or migrating those groups.

---

## Original request and context

The original request was an engineering investigation, not an implementation task. It asked whether a system could automatically publish scheduled content into **long-existing WhatsApp groups that were created manually**, without recreating or migrating those groups. In particular, it asked whether WAHA could discover and send to groups that WAHA itself did not create.

The investigation also needed to establish:

- how existing groups are identified and discovered;
- whether the linked account must already be a member or administrator;
- support for images, captions, formatted text, and mentions;
- where scheduling must live;
- account requirements, security, reliability, and ban risk;
- whether Meta's official API, Twilio, or another mature alternative is a better fit;
- a defensible architecture for community organizations and similar operators.

The product direction was subsequently clarified as:

> The system is not fundamentally a "WhatsApp bot." It is a controlled publishing system with WhatsApp as one delivery channel.

Future delivery adapters may include Instagram, Facebook, and YouTube. The immediate proof is deliberately narrower: send one picture with one description to one pre-existing WhatsApp group from a terminal-based workflow.

---
## 1. Executive conclusion

### WAHA can send messages to existing WhatsApp groups

It is not limited to groups created through WAHA.

WAHA links an existing WhatsApp account as a companion device. Once authenticated, it can:

1. Retrieve groups visible to that account.
2. Obtain each group’s WhatsApp identifier.
3. Send text or media to the group using that identifier.
4. Monitor group, session, message, and delivery events.

The important condition is:

> The connected WhatsApp account must already belong to the existing group and must currently have permission to send messages there.

If a group is configured so that only administrators can post, the connected account must be a group administrator.

### Recommended solution

For the stated use case, the best initial solution is:

> **Self-hosted WAHA using the `WEBJS` engine, behind an application-owned scheduling and audit service.**

Reasons:

- Directly supports existing groups.
- Provides a documented REST API instead of requiring a custom WhatsApp protocol integration.
- Includes group discovery, sessions, media, mentions, webhooks, and delivery acknowledgments.
- Has straightforward Docker deployment.
- Is Apache-2.0 licensed and, since WAHA 2026.6.1, all features are available in the open-source distribution.
- Was under active development at the time of research.
- Allows the WhatsApp implementation to be isolated behind an adapter so another provider can replace it later.

### Critical qualification

WAHA is **not an official Meta API**. It uses WhatsApp’s linked-device mechanisms through community-maintained engines. No unofficial implementation can eliminate the possibility of:

- account restrictions or bans;
- breaking changes after WhatsApp Web updates;
- session invalidation;
- intermittent incompatibilities;
- violations of WhatsApp’s terms concerning unofficial clients or automation.

The low-volume, member-requested, community-reminder use case is behaviorally much safer than unsolicited direct-message marketing, but it is **not risk-free**.

### Why the official Meta API is not the answer

Meta now has an official Groups API, but it does **not** solve this problem:

- It is restricted to businesses with an **Official Business Account**.
- Its groups are created through the Groups API.
- Participants join through an API-generated invitation flow.
- Groups have a maximum of **8 participants**.
- It does not import or control pre-existing consumer or WhatsApp Business app groups.
- It is unavailable for WhatsApp Business app phone numbers and certain coexistence arrangements.

Therefore, Meta, Twilio, and conventional Business Solution Providers cannot be recommended for these existing community groups.

---

# 2. Refined problem definition

The system is not fundamentally a “WhatsApp bot.” It is a controlled publishing system with WhatsApp as one delivery channel.

The actual requirement is:

> Authorized organization staff create one-time or recurring publications, assign them to one or more existing WhatsApp groups, and have the system send each publication at the correct local time with a verifiable audit trail.

## Core functional requirements

1. Connect one or more existing WhatsApp accounts.
2. Discover groups already associated with each connected account.
3. Allow an administrator to select and approve destination groups.
4. Schedule one-time and recurring messages.
5. Support text, formatting, images, documents, video, and optional mentions.
6. Record whether each delivery was:
   - scheduled;
   - claimed by a worker;
   - submitted to WAHA;
   - accepted by WhatsApp’s server;
   - delivered where observable;
   - failed;
   - canceled or skipped.
7. Prevent accidental duplicate messages.
8. Detect disconnected sessions and insufficient group permissions.
9. Allow messages to be reviewed, edited, canceled, and tested before publication.
10. Preserve an immutable audit history.

## Explicit non-goals for the first release

- Creating or recreating groups.
- Adding or removing group members.
- Reading or indexing private group conversations.
- Responding automatically to members.
- Marketing automation.
- Bulk direct messages.
- AI-generated autonomous posting.
- Replacing WhatsApp group administration.

These boundaries reduce privacy, operational, and account-safety risks.

---

# 3. WAHA research findings

Primary references:

- [WAHA Groups](https://waha.devlike.pro/docs/how-to/groups/)
- [WAHA Send Messages](https://waha.devlike.pro/docs/how-to/send-messages/)
- [WAHA Sessions](https://waha.devlike.pro/docs/how-to/sessions/)
- [WAHA Events](https://waha.devlike.pro/docs/how-to/events/)
- [WAHA Engines](https://waha.devlike.pro/docs/how-to/engines/)
- [WAHA Security](https://waha.devlike.pro/docs/how-to/security/)
- [WAHA Blocking Guidance](https://waha.devlike.pro/docs/overview/%EF%B8%8F-how-to-avoid-blocking/)
- [WAHA repository](https://github.com/devlikeapro/waha)

## 3.1 Can WAHA send to groups that already exist?

**Yes.**

WAHA exposes:

- `GET /api/{session}/groups` to list groups associated with a session.
- `GET /api/{session}/groups/{groupId}` to retrieve a group.
- `POST /api/sendText` and media endpoints that accept a group identifier as `chatId`.

Creation through `POST /api/{session}/groups` is only one optional capability. It is not a prerequisite for sending.

The existing group can have been:

- created manually years ago;
- created by another group administrator;
- created before WAHA was installed;
- joined normally in the mobile app.

## 3.2 How does WAHA identify groups?

Group chat IDs use the form:

`<opaque-number>@g.us`

Example:

`<example-group-id>@g.us`

The numeric portion should be treated as an opaque identifier. It is not a phone number and should never be constructed from the group name.

The application should store at least:

- WAHA session ID;
- group ID;
- group subject/name;
- connected account ID;
- active/removed status;
- member role;
- last successful synchronization time.

Use the tuple `(session_id, group_id)` as the external identity. Do not rely on the subject because:

- names are not unique;
- names can change;
- different organizations may use identical names.

## 3.3 Must the connected account already be a member?

**Yes, for an existing private group.**

WAHA operates with the permissions of the connected WhatsApp account. It cannot send as an external service identity into an arbitrary private group.

The account must either:

- already be a participant;
- be added by an administrator; or
- join using a valid invite link.

Additional permission rule:

- If all participants may post, ordinary membership is sufficient.
- If only administrators may post, the connected account must be an administrator.
- If the account leaves or is removed, delivery will fail.

## 3.4 Can group IDs be discovered automatically?

**Yes.**

Recommended discovery mechanisms:

1. **Initial and manual synchronization**
   - `GET /api/{session}/groups`
   - Supports pagination, sorting, and excluding participants for lighter responses.

2. **Incoming-message discovery**
   - Group message events contain a group address ending in `@g.us`.

3. **Lifecycle events**
   - `group.v2.join`
   - `group.v2.leave`
   - `group.v2.update`
   - `group.v2.participants`

WAHA also has `POST /api/{session}/groups/refresh`, but its documentation warns not to call it frequently because it may trigger `rate-overlimit`.

A normal group listing should be the default. Forced refresh should be an administrator-only recovery operation.

## 3.5 Restrictions affecting group sends

A send can fail when:

- the session is not in `WORKING` state;
- the account is no longer a member;
- the group is read-only for non-administrators;
- the account has been removed or restricted;
- the group ID is stale or malformed;
- media has an unsupported encoding or size;
- WhatsApp Web changes before the selected engine is updated;
- WAHA receives a rate-limit or protocol error;
- the linked device is invalidated;
- WhatsApp restricts the number.

Group-management operations also require corresponding administrative privileges, although those operations are unnecessary for this product.

## 3.6 Can scheduled jobs use only a group ID?

At send time, the essential routing fields are:

- `session`
- `chatId`
- content

For example, a group destination is supplied as `chatId: "<id>@g.us"`.

However, WAHA does **not** provide the business scheduling system required here. Repository and documentation searches found no native general-purpose delayed-message scheduler.

The application must own:

- time zones;
- recurrence rules;
- daylight-saving behavior;
- delayed jobs;
- retries;
- cancellation;
- approval;
- audit history;
- deduplication.

## 3.7 Media support

WAHA supports:

- images;
- videos;
- files/documents;
- voice messages;
- contact cards;
- locations;
- polls;
- event messages;
- stickers and other capabilities depending on engine/version.

Media can generally be provided as:

- Base64 data; or
- a URL that WAHA can fetch.

Important media constraints include:

- Images work most reliably as JPEG.
- Voice messages require Opus audio in an OGG container; WAHA provides conversion options.
- Videos require compatible MP4/H.264 encoding.
- Video support with `WEBJS` requires the Chrome-oriented WAHA image.
- Interactive lists and buttons are fragile or deprecated and should not be relied upon.

For scheduled posts, the application should store media in private object storage and generate short-lived URLs when a job executes.

## 3.8 Formatted text

WhatsApp’s native inline formatting can be sent as ordinary text, including common syntax for:

- bold;
- italics;
- strikethrough;
- monospace;
- block quotes;
- lists.

This is interpreted by WhatsApp clients rather than rendered by WAHA itself.

The editor should provide a preview based on WhatsApp’s formatting rules but store the canonical plain-text syntax. HTML should not be accepted as the message format.

## 3.9 Mentions

WAHA supports mentions through the `mentions` field on `POST /api/sendText`.

For an individual mention:

- the visible text includes the number prefixed by `@`;
- the same participant is included in `mentions` using a WhatsApp contact ID.

WAHA also documents:

`"mentions": ["all"]`

for mentioning all group participants.

Recommendations:

- Disable mention-all by default.
- Require an elevated permission and explicit confirmation.
- Validate that mentioned participants still belong to the group.
- Avoid using mentions for routine reminders because they produce stronger notifications and can be perceived as intrusive.
- Verify mention behavior against the selected WAHA engine before production.

## 3.10 Does WAHA require WhatsApp Business?

**No.**

WAHA can link:

- a regular WhatsApp account; or
- a WhatsApp Business app account.

It does not require:

- a Meta Business Manager account;
- a WhatsApp Business Account on the Cloud API;
- business verification;
- template approval.

A dedicated WhatsApp Business app number is still operationally preferable because it separates organizational communications from a volunteer’s personal account.

## 3.11 Official API or web automation?

WAHA is unofficial and supports several community engines:

| Engine | Connection model | Notes |
|---|---|---|
| `WEBJS` | Real Chrome/Chromium browser controlled through Puppeteer | WAHA default; closest behavior to an ordinary WhatsApp Web linked device |
| `WPP` | Browser and WhatsApp Web | Alternative browser engine |
| `NOWEB` | Direct WebSocket protocol through a Node.js/TypeScript library | Lower CPU/RAM; based around the Baileys ecosystem |
| `GOWS` | Direct WebSocket protocol through a Go library | Newer-generation engine; lower resource use |

WAHA is therefore an abstraction layer over unofficial WhatsApp Web implementations. It is not a wrapper for Meta’s Cloud API.

## 3.12 Account-ban risk

The risk is real and cannot be designed away.

WAHA’s own documentation advises:

- avoiding unsolicited messages;
- avoiding bulk sends;
- limiting message frequency;
- avoiding behavior that causes user reports;
- sending relevant content;
- acting within WhatsApp policies.

The strongest risk signals are generally:

- messaging strangers;
- large direct-message campaigns;
- new or recently recycled numbers;
- identical messages at high frequency;
- many recipients blocking or reporting the account;
- continuous 24/7 automation;
- aggressive group creation or membership changes.

This project’s pattern is safer because:

- recipients joined the groups;
- messages are posted to shared groups instead of initiating many direct conversations;
- volume is low;
- content is expected;
- schedules resemble ordinary administrator activity.

Nevertheless, membership in a group is not automatically equivalent to consent for unlimited automated notifications. Organizations should publish an automation notice and provide a clear feedback or opt-out mechanism, even if group membership itself is manually controlled.

## 3.13 Other WAHA limitations

1. **No delivery exactly-once guarantee**
   A timeout can occur after WhatsApp accepted a message but before the application received the result. Retrying blindly could duplicate it.

2. **Engine responses may differ**
   WAHA explicitly warns that API responses and webhook payloads can differ significantly between engines.

3. **Session lifecycle must be managed**
   States include `STOPPED`, `STARTING`, `SCAN_QR_CODE`, passkey states, `WORKING`, and `FAILED`.

4. **Re-authentication may be necessary**
   Users can unlink the device, WhatsApp can invalidate it, or phone-side changes can require pairing again.

5. **Group synchronization is eventually consistent**
   Names, participants, and permissions can change outside the application.

6. **WhatsApp changes are outside WAHA’s control**
   A working feature can break after WhatsApp Web updates.

7. **Browser resource cost**
   WAHA recommends approximately 2 CPU and 4 GB RAM even for a small deployment. The exact requirement depends on engine and session count.

8. **Some rich message types are fragile**
   Lists and buttons should not be core product dependencies.

9. **Security is the operator’s responsibility**
   WAHA explicitly advises against exposing its API directly to public networks.

10. **Open-source support is not an SLA**
    As of the research date, the repository had roughly 7,000 stars, 1,600 forks, frequent releases, and an Apache-2.0 license, but production support remains community-driven unless separately arranged.

---

# 4. Alternative solutions

## 4.1 Comparison summary

Scores are relative to this use case, not universal product ratings.

| Solution | Existing legacy groups | Scheduling | Operational model | Maintenance burden | Ban/ToS risk | Open source | Fit |
|---|---:|---:|---|---:|---:|---:|---:|
| **WAHA** | Yes | External | Self-hosted REST API | Medium | Medium/high | Yes, Apache-2.0 | **Best** |
| **whatsapp-web.js** | Yes | External | Browser library | High | Medium/high | Yes, Apache-2.0 | Strong library, more work |
| **Baileys** | Yes | External | WebSocket library | High | High | Yes, MIT | Powerful but too low-level |
| **WPPConnect Server** | Yes | External | Browser REST server | Medium | Medium/high | Yes | Strong runner-up |
| **Evolution API** | Yes through Baileys | External queue/app | Full integration platform | High | High on Baileys | Source available/open | Overbuilt for this scope |
| **OpenWA** | Yes | External/plugin | Browser API/runtime | Medium/high | Medium/high | Restricted ethical license | Capable, less clean licensing |
| **Venom** | Yes | External | Browser library | High | Medium/high | Yes, Apache-2.0 | Newly rewritten; wait for maturity |
| **GREEN-API** | Yes | External | Hosted unofficial API | Low | High | No | Managed alternative |
| **UltraMsg** | Yes | External | Hosted unofficial API | Low | High | No | Easy but proprietary |
| **Meta Groups API** | No legacy import | External | Official Cloud API | Low/medium | Low | No | Does not solve requirement |
| **Twilio WhatsApp** | No legacy consumer groups | External/Twilio features | Official BSP | Low | Low | No | Does not solve requirement |

“Medium/high” risk does not mean a particular account will be banned. It means the channel is unofficial and carries unavoidable enforcement and compatibility exposure.

---

## 4.2 whatsapp-web.js

References:

- [whatsapp-web.js repository](https://github.com/wwebjs/whatsapp-web.js)
- [whatsapp-web.js documentation](https://docs.wwebjs.dev/)
- [whatsapp-web.js guide](https://wwebjs.dev/guide/)

Current findings:

- Browser-based using Puppeteer and WhatsApp Web internals.
- Supports existing chats and groups through `getChats()`.
- Supports group messages, media, replies, participants, mentions, and group settings.
- Supports local and remote session persistence strategies.
- No general scheduled-send service.
- Apache-2.0 licensed.
- Approximately 22,000 stars and 5,000 forks at research time.
- Its own disclaimer states that WhatsApp does not allow bots or unofficial clients and that blocking cannot be ruled out.

**Assessment:** A very strong underlying library, but adopting it directly means building the REST boundary, session manager, process supervision, standardized webhooks, and operational controls that WAHA already supplies. WAHA’s `WEBJS` engine is conceptually in this family and provides a more useful product boundary.

---

## 4.3 Baileys

References:

- [Baileys repository](https://github.com/WhiskeySockets/Baileys)
- [Baileys documentation](https://baileys.wiki/)

Current findings:

- TypeScript library communicating directly with the WhatsApp Web protocol over WebSockets.
- Supports existing group metadata and group messaging.
- Supports media, mentions, participants, and group operations.
- No built-in scheduler or application server.
- MIT licensed.
- Approximately 10,000 stars and 3,000 forks.
- Version 7 remained on release candidates during the research snapshot, with documented breaking changes.
- Maintainers expressly discourage spam, bulk, and automated messaging.

**Assessment:** Excellent for teams that need protocol-level control. It creates unnecessary maintenance for this project. WAHA’s `NOWEB` engine already provides a higher-level interface around this class of integration.

---

## 4.4 WPPConnect Server

Reference:

- [WPPConnect Server](https://github.com/wppconnect-team/wppconnect-server)

Current findings:

- Ready-made REST server using browser-based WhatsApp integration.
- Supports multiple sessions, messages, media, contacts, groups, invite joining, webhooks, Socket.IO, storage options, and S3.
- Docker is available, although operational configuration is more involved than WAHA.
- Active project with team/community channels.
- No compelling native publication scheduler was verified; application scheduling is still required.
- Roughly 1,000 stars for the server and a larger surrounding project ecosystem.

**Assessment:** Best direct alternative to WAHA. It should be the fallback candidate in an adapter-based architecture. WAHA is preferred because its current API, engine choices, documentation, security scopes, and deployment story are better aligned with a small standalone scheduling product.

---

## 4.5 Evolution API

Reference:

- [Evolution API](https://github.com/evolution-foundation/evolution-api)

Current findings:

- Supports both Baileys-based WhatsApp Web and Meta Cloud API integrations.
- Includes PostgreSQL/MySQL, Redis, queues, webhooks, Socket.IO, object storage, chatbots, and CRM integrations.
- Supports groups through its unofficial provider.
- Approximately 9,000 stars and 6,900 forks.
- Latest researched release was 2.3.7 from December 2025.
- Uses Apache-2.0 with additional brand and notification conditions.
- Requires more infrastructure and exposes a substantially larger attack and maintenance surface.

**Assessment:** A capable platform but excessive for a narrow scheduler. Its Cloud API option still cannot make Meta’s official API operate old consumer groups, while its Baileys mode retains unofficial-client risk.

---

## 4.6 OpenWA

Reference:

- [OpenWA](https://github.com/open-wa/wa-automate-nodejs)

Current findings:

- Browser-automation toolkit with an HTTP API, embedded runtime, plugins, webhooks, multi-session support, and extensive messaging capability.
- Stable production line remained 4.76.0; version 5 was an alpha rewrite at research time.
- Roughly 3,600 stars.
- Uses the Hippocratic/Do-No-Harm license rather than a standard OSI-permissive license.
- Explicitly unofficial and “use at your own risk.”

**Assessment:** Feature-rich but less attractive because of release-line transition and licensing. Standard Apache or MIT dependencies are preferable for a new organizational system.

---

## 4.7 Venom

Reference:

- [Venom](https://github.com/vynect/venom)

Current findings:

- Browser-based automation with text, media, mentions, group discovery, participant management, and session persistence.
- Version 6 was being rewritten from scratch in 2026, while the latest formal GitHub release shown was older.
- Approximately 6,600 stars.
- Apache-2.0 licensed.

**Assessment:** Potentially strong in the future, but a major rewrite should mature before being chosen for a reliability-sensitive scheduler.

---

## 4.8 GREEN-API and UltraMsg

References:

- [GREEN-API documentation](https://green-api.com/en/docs/)
- [GREEN-API group methods](https://green-api.com/en/docs/api/groups/)
- [UltraMsg documentation](https://docs.ultramsg.com/)

Both are hosted services that link an ordinary WhatsApp account and can generally:

- retrieve existing chats/groups;
- send text and media to group IDs;
- avoid local browser/session infrastructure.

However:

- they remain unofficial;
- account-ban risk is not removed;
- message and session data traverse third-party infrastructure;
- their APIs are proprietary;
- pricing and terms can change;
- switching providers requires integration work;
- reliability claims do not protect the WhatsApp account itself.

**Assessment:** Appropriate if the organization cannot operate Docker or monitor WAHA. GREEN-API is the more credible hosted fallback because of its broader group documentation and status visibility. Self-hosted WAHA is preferable for privacy, cost control, and portability.

---

## 4.9 Meta WhatsApp Business Platform Groups API

Reference:

- [Meta Groups API](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups)
- [Meta sending messages](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages)
- [Meta pricing](https://developers.facebook.com/docs/whatsapp/pricing)

As of July 2026, Meta officially supports `recipient_type: "group"` in the Cloud API. Nevertheless:

- eligibility requires an **Official Business Account**;
- groups are created programmatically through the Groups API;
- invitation links are used for participants to join;
- maximum participants: **8**;
- maximum API-created groups: 10,000 per business number;
- only one Cloud API business may belong to a group;
- interactive messages, calls, disappearing messages, view-once messages, editing, and deletion have limitations;
- groups are unavailable for WhatsApp Business app numbers and certain multi-solution configurations;
- pricing is per delivered template message where applicable.

Most importantly, the official API describes group IDs as identifiers for groups **made using the Groups API**. It provides no import or takeover process for legacy groups created in the consumer or Business app.

**Assessment:** Official and low-risk, but functionally unsuitable.

---

## 4.10 Twilio

References:

- [Twilio WhatsApp overview](https://www.twilio.com/docs/whatsapp/api)
- [Twilio notification templates](https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates)

Twilio provides the official WhatsApp Business Platform:

- WABA onboarding;
- explicit opt-in requirements;
- templates outside the 24-hour service window;
- media;
- status callbacks;
- managed infrastructure.

Twilio’s ordinary WhatsApp API addresses recipients by WhatsApp-enabled phone number, not by a legacy consumer-group ID. Any support it develops for Meta’s Groups API inherits Meta’s eligibility and API-created-group restrictions.

**Assessment:** Not suitable for existing groups. Twilio would be appropriate only if the product changed to one-to-one opted-in notifications or new official groups.

---

# 5. Recommended architecture

## 5.1 Architectural principle

Treat WAHA as an unreliable external transport—not as the system of record.

The application owns:

- users;
- organizations;
- group mappings;
- schedules;
- message contents;
- media metadata;
- execution state;
- retry policy;
- audit records.

WAHA owns only:

- WhatsApp authentication/session state;
- live connection to WhatsApp;
- group discovery;
- message submission;
- WhatsApp event ingestion.

## 5.2 Logical architecture

```mermaid
flowchart LR
    A["Administrator Browser"] --> B["Web Application"]
    B --> C["Application API"]
    C --> D["PostgreSQL"]
    C --> E["Private Object Storage"]
    C --> F["Job Queue"]
    G["Scheduler"] --> D
    G --> F
    F --> H["Delivery Worker"]
    H --> I["WhatsApp Provider Adapter"]
    I --> J["WAHA WEBJS"]
    J --> K["WhatsApp"]
    J --> L["Signed Webhooks"]
    L --> C
    C --> M["Audit and Monitoring"]
```

## 5.3 Recommended technologies

### Frontend

**Next.js with TypeScript**

Use it for:

- calendar/list schedule view;
- message composer;
- WhatsApp-format preview;
- destination group picker;
- approval workflow;
- delivery history;
- session health page;
- QR pairing interface;
- role administration.

A separate mobile application is unnecessary initially.

### Backend

**NestJS with TypeScript**

Reasons:

- natural fit with WAHA’s JSON API and webhook model;
- structured modules, validation, dependency injection, and background workers;
- clear provider-adapter abstraction;
- strong support for OpenAPI and authorization guards.

A modular monolith is preferable to microservices. The expected scale does not justify distributed service complexity.

Suggested modules:

- `Organizations`
- `Users`
- `Memberships`
- `WhatsAppConnections`
- `Groups`
- `Messages`
- `Schedules`
- `Deliveries`
- `Media`
- `Webhooks`
- `Audit`
- `Notifications`

### Database

**PostgreSQL**

Use PostgreSQL as the authoritative source for:

- tenants/organizations;
- users and roles;
- WhatsApp sessions;
- imported groups;
- message drafts and immutable content versions;
- recurrence definitions;
- materialized delivery occurrences;
- delivery attempts;
- provider events;
- audit history.

### Scheduler and job queue

For the initial scale:

**PostgreSQL-backed queue using `pg-boss`**

Advantages:

- avoids adding Redis;
- durable delayed jobs;
- transactions can coordinate data and job creation;
- adequate for tens or hundreds of organizations and ordinary weekly reminders.

Alternative:

- **BullMQ + Redis** if high throughput, separate queue scaling, or existing Redis expertise justifies another dependency.
- **Temporal** only if workflows become substantially more complex—multi-stage approvals, long-running pauses, cross-channel orchestration, or very large tenancy.

### Media storage

Use an S3-compatible private object store:

- Amazon S3;
- Azure Blob through an application abstraction; or
- MinIO for fully self-hosted deployment.

Do not place long-lived public URLs in schedules. Generate short-lived signed URLs for WAHA when a job executes.

### WhatsApp integration

**WAHA pinned to a tested version using `WEBJS` and the Chrome image when video is needed.**

Operational recommendations:

- one dedicated WhatsApp number per organization, or a clearly defined shared-account model;
- persistent encrypted session volume;
- WAHA on a private network;
- no direct browser-to-WAHA access;
- API key scoped to the required session and actions;
- HMAC-verified webhooks;
- version pinning rather than automatic production upgrades.

### Authentication

For a small controlled deployment:

- OpenID Connect through Microsoft Entra ID, Auth0, Clerk, or Keycloak.
- Mandatory MFA for organization administrators.
- Avoid creating a custom password system.

Roles:

- **Platform administrator**
- **Organization administrator**
- **Publisher**
- **Approver**
- **Viewer/Auditor**

Suggested permission separation:

- Publishers create drafts.
- Approvers authorize messages.
- Organization administrators connect WhatsApp and approve groups.
- Platform administrators operate infrastructure but should not routinely read message content.

---

# 6. Scheduling and delivery model

## 6.1 Store recurrence separately from executions

A schedule represents intent:

- local time;
- IANA time zone;
- recurrence rule;
- start/end date;
- message version;
- destinations;
- approval state.

A delivery occurrence represents a specific attempt:

- scheduled UTC instant;
- resolved message version;
- resolved group and session;
- status;
- provider message ID;
- attempt history.

Never execute recurring rules directly without materializing occurrences. Materialization makes cancellation, auditing, and duplicate prevention much safer.

## 6.2 Time zones

Store:

- an IANA time zone such as `America/Toronto`;
- local schedule fields;
- computed UTC execution time.

Do not store only a fixed UTC offset because daylight-saving changes will make weekly schedules drift.

Define behavior for nonexistent or repeated local times:

- spring-forward missing time: move to the next valid local time or skip;
- fall-back repeated time: execute once, selecting the first or second occurrence by policy.

These policies must be visible to administrators.

## 6.3 Delivery state machine

Suggested states:

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Approved
    Approved --> Scheduled
    Scheduled --> Claimed
    Claimed --> Submitting
    Submitting --> Submitted
    Submitted --> ServerAccepted
    ServerAccepted --> Delivered
    Submitting --> Uncertain
    Claimed --> Failed
    Submitted --> Failed
    Scheduled --> Canceled
    Scheduled --> Skipped
    Uncertain --> Reconciled
    Reconciled --> Delivered
    Reconciled --> Failed
```

“HTTP 200 from WAHA” and “delivered to group members” are different facts.

A successful WAHA request should be recorded as submission. Subsequent `message.ack` events can advance the status:

- `PENDING`
- `SERVER`
- `DEVICE`
- `READ`
- `PLAYED`
- `ERROR`

Group-level read acknowledgments may be participant-specific and should not be interpreted as “every member read it.”

## 6.4 Duplicate prevention

Use an application idempotency key such as:

`organization + schedule + occurrence + destination`

Enforce it with a unique database constraint.

Before submission:

1. Atomically claim the delivery.
2. Verify no provider message ID has been stored.
3. Confirm session state.
4. Confirm group mapping is active.
5. Submit once.
6. Persist the returned message ID immediately.

Important:

> Application deduplication prevents multiple workers from intentionally submitting the same occurrence, but it cannot guarantee exactly-once delivery across an ambiguous network timeout.

When submission outcome is unknown:

- mark the result `UNCERTAIN`;
- listen for `message.any` or equivalent outgoing-message events;
- reconcile by correlation data, time, destination, and normalized content;
- alert an operator if ambiguity remains;
- do not blindly retry high-visibility group posts.

## 6.5 Retry policy

Safe automatic retries:

- session temporarily starting;
- transient HTTP failure known to occur before submission;
- internal queue/database errors;
- short provider unavailability where no send request was accepted.

Unsafe automatic retries:

- timeout after the request may have reached WAHA;
- connection closed while WAHA was processing;
- successful send response lost before persistence;
- provider returned a message ID but database commit failed.

Use bounded exponential backoff and a dead-letter state. A weekly reminder should not be delivered hours late without an explicit lateness policy.

Recommended default:

- grace period: 10–15 minutes;
- after grace period: mark skipped/failed and notify an administrator;
- never “catch up” an entire backlog automatically after a multi-hour outage.

---

# 7. Group synchronization design

## Initial connection

1. Administrator creates a connection record.
2. Backend creates or starts a WAHA session.
3. Administrator scans the QR code.
4. Backend waits for `WORKING`.
5. Backend retrieves all groups.
6. Administrator selects approved destinations.
7. System sends an optional test message.
8. Destination becomes active only after successful verification.

## Ongoing synchronization

- Periodic normal list: every few hours or daily.
- Event-driven updates from `group.v2.*`.
- Manual refresh button for administrators.
- Forced WAHA refresh only when stale data is suspected.
- Immediately disable delivery when a leave/removal event is observed.

## Duplicate group names

The group picker should display:

- group name;
- group picture if available;
- participant count;
- connected account;
- abbreviated group ID;
- administrator/member role;
- last activity or sync time where safely available.

Never map schedules by group name alone.

---

# 8. Security and privacy

## WAHA isolation

- Do not expose WAHA directly to the public internet.
- Place it on a private Docker or virtual network.
- Permit access only from the application backend.
- Use a strong hashed API key.
- Use session-scoped keys with only required permissions.
- Disable or separately protect Swagger and the WAHA dashboard.
- Terminate TLS at a reverse proxy if network boundaries require it.
- Validate webhook HMAC over the raw request body.
- Apply firewall rules in addition to API authentication.

## Session credentials

WAHA session storage effectively grants control of the connected WhatsApp account.

Therefore:

- encrypt disks/volumes;
- restrict backup access;
- encrypt backups;
- prohibit session files from logs and support bundles;
- define retention and secure deletion;
- record administrative session-control actions;
- provide a rapid unlink/revoke procedure.

## Least-data design

The product only needs outbound publishing. Configure it not to retain unnecessary incoming content.

Recommended policy:

- subscribe only to session, group, own-message, and acknowledgment events required for operation;
- avoid persisting incoming group conversations;
- redact participant phone numbers from ordinary logs;
- do not store group participant lists unless mentions require them;
- retain message bodies according to a documented organizational policy;
- separate operational logs from content audit records.

## Audit record

Each significant action should record:

- organization;
- actor;
- action;
- target;
- timestamp;
- before/after metadata;
- message content version or hash;
- scheduled time and resolved UTC time;
- destination group ID;
- provider message ID;
- delivery state transitions;
- reason for cancellation, retry, skip, or failure.

Audit entries should be append-only.

---

# 9. Reliability and operations

## Required monitoring

Alert on:

- WAHA session not `WORKING`;
- QR or passkey required;
- repeated `FAILED` state;
- group removal;
- administrator-only posting mismatch;
- queue lag;
- overdue jobs;
- delivery failure rate;
- ambiguous submissions;
- webhook signature failures;
- disk or object-storage capacity;
- missing backups;
- WAHA version lag after a WhatsApp-breaking change.

## Deployment model

For an initial deployment:

- reverse proxy;
- web/API container;
- worker container;
- scheduler container or elected scheduler process;
- PostgreSQL;
- WAHA;
- private object storage or cloud object storage;
- centralized logs and metrics.

Docker Compose is sufficient for a pilot and modest production instance. Kubernetes should not be introduced unless the organization already operates it.

## Upgrade policy

Because WhatsApp compatibility can change suddenly:

1. Pin WAHA and browser image versions.
2. Maintain a non-production WhatsApp account and test group.
3. Test session restore, group listing, text, image, document, mention, and acknowledgment behavior.
4. Upgrade staging first.
5. Preserve encrypted rollback backups.
6. Avoid switching WAHA engines in production without contract tests; payloads can differ.
7. Maintain a manual-posting runbook for outages.

---

# 10. Recommended implementation phases

No implementation should begin before the proof-of-capability phase succeeds.

## Phase 0: Technical proof

Using a dedicated test account and existing test group:

- authenticate WAHA;
- list the existing group;
- verify its `@g.us` identifier;
- send formatted text;
- send an image and PDF;
- test a restricted admin-only group;
- test an ordinary group;
- verify acknowledgments;
- restart WAHA and verify session persistence;
- remove the account from the group and observe failure;
- test version-pinned upgrade and rollback.

## Phase 1: Controlled pilot

- one organization;
- one WhatsApp account;
- a small number of approved groups;
- text and image only;
- one-time and weekly schedules;
- mandatory approval;
- strong audit history;
- administrator failure alerts;
- manual fallback procedure.

## Phase 2: Production hardening

- recurring-rule edge cases;
- multiple organizations;
- object storage;
- role separation;
- webhook reconciliation;
- backup restoration testing;
- observability dashboards;
- rate and mention controls;
- documented retention policies.

## Phase 3: Provider abstraction

After real operational behavior is known:

- formalize a `MessagingProvider` contract;
- validate WPPConnect or another provider as a fallback;
- optionally add an official one-to-one channel for organizations that need compliant direct notifications.

---

# 11. Final recommendation

Adopt the following decision:

> Build a small, self-hosted scheduling application around WAHA rather than building directly on whatsapp-web.js or Baileys.

Use:

- **WAHA `WEBJS`** for the initial WhatsApp transport;
- **Next.js/TypeScript** for the administrative UI;
- **NestJS/TypeScript** for the backend;
- **PostgreSQL** for authoritative data;
- **`pg-boss`** for durable delayed jobs;
- **S3-compatible storage** for media;
- **OpenID Connect with MFA** for authentication;
- **HMAC webhooks, scoped API keys, private networking, and immutable audits** for security.

Maintain these product rules:

1. A dedicated organizational WhatsApp account must already be in every destination group.
2. Existing groups are imported and approved, never recreated.
3. Only low-volume, expected organizational posts are allowed.
4. Mention-all is disabled by default.
5. No incoming group content is retained unless explicitly required.
6. Every send has an audit trail.
7. Ambiguous submissions are reconciled rather than blindly retried.
8. Manual posting remains the documented outage fallback.
9. The organization explicitly accepts the unofficial-client and account-ban risk.
10. WAHA remains behind an adapter so it can be replaced.

---

# 12. Unanswered questions before implementation

## Organization and tenancy

1. Will one installation serve one organization or many?
2. Does each organization have its own WhatsApp number?
3. Can one WhatsApp account serve multiple organizations?
4. Who legally and operationally owns each number?
5. Is a dedicated WhatsApp Business app number available for the pilot?
6. Who is authorized to re-scan a QR code or approve a passkey?
7. What is the required response time if a session disconnects?

## Group model

8. Approximately how many groups exist per account?
9. Are any destinations Communities, announcement groups, or subgroups?
10. Are some groups configured as administrator-only?
11. Is the automation account already an administrator in those groups?
12. Can group names be duplicated?
13. Should newly joined groups be invisible until manually approved?
14. Should removed groups automatically disable associated schedules?
15. Are mention-all posts ever genuinely required?
16. Must individual participants be mentionable?
17. Are there groups in which automated posting is explicitly prohibited?

## Scheduling

18. Which time zones must be supported?
19. Are schedules one-time, weekly, monthly, or based on calendar dates?
20. How should daylight-saving transitions behave?
21. What is the acceptable delivery delay?
22. Should missed messages be skipped or sent late?
23. Is there a blackout window overnight?
24. Can multiple scheduled messages target the same group at the same time?
25. Is approval required for every occurrence or only for the recurring template?
26. How far in advance can an approved message be edited?
27. Should editing a recurrence alter already-materialized occurrences?
28. Should schedules pause automatically during Ramadan/Eid or other calendar periods?
29. Is Hijri-calendar scheduling required? If so, which authority/calculation method controls dates?

## Content and media

30. Which media types are required in the first release?
31. What are the maximum file sizes?
32. Is video required, necessitating the WAHA Chrome image and additional validation?
33. Are link previews desired?
34. Is Arabic or bidirectional text required?
35. Must the preview reproduce WhatsApp formatting exactly?
36. Are reusable templates required?
37. Should publishers be able to attach multiple media items?
38. How long should uploaded media be retained?
39. Is content approval needed for legal, safeguarding, or brand reasons?

## Delivery semantics

40. Is “accepted by WhatsApp server” sufficient, or is participant-level delivery/read reporting expected?
41. How should an uncertain send be resolved?
42. Who decides whether an uncertain message can be manually retried?
43. What duplicate risk is acceptable?
44. Should administrators receive email, SMS, or another WhatsApp notification for failures?
45. Should a test message be mandatory when activating a destination?
46. What should happen if the account loses administrator rights minutes before delivery?
47. Should the system perform a lightweight preflight check before every send?

## Account safety and policy

48. Has each group been informed that reminders may be automated?
49. What feedback or opt-out path will members have?
50. What volume limits should be enforced per group and per account?
51. Should identical content sent to multiple groups be staggered?
52. Is the organization willing to accept possible number restrictions?
53. Is there a backup number and recovery plan?
54. Does the organization’s use comply with WhatsApp terms and local communications law?
55. Should an attorney or compliance owner review the planned use?

## Security and privacy

56. Must the system be hosted on-premises or in a particular country?
57. Are phone numbers considered sensitive personal data under the organization’s policy?
58. Can the system avoid storing participant lists entirely?
59. How long should message bodies and audit events be retained?
60. Who may view historical content?
61. Must deleted drafts remain in the audit history?
62. What backup retention and encryption requirements apply?
63. Which identity provider is available?
64. Is MFA mandatory for all publishers or only administrators?
65. Is formal tenant-level data isolation required?
66. Are vulnerability scanning and penetration testing required?

## Operations

67. Who will maintain WAHA and monitor breaking WhatsApp changes?
68. What uptime target is required?
69. What maintenance windows are acceptable?
70. What is the backup restoration objective?
71. Is managed PostgreSQL available?
72. Is cloud object storage acceptable?
73. Who receives alerts outside working hours?
74. What is the manual fallback process?
75. Is commercial support required despite using open-source software?
76. How frequently may production versions be upgraded?
77. Is a staging WhatsApp account and test group available permanently?

## Architecture evolution

78. Is a mobile UI expected later?
79. Will other channels—email, SMS, Telegram, or official one-to-one WhatsApp—be added?
80. Are calendar imports or integrations required?
81. Is a public API needed?
82. Will organizations need delegated administration?
83. Is white-labeling required?
84. Should the provider abstraction support both WAHA and WPPConnect from the first release, or only after the pilot?

The most important next action is a **non-production feasibility test against two genuinely pre-existing groups**, including one administrator-only group. That validates the central assumption before application architecture is converted into an implementation plan.