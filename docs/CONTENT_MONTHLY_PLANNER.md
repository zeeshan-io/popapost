# Content library and monthly scheduling

Requested November 23, 2026, after both test numbers delivered successfully.

- Content is reusable: title, category (program/event/announcement/other),
  caption, optional private JPEG/PNG, and archive state. A content edit does not
  silently alter reviewed scheduled occurrences.
- Schedule offers Month, Week and Agenda. A planner selects content, one sender,
  its approved groups, several explicit dates, shared times and per-date
  overrides. A review step states the exact times and number of group deliveries.
- Each confirmed occurrence creates an ordinary fenced delivery post with a
  snapshot of caption/media. No recurring rule generates unreviewed future work.
- Confirmation is atomic/idempotent. Same content/group/time cannot be queued
  twice. Changes to content after review require a refreshed review.
- A batch can cancel its remaining unprocessed occurrences. Processing/submitted
  history stays intact. Existing per-occurrence editing is retained.
- Reuse private post-media and its upload boundary. Shared content/scheduled
  assets must not be deleted by a later occurrence edit. Archive keeps assets.
- RLS and live publisher/owner authorization apply to every new table/mutation.
  Add migrations to the paired local database; never reset that database.
- Dashboard opens Content. Delivery history preserves old post records. Tenant
  branding is organization data; start with the Popapost product identity with a secondary masjid workspace name/badge and
  reusable appearance settings, retaining a generic default for other tenants.
- Continuous sending remains off during implementation. Use rollback fixtures
  and a fake provider for batch verification; no live test batch without a
  separate explicit request. Two previous Home Affairs receipts are confirmed.
- Prepare release for November 24: hosted schema/Auth, configuration of tested masjid hostname scoping,
  supervised worker, secrets, private WAHA, backup/restore and restart checks.
  No OVH purchase or production deployment is authorized merely by this document.

Confirmed by the owner: shared times across selected dates with individual date
overrides (for example weekends), and text-only plus JPEG content. PNG posters
were subsequently requested and implemented natively without conversion.
Popapost remains the primary brand; masjid identity is secondary. Editable logo
design proceeds in the separate user-requested Figma chat.
