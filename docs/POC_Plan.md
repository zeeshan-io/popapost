# WhatsApp Delivery Proof Plan

## Purpose

Validate the single riskiest product assumption before building the application:

> A linked WhatsApp account can send one JPEG image with one caption to a manually created, pre-existing WhatsApp group.

This proof is intentionally terminal-first. It does not include TanStack, Supabase, authentication, scheduling, recurrence, or other publishing channels.

## Verified local status

- Docker CLI `29.2.1` is installed.
- The Docker Desktop Linux engine is running.
- The pinned WAHA image has been pulled and the proof container is running with persistent session storage.
- The stable host-facing endpoint for this proof is `http://127.0.0.1:8888`. Docker maps it to WAHA's internal port `3000`; operators should not use localhost port `3000`.
- The proof image is `1000233110.jpg` in the workspace root. It has been verified as a readable JPEG (201,007 bytes). No WhatsApp group identifier or secret has been placed in the workspace.
- The first `WEBJS` startup reached hidden Chromium but could not produce a QR code. Chromium was redirected from `https://web.whatsapp.com/` to an AMD Zscaler Browser Isolation page, leaving WAHA in `STARTING` until `auth timeout`. The session was stopped cleanly and no message was sent.
- The successful path used the browserless `GOWS` engine. Docker was configured to trust the public AMD Corporate Root CA already trusted by Windows, while TLS certificate validation remained enabled. Phone-number pairing succeeded after custom device naming was removed.

## Decisions

- The first proof will use the user's personal WhatsApp account. The user explicitly accepts the non-zero restriction or ban risk for this single controlled test; dedicated organizational numbers are required for later use.
- All three participants in the target group have consented to the test.
- The destination is an existing, uniquely identifiable group. It will not be recreated.
- Normal members can post in the selected test group, so administrator elevation is not required for this proof.
- The first image will be the verified local JPEG `1000233110.jpg`, encoded as Base64; Supabase Storage is intentionally outside this proof.
- The proposed caption is: "Test message — WhatsApp publishing proof. No action needed." It must still be shown during the final pre-send confirmation.
- The proof pins `devlikeapro/waha:latest-2026.7.1`, the current stable release verified on July 17, 2026. The final proof uses its browserless `GOWS` engine because corporate browser isolation prevented `WEBJS` authentication.
- WAHA will be exposed only on `127.0.0.1:8888`; port `3000` is container-internal only.
- Pairing will be manual. Before the only send, the operator must confirm the exact group subject, opaque `@g.us` identifier, and participant count.
- No message will be sent automatically after QR pairing, and an ambiguous send will not be retried blindly.

## Safety boundary

For this controlled proof, use:

- the user's personal WhatsApp account, with the explicitly accepted non-zero risk noted above;
- a non-critical test group whose members expect the test;
- an account already present in that group;
- administrator status if only administrators can post;
- low-volume, human-approved test content.

WAHA is an unofficial linked-device integration. Success does not remove account-ban, compatibility, or terms-of-service risk.

## Proof sequence

1. Confirm Docker Desktop is available.
2. Pull the pinned `devlikeapro/waha:latest-2026.7.1` image rather than a floating tag.
3. Generate long WAHA dashboard credentials and API key.
4. Run WAHA locally with persistent session storage.
5. Pair the user's account manually by QR code.
6. Wait until the session reports `WORKING`.
7. Retrieve existing groups with `GET /api/default/groups`.
8. Match the intended group by subject and save its opaque ID ending in `@g.us`.
9. Send a JPEG plus caption using `POST /api/sendImage`.
10. Verify the message visually in WhatsApp and retain the API response/message ID.
11. Stop and record the result before considering scheduling or application code.

## Acceptance criteria

The proof passes only when all of these are true:

- the existing group is discovered without recreating it;
- the selected group ID ends in `@g.us`;
- one JPEG appears in the correct group;
- the caption appears correctly;
- the API response is retained;
- no duplicate message is sent;
- the linked account remains usable after the test observation period.

## Failure rules

