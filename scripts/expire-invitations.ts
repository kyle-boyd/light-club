/**
 * Run the daily expiry job by hand: release invitations pending past the cooldown and
 * email each inviter their fresh link.   pnpm invitations:expire
 */
import "dotenv/config";
import { closeDb } from "../src/server/db/client";
import { runExpiryJob } from "../src/server/jobs";

runExpiryJob()
  .then((r) => console.log(`Released ${r.released}; emailed ${r.emailed}; email failures ${r.failed}.`))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
