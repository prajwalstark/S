#!/usr/bin/env node
/**
 * Creates the first administrator (or promotes an existing account) using the
 * Supabase service role. Run it from a trusted machine — never from a browser.
 *
 *   npm run admin:bootstrap -- --email you@example.com --name "Your Name"
 *
 * The password is read from a hidden prompt (or BOOTSTRAP_ADMIN_PASSWORD for
 * non-interactive use) so it never lands in shell history. It is handed straight
 * to Supabase Auth, which hashes it; this script never prints or stores it.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (or
 * SUPABASE_SERVICE_ROLE_KEY) from the environment or .env.local.
 */
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
loadEnvFile(".env.local");
loadEnvFile(".env");

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in the environment or .env.local).");

const email = (arg("email") ?? "").trim().toLowerCase();
const name = (arg("name") ?? "").trim();
const username = (arg("username") ?? "").trim().toLowerCase() || null;
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Pass a valid --email, e.g. --email you@example.com --name "Your Name"');
if (username && !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) fail("--username must be 3–32 letters, numbers, dots, dashes or underscores.");

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserByEmail(address) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail(`Could not list users: ${error.message}`);
    const hit = data.users.find((u) => u.email?.toLowerCase() === address);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

const existing = await findUserByEmail(email);
let userId;

if (existing) {
  userId = existing.id;
  console.log(`→ ${email} already has an account — promoting it to administrator.`);
  const { error } = await supabase.auth.admin.updateUserById(userId, { app_metadata: { account_type: "admin" } });
  if (error) fail(`Could not update the account: ${error.message}`);
} else {
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? (await promptHidden("Choose a password for the administrator: "));
  if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) fail("Use at least 10 characters with letters and at least one number.");
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { account_type: "admin", full_name: name || email.split("@")[0], ...(username ? { username } : {}) },
    user_metadata: { full_name: name || email.split("@")[0] },
  });
  if (error || !data.user) fail(`Could not create the account: ${error?.message ?? "unknown error"}`);
  userId = data.user.id;
  console.log(`→ Created ${email}.`);
}

// The role table is the source of truth (the signup trigger sets it for new
// accounts; this makes promotion of an existing account explicit).
const { error: roleError } = await supabase.from("user_roles").update({ role: "admin" }).eq("user_id", userId);
if (roleError) fail(`Could not grant the administrator role: ${roleError.message}`);
if (name) await supabase.from("profiles").update({ full_name: name }).eq("id", userId);

await supabase.rpc("write_audit", {
  p_actor: null,
  p_action: "account.role_changed",
  p_entity_type: "account",
  p_entity_id: userId,
  p_event: null,
  p_details: { to: "admin", via: "bootstrap-admin script" },
  p_reason: "Administrator bootstrap",
  p_ip: null,
  p_user_agent: "scripts/bootstrap-admin.mjs",
});

console.log(`✔ ${email} is an administrator. Sign in at /admin/login and turn on two-factor authentication in Settings.`);
