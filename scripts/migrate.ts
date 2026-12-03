/**
 * Apply database migrations: `pnpm db:migrate` (uses DATABASE_URL).
 * With --if-configured (used by the build), it skips quietly when DATABASE_URL isn't set.
 */
import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { closeDb, getDb } from "../src/server/db/client";

async function main() {
  if (!process.env.DATABASE_URL && process.argv.includes("--if-configured")) {
    console.log("DATABASE_URL not set; skipping migrations.");
    return;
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
