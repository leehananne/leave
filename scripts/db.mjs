#!/usr/bin/env node
/**
 * Applies the SQL in supabase/migrations/ to the Supabase database, with the Supabase CLI.
 *
 *   npm run db:status   which migrations the database already has
 *   npm run db:check    what db:push would apply (dry run, changes nothing)
 *   npm run db:push     apply the missing migrations (asks before applying)
 *
 * Reads from .env.local (never committed):
 *   SUPABASE_DB_URL       Supabase → Connect → Session pooler URI, pasted as is (placeholder included)
 *   SUPABASE_DB_PASSWORD  your database password, as typed; this script percent-encodes it into the URL
 * Or put the password in SUPABASE_DB_URL yourself, percent-encoded, and leave SUPABASE_DB_PASSWORD out.
 * No `supabase login` or `link` needed.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const COMMANDS = {
  status: ["migration", "list"],
  check: ["db", "push", "--dry-run"],
  push: ["db", "push"],
};
// Supabase has shown both [YOUR-PASSWORD] and [YOUR-DATABASE-PASSWORD] in its connection strings.
const PLACEHOLDER = /\[YOUR-(?:DATABASE-)?PASSWORD\]/;

const cmd = process.argv[2];
if (!(cmd in COMMANDS)) {
  console.error(`Usage: node scripts/db.mjs <${Object.keys(COMMANDS).join("|")}>`);
  process.exit(2);
}

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

let url = process.env.SUPABASE_DB_URL?.trim();
const password = process.env.SUPABASE_DB_PASSWORD;
if (!url) {
  fail(
    "SUPABASE_DB_URL is not set.\n" +
      "Add it to .env.local: Supabase → your project → Connect → Session pooler → copy the URI.\n" +
      "Then add SUPABASE_DB_PASSWORD with your database password (Project Settings → Database to reset it).",
  );
}
if (PLACEHOLDER.test(url)) {
  if (!password) fail("SUPABASE_DB_URL still has the password placeholder. Add SUPABASE_DB_PASSWORD to .env.local.");
  url = url.replace(PLACEHOLDER, encodeURIComponent(password));
} else if (password) {
  fail("Set SUPABASE_DB_PASSWORD or put the password in SUPABASE_DB_URL, not both. Keep the placeholder in the URL.");
}

let host;
try {
  const u = new URL(url);
  if (!/^postgres(ql)?:$/.test(u.protocol) || !u.hostname) throw new Error();
  host = u.host;
} catch {
  fail(
    "SUPABASE_DB_URL isn't a valid postgresql:// URL. If you typed the password into it,\n" +
      "a character such as @ : / # ? may need encoding: put the placeholder back and use SUPABASE_DB_PASSWORD.",
  );
}
console.log(`supabase ${COMMANDS[cmd].join(" ")} → ${host}`);

// Run the CLI's own launcher with this Node, so it works on Windows too (no shell, no npx.cmd).
// The URL holds the password, so it goes to the CLI as an argument and is never printed.
const cli = fileURLToPath(new URL("../node_modules/supabase/dist/supabase.js", import.meta.url));
if (!existsSync(cli)) fail("The Supabase CLI isn't installed. Run npm install first.");
const run = spawnSync(process.execPath, [cli, ...COMMANDS[cmd], "--db-url", url], { stdio: "inherit" });
process.exit(run.status ?? 1);
