// Local-only harness: credentials stay in memory, outside the web process.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { startFakeWhatsApp } from "./fake-whatsapp.mjs";

const app = fileURLToPath(new URL("..", import.meta.url));
const root = resolve(app, "../..");
const windows = process.platform === "win32";
const status = windows
  ? spawnSync("cmd.exe", ["/d", "/s", "/c", "npx --yes supabase@2.122.1 status -o json"], { cwd: root, encoding: "utf8", windowsHide: true })
  : spawnSync("npx", ["--yes", "supabase@2.122.1", "status", "-o", "json"], { cwd: root, encoding: "utf8" });
if (status.status !== 0) throw new Error("Start the isolated popapost-local Supabase stack before running this check.");
const local = JSON.parse(status.stdout);
const target = new URL(local.API_URL);
if (!["127.0.0.1", "localhost"].includes(target.hostname) || target.port !== "55631" || !local.ANON_KEY || !local.SERVICE_ROLE_KEY) {
  throw new Error("Refusing to test: the database must be Popapost's isolated loopback stack on port 55631.");
}
// A real pairing preview may use this same local stack. Never let synthetic
// worker tests change that preview's organizations or schedules.
const organizations=await fetch(`${local.API_URL}/rest/v1/organizations?select=slug`,{
  headers:{apikey:local.SERVICE_ROLE_KEY,Authorization:`Bearer ${local.SERVICE_ROLE_KEY}`},
});
if(!organizations.ok)throw new Error("Could not verify local fixture isolation.");
const existing=await organizations.json();
if(!Array.isArray(existing)||existing.some(row=>typeof row.slug!=="string"||!(/^(team-qa-|senders-)/.test(row.slug)))){
  throw new Error("Local preview data exists. Use a clean isolated fixture database before automated browser tests; do not reset pairing data without review.");
}
const probe = createServer();
await new Promise((resolveReady, reject) => { probe.once("error", reject); probe.listen(3040, resolveReady); });
await new Promise(resolveClosed => probe.close(resolveClosed));

const fake=await startFakeWhatsApp();
const serverEnv = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: local.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: local.ANON_KEY,
  WAHA_BASE_URL: fake.url, WAHA_API_KEY:fake.apiKey, NEXT_TELEMETRY_DISABLED: "1" };
delete serverEnv.SUPABASE_SERVICE_ROLE_KEY;
delete serverEnv.POPAPOST_TEST_SERVICE_KEY;
delete serverEnv.POPAPOST_TEST_WAHA_CONTROL;
const web = spawn(process.execPath, [resolve(app, "node_modules/next/dist/bin/next"), "dev", "--port", "3040"], {
  cwd: app, env: serverEnv, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
});
let serverOutput = "";
for (const stream of [web.stdout, web.stderr]) stream.on("data", chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-20_000); });

try {
  const deadline = Date.now() + 90_000;
  let ready = false;
  while (Date.now() < deadline && web.exitCode === null) {
    try { ready = (await fetch("http://localhost:3040/login", { signal: AbortSignal.timeout(10_000) })).ok; }
    catch { /* The first compilation may still be running. */ }
    if (ready) break;
    await new Promise(resolveWait => setTimeout(resolveWait, 500));
  }
  if (!ready) throw new Error("The isolated Popapost web server did not become ready.");
  const testEnv = { ...serverEnv, POPAPOST_TEST_SERVICE_KEY: local.SERVICE_ROLE_KEY, POPAPOST_TEST_WAHA_CONTROL:fake.controlKey };
  const tests = spawn(process.execPath, [resolve(app, "node_modules/@playwright/test/cli.js"), "test", ...process.argv.slice(2)], {
    cwd: app, env: testEnv, stdio: "inherit", windowsHide: true,
  });
  const [exitCode] = await once(tests, "exit");
  process.exitCode = typeof exitCode === "number" ? exitCode : 1;
  if (process.exitCode) {
    // Show only source diagnostics. Never dump process environment or HTTP data.
    const errors = serverOutput.split(/\r?\n/).filter(line => /Module not found|SyntaxError|TypeError|Error:|Post draft preparation failed|Post media lookup failed|Signed post upload|Post finalization failed/.test(line));
    for (const error of errors.slice(-5)) console.error(error.replace(/[0-9a-f]{64}/gi, "[redacted]"));
  }
} finally {
  if (windows && web.pid) spawnSync("taskkill.exe", ["/PID", String(web.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else web.kill("SIGTERM");
  await fake.close();
}
