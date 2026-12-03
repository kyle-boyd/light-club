/**
 * Light Club operator commands. Uses DATABASE_URL (and SMTP settings for emails).
 *
 *   pnpm admin find <email>                   who they are, who invited them, circles, links, emails
 *   pnpm admin resend-links <email>           new links for their unused slots, emailed to them
 *   pnpm admin give-links <email> [n]         n more links (default 5), emailed; old links keep working
 *   pnpm admin revoke <invitationId> [--replace] [--email]
 *   pnpm admin deactivate <email>             their unused/in-progress links stop working
 *   pnpm admin forget <email>                 deletion request: deactivate and anonymise
 *   pnpm admin email-failures [days]          failed sends in the last N days (default 7)
 *   pnpm seed:founder "Name" <email>          create a founding member (separate script)
 */
import "dotenv/config";
import { closeDb } from "../src/server/db/client";
import { deactivate, findMember, forget, giveMoreLinks, recentEmailFailures, resendLinks, revoke } from "../src/server/admin";

const [cmd, arg, ...rest] = process.argv.slice(2);
const flags = new Set(rest);

async function main() {
  switch (cmd) {
    case "find": {
      const r = await findMember(arg);
      console.log(r ? JSON.stringify(r, null, 2) : "No member with that email.");
      break;
    }
    case "resend-links": {
      const r = await resendLinks(arg);
      if (!r.found) console.log("No member with that email.");
      else if (!r.links.length) console.log("They have no unused links to replace.");
      else console.log(`Issued ${r.links.length} new link(s); emailed: ${r.emailed ? "yes" : "NO (see email-failures)"}.`);
      break;
    }
    case "give-links": {
      const r = await giveMoreLinks(arg, rest[0] ? Number(rest[0]) : undefined);
      if (!r.found) console.log("No member with that email.");
      else if (!r.links.length) console.log("They're deactivated; nothing added.");
      else console.log(`Added ${r.links.length} link(s); emailed: ${r.emailed ? "yes" : "NO"}.\n${r.links.map((l) => `  ${l.slot}. ${l.url}`).join("\n")}`);
      break;
    }
    case "revoke": {
      const r = await revoke(arg, { replace: flags.has("--replace"), email: flags.has("--email") });
      console.log(!r.revoked ? "Nothing revoked (not found, or already used/expired)." : r.replacement ? `Revoked. Replacement: ${r.replacement.url}` : "Revoked.");
      break;
    }
    case "deactivate":
      console.log((await deactivate(arg)).found ? "Deactivated." : "No member with that email.");
      break;
    case "forget":
      console.log((await forget(arg)).found ? "Deactivated and anonymised." : "No member with that email.");
      break;
    case "email-failures": {
      const rows = await recentEmailFailures(arg ? Number(arg) : 7);
      console.log(rows.length ? rows : "No failed emails.");
      break;
    }
    default:
      console.log("Commands: find, resend-links, give-links, revoke, deactivate, forget, email-failures. See scripts/admin.ts.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
