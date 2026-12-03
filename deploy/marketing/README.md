# Public Popapost website

Live at https://popapost.com/ from December 3, 2026. `www` and plain HTTP
redirect permanently to the canonical HTTPS root. The invite-only application
continues separately at https://masjidkhadijah.popapost.com/.

## Source and release

The complete buildless website is `apps/marketing`: semantic HTML, responsive
CSS, 791 bytes of workspace-navigation JavaScript, and the approved unmodified
Spark logo assets. No framework, package installation, database, analytics or
external fonts are required. Public contact is `info@popapost.com`.

- Current static release: `fa64ba9b0624cd38`.
- Archive SHA256: `1395ad2f7455fc11e36cb571e128fb098af35da812c77d809f1bba44a0472fd9`.
- Previous static release: `8a2a2d6c23270e92`; same page, before the HTTP redirect.
- Nginx image: `nginx@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3`.

`python deploy/marketing/package.py` generates a source-checksummed archive in
ignored `deploy/run/marketing-releases/`. It includes only the static files,
Compose configuration and Nginx configuration. The JSON-LD CSP hash is generated
from the exact HTML; update the asset query versions when CSS/JS change.

The deployer `deploy/marketing/deploy.py <release> <archive-sha256>` runs on the
VPS after verified transfer of the archive to `/root/popapost-marketing.tar.gz`.
It validates the manifest, checks the dedicated port, pins the pulled official
Nginx image digest, health-checks only the new website and checks that existing
Popapost/Covenant container IDs and start times did not change. Retain the known
host-key verification from the existing operator SSH setup.

## VPS isolation

- Container/Compose project: `popapost-marketing`.
- Host origin: `http://127.0.0.1:3047`, container port 8080.
- Static releases: `/opt/popapost-marketing/releases/<release>/site`.
- Active release pointer: `/opt/popapost-marketing/current`.
- Non-secret runtime paths/image: `/opt/popapost-marketing/shared/compose.env`.
- Verification receipt: `/opt/popapost-marketing/shared/current.json`.
- Read-only root/files, UID 101, no capabilities, no new privileges, bounded
  logs, 32 MB memory limit, 0.25 CPU, health check and unless-stopped restart.
- No app credentials, writable uploads, database or session volume.

Cloudflare's existing `popapost-masjid-khadijah` tunnel now has exact routes for
`popapost.com` and `www.popapost.com` to 3047. Its existing exact Masjid route to
3045 was preserved. No tunnel/worker/provider/host restart was needed. Covenant
was observed running independently on loopback3046 and was not modified.

## Rollback

Retain the previous immutable release. To roll back this site only, point the
three marketing Compose values at the previous release's static directory,
configuration and recorded image digest, then run the marketing Compose file's
`up -d --no-deps marketing` and verify its Host: popapost.com health before
changing the current pointer. The deployer performs this rollback automatically
when its activation fails. Do not use global Docker restart/prune or change the
application's Compose/environment files. Removing the two new marketing tunnel
routes takes only the public landing page offline, not the Masjid workspace.

## Content and access

The site describes existing-group scheduling, multiple WhatsApp senders, a
reusable text/JPEG/PNG library, team planning and reviewed calendar schedules.
Instagram and Facebook are explicitly coming soon. Pricing is the owner's
requested pay-what-you-want offer, including $0; no payment system was added.

The public Sign in form accepts a workspace name and navigates only to
`https://<validated-name>.popapost.com/login`. It never collects passwords or
creates accounts. Existing tenant allowlists, authentication and invitation
restrictions are unchanged. Demo schedule content is labelled illustrative.
No uniqueness claim is made: other products support group scheduling, and
WhatsApp announced its own scheduled messages on November 25, 2026.

## Email forwarding

The owner authorized `info@popapost.com` forwarding to `zansari.hi@gmail.com`.
That destination was already verified. Cloudflare Email Routing onboarding
added only new MX/SPF/DKIM records for this previously mail-unconfigured zone.
The exact `info@` rule is Active; catch-all stays disabled. Public MX resolution
returns the three Cloudflare routing hosts. The dashboard's overall routing
status still showed Syncing on the final observed check; no end-to-end email
delivery test was sent or claimed. This is inbound forwarding, not SMTP setup.

## Verification

Verified the public HTTPS page, seven static/SEO assets, canonical metadata,
social image, HTTP/www 301 redirects, gzip and security headers. Observed HTML:
16,734 bytes decompressed and approximately 5.4 KB transferred with gzip;
Cloudflare adds email obfuscation markup. Browser checks covered desktop and
390px mobile, no horizontal overflow, FAQ expansion, invalid/reserved workspace
rejection and correct real workspace navigation. There were no browser errors
or broken loaded images. The viewport tool did not reliably apply the requested
320px override; do not claim a verified 320px browser check.

The existing app's public health/sign-in and anonymous protected redirects pass;
the continuous worker remains enabled with healthy completed polls. All four
pre-existing app container identities were preserved during each site cutover.

Sources for copy verification and HTTPS handling:

- https://blog.whatsapp.com/say-it-at-the-right-time-with-scheduled-messages
- https://wassenger.com/blog/en/how-to-schedule-messages-on-whatsapp-groups
- https://developers.cloudflare.com/fundamentals/reference/http-headers/#x-forwarded-proto
