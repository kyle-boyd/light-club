/**
 * Apply database migrations: `pnpm db:migrate` (uses DATABASE_URL).
 * With --if-configured (used by the build), it skips quietly when DATABASE_URL isn't set.
 */
import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { closeDb, getDb } from "../src/server/db/client";

/** Describe DATABASE_URL without revealing the password, to make paste mistakes obvious. */
function describe(url: string): string {
  try {
    const u = new URL(url.trim());
    return `host=${u.hostname || "(none)"} port=${u.port || "(default)"} user=${decodeURIComponent(u.username) || "(none)"} password=${u.password ? "set" : "MISSING"} db=${u.pathname.slice(1) || "(none)"}`;
  } catch {
    return "not a valid URL (check for quotes, spaces, or a 'DATABASE_URL=' prefix)";
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url && process.argv.includes("--if-configured")) {
    console.log("DATABASE_URL not set; skipping migrations.");
    return;
  }
  console.log(`DATABASE_URL: ${describe(url ?? "")}`);
  if (url && !/@/.test(url)) {
    throw new Error(
      "DATABASE_URL has no '@host' part. It looks cut off after the username. Paste the full connection string: postgresql://USER:PASSWORD@HOST:6543/postgres",
    );
  }
  await migrate(getDb(), { migrationsFolder: "drizzle" });
  console.log("Migrations applied.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
