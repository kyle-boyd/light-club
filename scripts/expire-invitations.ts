/**
 * Release invitations that have been pending longer than INVITATION_COOLDOWN_DAYS.
 * Each gets a fresh replacement link for the same slot. Until email delivery is
 * wired up (Phase 4), the new links are printed here so an admin can pass them on.
 *
 *   pnpm invitations:expire
 */
import "dotenv/config";
import { closeDb } from "../src/server/db/client";
import { expireStalePending } from "../src/server/invitations";

async function main() {
  const replaced = await expireStalePending();
  if (!replaced.length) {
    console.log("No pending invitations past the cooldown.");
    return;
  }
  console.log(`Released ${replaced.length} invitation(s). New links:`);
  for (const r of replaced) console.log(`  ${r.inviterName} <${r.inviterEmail}>  slot ${r.link.slot}: ${r.link.url}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