- Do not blindly retry a send after an ambiguous timeout; first inspect WhatsApp and available message history.
- Do not force group refresh repeatedly; WAHA warns that frequent refreshes can trigger `rate-overlimit`.
- Do not test first against a production announcement group or a volunteer's personal account.
- Do not expose the WAHA port publicly.
- Do not commit API keys, session files, QR codes, or WhatsApp identifiers.
- Do not bypass corporate Zscaler controls. Resume pairing only on an approved network path where hidden Chromium can load the real `web.whatsapp.com` page, or on a suitable non-managed machine and network.

## After the proof

If the proof succeeds:

1. document the account, group-permission, image-format, and delivery observations without storing sensitive identifiers;
2. decide the initial tenancy and approval model;
3. define the channel-neutral publication and delivery records;
4. decide exact TanStack scope;
5. use Supabase Postgres, Auth, private Storage, RLS, and migrations as appropriate;
6. design durable scheduling with Supabase Cron plus a queue/worker boundary rather than placing delivery inside a web request;
7. add the WhatsApp adapter first, then future Instagram, Facebook, and YouTube adapters.

If the proof fails, diagnose the account/session/group-permission path before building any application layer.

## Current architecture recommendation

- **UI/web layer:** TanStack Start is a reasonable choice but is currently release-candidate software. Use it for the operator experience and request/response logic, not as the durable scheduler or long-running sender.
- **System of record:** Supabase Postgres.
- **Identity:** Supabase Auth with server-side claim verification.
- **Authorization:** RLS on every exposed table, scoped by organization membership; never expose a service-role key to browsers.
- **Media:** private Supabase Storage with narrowly scoped policies and short-lived access when a sender needs the file.
- **Scheduling:** materialize due delivery records in Postgres. Supabase Cron can wake a dispatcher; Supabase Queues can durably hand work to a consumer.
- **WhatsApp transport:** a persistent WAHA service reachable only by a trusted worker/backend.
- **Channel design:** keep publication intent separate from provider-specific delivery attempts.

A plain web request, server function, database webhook, or cron HTTP call directly to WAHA is not sufficient by itself for reliable production delivery because retries and ambiguous outcomes can create duplicates.

## Proof result — passed

On July 17, 2026:

- WAHA linked the approved personal account through documented phone-number pairing and reached `WORKING`.
- The existing target group was discovered without creating or modifying a group.
- The exact subject and a three-participant membership were confirmed before delivery. The opaque group identifier is intentionally omitted from this repository.
- One `POST /api/sendImage` request submitted the verified 201,007-byte JPEG with the approved caption.
- WAHA returned API success and a non-empty message ID. The sensitive identifier is intentionally omitted from this repository.
- The operator visually confirmed exactly one image with the correct caption in the intended group.
- No retry occurred and no duplicate was observed.

The immediate transport assumption is therefore validated. This result does not remove the unofficial-client, account-restriction, corporate-policy, or production-reliability risks documented above.

## Scheduling proof result — passed

On July 24, 2026:

- `schedule-proof.mjs` scheduled two one-shot sends using `setTimeout` in a local Node.js process.
- Send #1 (15 min delay) fired at 18:08:11 UTC and delivered at 18:08:13 UTC — under 2 seconds of API latency.
- Send #2 (75 min delay) fired at 19:08:11 UTC and delivered at 19:08:13 UTC — same latency, zero timer drift.
- Both messages appeared in the correct group with distinct captions identifying their schedule.
- No duplicates were sent. No manual intervention was required between sends.
- The WAHA session remained `WORKING` throughout the 75-minute window.

This validates the second assumption: a programmatic timer can reliably trigger the proven WAHA delivery path at a future time.

### Limitations of this proof (by design)

- `setTimeout` is not durable — if the process dies, the schedule is lost. Production requires a persistent schedule (Supabase Postgres row) and a durable wake mechanism (pg_cron → Edge Function).
- The script hardcodes the group ID, image, and captions. Production requires a publication/delivery model with operator approval.
- No retry, idempotency, or failure recovery was tested. The architecture report's delivery-state model addresses this.
