/**
 * Create a founding member: their own circle and five invitation links.
 * This is how the first people get in, since joining otherwise needs an invitation.
 *
 *   pnpm seed:founder "Display Name" founder@example.com
 *
 * The links are printed once. Only hashes are stored, so save them somewhere safe.
 */
import "dotenv/config";
import { closeDb } from "../src/server/db/client";
import { createFounder } from "../src/server/invitations";

async function main() {
  const [displayName, email] = process.argv.slice(2);
  if (!displayName || !email) {
    console.error('Usage: pnpm seed:founder "Display Name" email@example.com');
    process.exit(1);
  }
  const { member, links } = await createFounder({ displayName, email });
  console.log(`Created ${member.displayName} <${member.email}>.\n\nTheir five invitation links (shown once):`);
  for (const l of links) console.log(`  ${l.slot}. ${l.url}`);
}

main()
  .catch((err) => {
    const msg = String(err?.cause?.message ?? err?.message ?? err);
    console.error(msg.includes("members_email_normalized_key") ? "That email is already a member." : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
