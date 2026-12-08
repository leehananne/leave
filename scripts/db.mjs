#!/usr/bin/env node
/**
 * Applies the SQL in supabase/migrations/ to the Supabase database, with the Supabase CLI.
 *
 *   npm run db:status   which migrations the database already has
 *   npm run db:check    what db:push would apply (dry run, changes nothing)
 *   npm run db:push     apply the missing migrations (asks before applying)
 *
 * Reads SUPABASE_DB_URL from .env.local (never committed): the Session pooler connection string from
 * Supabase → Connect, with your database password filled in. No `supabase login` or `link` needed.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const COMMANDS = {
  status: ["migration", "list"],
  check: ["db", "push", "--dry-run"],
  push: ["db", "push"],
};

const cmd = process.argv[2];
if (!(cmd in COMMANDS)) {
  console.error(`Usage: node scripts/db.mjs <${Object.keys(COMMANDS).join("|")}>`);
  process.exit(2);
}

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error(
    "SUPABASE_DB_URL is not set.\n" +
      "Add it to .env.local: Supabase → your project → Connect → Session pooler → copy the URI,\n" +
      "and replace [YOUR-PASSWORD] with the database password (Project Settings → Database to reset it).",
  );
  process.exit(1);
}
if (url.includes("[YOUR-PASSWORD]")) {
  console.error("SUPABASE_DB_URL still contains [YOUR-PASSWORD]: put your database password in its place.");
  process.exit(1);
}

let host = "the database";
try {
  host = new URL(url).host;
} catch {
  console.error("SUPABASE_DB_URL isn't a valid postgresql:// URL.");
  process.exit(1);
}
console.log(`supabase ${COMMANDS[cmd].join(" ")} → ${host}`);

// The URL holds the password, so it goes to the CLI as an argument and is never printed.
const run = spawnSync("npx", ["supabase", ...COMMANDS[cmd], "--db-url", url], { stdio: "inherit" });
process.exit(run.status ?? 1);
