# Manual activation and Developer access

The user chose manually shared private activation links instead of an email
provider. Public signup stays disabled. Email is an invited account identifier;
manual delivery does **not** independently verify ownership of that mailbox.
Possession of the random link is the initial activation credential. The inviter
must share it directly with the intended person.

## Roles and onboarding

- Developer is a global, separately stored platform privilege, not an organization
  membership or user-editable metadata. The user chose their supplied personal
  address for the first Developer account. Exact addresses remain in private
  launch-input files, not this document.
- The Developer console lists workspaces, creates them, and invites an initial
  Owner or an Administrator to a workspace whose domain is configured.
- Owners and Administrators can invite other Administrators. They cannot grant
  Owner or Developer. Only Owners and Developer support can remove administrators
  or manage WhatsApp connections. Existing owner access remains protected.
- New invitees choose their own password on `/activate`. Existing accounts must
  enter their current password; a team link cannot reset an active account's
  password. A new identity is reserved with no user-selected password before
  activation. It receives no workspace/platform privilege until completion.

## Credential broker

`supabase/functions/manage-access` holds privileged Auth credentials in the
Supabase runtime. No service/secret key enters the browser or Next web process.
It uses pinned `@supabase/supabase-js@2.110.8`. Gateway JWT verification is off
because initial activation has no signed-in user, but each endpoint explicitly
checks its required credential: create/regenerate verifies an actual Auth JWT
and live database permissions; inspect/redeem requires a valid random invitation.

Links use 256 random bits in a URL fragment, which the client immediately removes
before making requests. Only the SHA-256 token hash is stored. Link fields in
Team/Developer UI are masked and can be copied. Tokens, passwords, provider
links and sessions must never be logged or included in screenshots/reports.
The broker returns a session only to the same-origin server action, which sets
Supabase SSR cookies. It never accepts a client-supplied role as authority.

Invitations last seven days, work once and can be revoked or regenerated. The
original link stops working when replaced. The final database transaction locks
both the invitation and the inviter's authorization; removing the inviter or
revoking Developer status invalidates outstanding grants. Owner assignment is
serialized per workspace. A pending Auth identity is tied to its exact initial
invitation, preventing a second tenant's invite from taking over activation.

A failed activation after claiming a link fails closed. The inviter uses Replace
link; do not repeat the old credential indefinitely or clear accepted outcomes.
If the account already acquired its password, replacement requires that existing
password. Account recovery without SMTP is an operator identity-verification
workflow; do not turn team links into arbitrary password-reset credentials.

## Developer support

Developer sign-in leads to `/developer`. To use client data, the developer must
start a support session with a reason. It lasts one hour and is limited to one
workspace at a time. RLS and write guards check the live session/Developer grant.
Ending it or revoking the role removes that access without waiting for a JWT
refresh. The client UI shows Developer support and the actual actor email.

Client passwords are not exposed or impersonated. Support start/end and developer
mutations are recorded in private append-only-through-RPC audit data, with table,
operation, actor and target identifiers, excluding message contents/credentials.
The developer's global grant alone does not grant direct tenant table access.

Platform grants are bound to Auth user IDs. Changing a profile/email cannot
self-assign Developer. Transferring Developer access requires a controlled grant
to the new account and revocation of the old grant; it is not a public signup.

## First account bootstrap

The operator-only `apps/web/scripts/bootstrap-developer.mjs` reads private launch
inputs and the separate setup env. It refuses the wrong hosted project and
cannot initialize another first Developer once one is active. Its credential
is saved only to ignored `deploy/env/developer-activation.json`; it is never
printed. The operator opens the activation page for the user, who enters and
submits their own password. Afterwards the user invites the Owner from the
Developer console and copies the private link to the intended recipient.

No SMTP/Resend is called. Do not send activation links through tools to others
unless the user specifically authorizes the recipient and delivery channel.

## Verification

`apps/web/scripts/verify-manual-access.mjs` runs the actual broker handler against
isolated local Auth/Postgres using disposable records. It checks 33 boundaries:
new and existing identities, matching email, one-time use, replacement, expiry,
revocation, removed inviters, cross-tenant roles, metadata forgery, broker RPC
permissions, support start/end/revocation/audit, first Developer activation and
Developer-to-Owner onboarding. It never calls WhatsApp or sends email and cleans
its fixture namespace. Authorization capability tests and TypeScript also pass.
The database lint reports one harmless unread-variable warning in the claim
validation function; no function errors. Full legacy suites are not rerun over
paired preview data.


Hosted security-advisor review: the new private tables intentionally have RLS
with no direct-client policies (deny all); access is through checked private
functions and invoker wrappers. Existing exposed legacy definer functions are
still flagged for review; the new activation/support APIs do not add exposed
SECURITY DEFINER functions. Existing leaked-password protection remains disabled;
no paid feature was enabled. References: [function-execution advisor](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable),
[deny-all policy notice](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),
[password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
