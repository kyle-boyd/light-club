# Light Club

A small invitation-only site: explain the commitment, accept an invitation, issue five
invitation links. The community itself lives in group texts, not here.

Next.js (App Router) · Postgres · Drizzle ORM · Vitest.

## Local setup

```bash
pnpm install
cp .env.example .env        # then set DATABASE_URL
pnpm db:migrate             # create tables
pnpm dev                    # http://localhost:3000
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm db:migrate` | Apply migrations in `drizzle/` to `DATABASE_URL`. |
| `pnpm db:generate` | After editing `src/server/db/schema.ts`, write a new migration. |
| `pnpm test` | Run the business-rule tests against a real Postgres (`TEST_DATABASE_URL`, default `postgres://postgres@localhost:5433/lightclub_test`). The test database is wiped on every run. |
| `pnpm seed:founder "Name" email` | Create a founding member with their own circle and five links. How the first people get in. Links are printed once. |
| `pnpm invitations:expire` | Run the daily expiry job by hand (Vercel Cron runs it automatically). |
| `pnpm admin <command>` | Operator tools; see "Operations" below. |

## How joining works

1. Someone opens `/join/<token>`. Nothing is reserved yet.
2. They submit name, email and the commitment. The invitation becomes **pending** and a
   confirmation link is emailed. No member exists yet.
3. They click the confirmation link. In one transaction: the member is created, joins the
   inviter's circle, the invitation is **consumed**, and the member gets their own new
   circle with five fresh invitation links (shown once, then emailed).
4. A pending invitation not confirmed within `INVITATION_COOLDOWN_DAYS` expires; its slot
   gets a fresh link and the old one stops working.

Rules live in `src/server/invitations.ts`; the schema and its database-level constraints in
`src/server/db/schema.ts`. Tokens are 256-bit random values; only SHA-256 hashes are stored,
so links can't be recovered later, only reissued.

## Going live (Vercel + Supabase + Gmail)

Set these in Vercel → Project → Settings → Environment Variables (Production), then redeploy.
Never paste them into chat or commit them.

1. **Database (Supabase).** Project Settings → Database → Connection string → **Transaction pooler**
   (port 6543). Replace `[YOUR-PASSWORD]` and set it as `DATABASE_URL`. The next deploy runs the
   migrations automatically.
2. **Email (Gmail).** On the Gmail account you'll send from: turn on 2-Step Verification, then
   create an app password (Google Account → Security → App passwords). Set
   `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<the address>`,
   `SMTP_PASSWORD=<the 16-character app password>`, `EMAIL_FROM="Light Club <the address>"`.
   If sends fail from Vercel, check that account's security alerts and approve the sign-in.
3. **Links.** `APP_URL=https://<your-project>.vercel.app` and `CONTACT_EMAIL`.
4. **Daily job.** `CRON_SECRET=<any long random string>`. `vercel.json` schedules
   `/api/cron/expire-invitations` daily; Vercel sends the secret automatically.
5. **First members.** From a computer with this repo, run
   `DATABASE_URL=<the Supabase URL> APP_URL=<site URL> pnpm seed:founder "Name" email`.

Gmail allows roughly 500 emails a day and sends from a @gmail.com address. Moving to a domain
later (e.g. via Resend) only changes the SMTP variables.

## Operations

Run with the production `DATABASE_URL` (and SMTP settings, for commands that email):

| Command | Use it when |
| --- | --- |
| `pnpm admin find <email>` | Someone asks what's going on: shows who invited them, their circles, each link's status, and recent emails. |
| `pnpm admin resend-links <email>` | Someone lost their welcome email. Their unused links are replaced (old ones stop working) and the new ones emailed. |
| `pnpm admin revoke <invitationId> --replace --email` | A link leaked or is being abused. The slot gets a fresh link, emailed to the inviter. Get the id from `find`. |
| `pnpm admin deactivate <email>` | Someone asks to leave. Their unused links stop working. |
| `pnpm admin forget <email>` | Someone asks for their data to be deleted. Deactivates and anonymises them. |
| `pnpm admin email-failures [days]` | Checking whether emails are going out. |

Every email attempt is logged in `email_events` (without the message body, which contains links).

## Database hosting (Supabase)

Any Postgres works. With Supabase, use only the database:

- Use the **Transaction pooler** connection string (port 6543) as `DATABASE_URL` on Vercel.
- Migration `0001_lock_public_api` turns on row-level security with no policies on every
  table, so Supabase's public REST API can't read anything. The app connects as the table
  owner and isn't affected. Don't add policies or use the Supabase client libraries.
- Free projects pause after a period of inactivity; a paused project makes the site's join
  pages fail until it's resumed.
