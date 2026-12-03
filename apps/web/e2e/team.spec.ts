import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.POPAPOST_TEST_SERVICE_KEY!;
const origin = "http://localhost:3040";
const stateless = { auth: { persistSession: false, autoRefreshToken: false } };

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("owner invites, admin schedules, and removal revokes an existing session", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  expect(new URL(apiUrl).hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  expect(new URL(apiUrl).port).toBe("55631");
  const service = createClient(apiUrl, serviceKey, stateless);
  const ownerApi = createClient(apiUrl, anonKey, stateless);
  const adminApi = createClient(apiUrl, anonKey, stateless);
  const suffix = randomUUID().slice(0, 8);
  const password = `Local-${randomBytes(18).toString("hex")}!`;
  const ownerEmail = `owner-${suffix}@example.invalid`;
  const adminEmail = `admin-${suffix}@example.invalid`;
  const users: string[] = [];
  const signup = info.project.name === "mobile";
  let orgId: string | undefined;
  const adminContext = await browser.newContext({ viewport: info.project.use.viewport });
  const adminPage = await adminContext.newPage();
  const runtimeProblems: string[] = [];
  for (const browserPage of [page, adminPage]) {
    browserPage.on("pageerror", () => runtimeProblems.push("uncaught browser exception"));
    browserPage.on("console", message => {
      if (/Hydration failed|hydrated but some attributes/i.test(message.text())) runtimeProblems.push("hydration mismatch");
    });
  }

  async function newInvitation() {
    await page.goto(`${origin}/dashboard/team`);
    await page.getByLabel("Administrator email", { exact: true }).fill(adminEmail);
    await page.getByRole("button", { name: "Create invitation", exact: true }).click();
    const linkInput = page.getByLabel("New invitation link", { exact: true });
    await expect(linkInput).toBeVisible();
    const link = await linkInput.inputValue();
    // Avoid putting a bearer token in an assertion's failure output.
    expect(new URL(link).hash.length === 65).toBe(true);
    return link;
  }
  async function openInvitation(link: string) {
    try { await adminPage.goto(link); } catch { throw new Error("Invitation page navigation failed."); }
    await expect.poll(() => new URL(adminPage.url()).hash.length).toBe(0);
  }

  try {
    for (const email of signup ? [ownerEmail] : [ownerEmail, adminEmail]) {
      const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw new Error("Local fixture account creation failed.");
      users.push(data.user.id);
    }
    const organization = await service.from("organizations").insert({ name: "Synthetic Masjid", slug: `team-qa-${suffix}` }).select("id").single();
    if (organization.error) throw new Error("Local fixture organization creation failed.");
    orgId = organization.data.id;
    const member = await service.from("memberships").insert({ org_id: orgId, user_id: users[0], role: "owner" });
    if (member.error) throw new Error("Local fixture owner setup failed.");
    const senderId=randomUUID();
    const sender=await service.from("whatsapp_senders").insert({id:senderId,org_id:orgId,label:"Synthetic main",state:"working",ever_working:true,checked_at:new Date().toISOString(),accepted_by:users[0],policy_version:"2026-11-23-v1"});
    if(sender.error)throw new Error("Synthetic sender setup failed.");
    const channel = await service.from("channels").insert({ org_id: orgId, sender_id:senderId, platform: "whatsapp", name: "Synthetic announcements", external_id: "100000000001@g.us", is_selected: true });
    if (channel.error) throw new Error("Local fixture approved group setup failed.");

    await page.goto(`${origin}/login`);
    await signIn(page, ownerEmail, password);
    await expect(page.getByRole("heading", { name: "Content", exact: true })).toBeVisible();
    const link = await newInvitation();
    // Raw invitation material must never appear in screenshots or traces.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Pending invitations", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("team-owner.png"), fullPage: true });

    await openInvitation(link);
    if (signup) {
      await adminPage.getByRole("button", { name: "Create account", exact: true }).click();
      await adminPage.getByLabel("Email", { exact: true }).fill(adminEmail);
      await adminPage.getByLabel("Password", { exact: true }).fill(password);
      await adminPage.getByRole("button", { name: "Create account", exact: true }).click();
    } else await signIn(adminPage, adminEmail, password);
    await expect(adminPage.getByRole("button", { name: "Accept invitation", exact: true })).toBeVisible();
    await adminPage.screenshot({ path: info.outputPath("invitation-review.png"), fullPage: true });
    await adminPage.getByRole("button", { name: "Accept invitation", exact: true }).click();
    await expect(adminPage.getByRole("heading", { name: "Content", exact: true })).toBeVisible();
    const authenticatedAdmin = await adminApi.auth.signInWithPassword({ email: adminEmail, password });
    if (authenticatedAdmin.error || !authenticatedAdmin.data.user) throw new Error("Synthetic admin sign-in failed.");
    if (signup) users.push(authenticatedAdmin.data.user.id);
    await adminPage.goto(`${origin}/dashboard/team`);
    await expect(adminPage.getByRole("heading", { name: "Your access: Administrator", exact: true })).toBeVisible();
    await expect(adminPage.getByRole("button", { name: "Create invitation", exact: true })).toHaveCount(0);
    await adminPage.goto(`${origin}/dashboard/channels`);
    await expect(adminPage.getByRole("button", { name: "Add group", exact: true })).toHaveCount(0);

    await adminPage.goto(`${origin}/dashboard/posts/new`);
    await adminPage.getByLabel("Internal title", { exact: false }).fill("Synthetic team announcement");
    await adminPage.getByLabel("WhatsApp caption", { exact: true }).fill("Synthetic local test. No external message will be sent.");
    const sharp = createRequire(realpathSync(resolve(process.cwd(), "node_modules/next/package.json")))("sharp");
    const image = await sharp({ create: { width: 24, height: 24, channels: 3, background: { r: 21, g: 128, b: 61 } } }).jpeg().toBuffer();
    await adminPage.locator('input[type="file"]').setInputFiles({ name: "synthetic.jpg", mimeType: "image/jpeg", buffer: image });
    await adminPage.getByLabel("Send from", {exact:true}).selectOption(senderId);
    await adminPage.getByRole("checkbox", { name: "Publish to Synthetic announcements", exact: true }).check();
    await adminPage.getByLabel("Date and time", { exact: true }).fill("2099-01-15T12:00");
    await adminPage.getByRole("button", { name: "Schedule post", exact: true }).click();
    try { await expect(adminPage.getByRole("heading", { name: "Post scheduled", exact: true })).toBeVisible(); }
    catch {
      await adminPage.screenshot({ path: info.outputPath("post-failure.png"), fullPage: true });
      throw new Error(`Scheduling did not complete: ${(await adminPage.getByRole("alert").allTextContents()).join("; ")}`);
    }
    const posts = await service.from("posts").select("id, status").eq("org_id", orgId);
    expect(posts.data?.length).toBe(1);
    expect(posts.data?.[0]?.status).toBe("scheduled");
    await expect(adminPage.getByRole("heading", { name: "Post scheduled", exact: true })).toBeVisible();
    await adminPage.getByRole("button", { name: "Create another", exact: true }).click();
    await expect(adminPage.getByLabel("WhatsApp caption", { exact: true })).toHaveValue("");
    await expect(adminPage.getByLabel("Send from", {exact:true})).toHaveValue("");

    expect((await ownerApi.auth.signInWithPassword({ email: ownerEmail, password })).error).toBeNull();
    await page.reload();
    const removeButton = page.getByRole("button", { name: `Remove ${adminEmail}`, exact: true });
    await removeButton.focus(); await removeButton.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await removeButton.press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Remove access", exact: true }).click();
    await expect(page.getByText("Administrator access removed.", { exact: false })).toBeVisible();
    expect((await adminApi.from("posts").select("id").eq("org_id", orgId)).data?.length).toBe(0);
    expect((await adminApi.rpc("prepare_post_draft", { target_org_id: orgId, target_submission_key: randomUUID() })).error !== null).toBe(true);
    expect((await service.from("posts").select("status").eq("org_id", orgId)).data?.[0]?.status).toBe("scheduled");
    await openInvitation(link);
    await expect(adminPage.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(adminPage.getByRole("button", { name: "Accept invitation", exact: true })).toHaveCount(0);

    const revokedLink = await newInvitation();
    await page.getByRole("button", { name: `Revoke invitation for ${adminEmail}`, exact: true }).click();
    await expect(page.getByText("Invitation revoked.", { exact: true })).toBeVisible();
    await openInvitation(revokedLink);
    await expect(adminPage.getByRole("main").getByRole("alert")).toBeVisible();

    // Real concurrent HTTP requests exercise the shared organization lock.
    const token = randomBytes(32).toString("hex");
    const invitationId = randomUUID();
    expect((await ownerApi.rpc("create_team_invitation", { target_org_id: orgId, target_invitation_id: invitationId,
      invited_email: adminEmail, invitation_token_hash: createHash("sha256").update(token).digest("hex") })).error).toBeNull();
    const [accept, revoke] = await Promise.all([
      adminApi.rpc("accept_team_invitation", { invitation_token: token }),
      ownerApi.rpc("revoke_team_invitation", { target_org_id: orgId, target_invitation_id: invitationId }),
    ]);
    const final = await service.from("team_invitations").select("status").eq("id", invitationId).single();
    const membership = await service.from("memberships").select("id").eq("org_id", orgId).eq("user_id", users[1]);
    expect(["accepted", "revoked"]).toContain(final.data?.status);
    if (final.data?.status === "accepted") {
      expect(accept.error).toBeNull(); expect(revoke.error !== null).toBe(true); expect(membership.data?.length).toBe(1);
    } else {
      expect(revoke.error).toBeNull(); expect(accept.error !== null).toBe(true); expect(membership.data?.length).toBe(0);
    }
    expect(runtimeProblems).toEqual([]);
  } finally {
    await adminContext.close();
    // A failed signup/acceptance must not leave an unjoined synthetic account.
    if (signup && users.length < 2) {
      const accounts = await service.auth.admin.listUsers();
      const account = accounts.data?.users.find(user => user.email === adminEmail);
      if (account) users.push(account.id);
    }
    if (orgId) {
      const media = await service.from("posts").select("image_path").eq("org_id", orgId);
      const paths = (media.data ?? []).flatMap(row => row.image_path ? [row.image_path] : []);
      if (paths.length) await service.storage.from("post-media").remove(paths);
      await service.from("organizations").delete().eq("id", orgId);
    }
    for (const id of users) await service.auth.admin.deleteUser(id);
  }
});
