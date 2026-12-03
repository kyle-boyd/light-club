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
| `pnpm seed:founder "Name" email` | Create a founding member with five links. How the first people get in. Links are printed once. |
| `pnpm invitations:expire` | Run the daily expiry job by hand (Vercel Cron runs it automatically). |
| `pnpm admin <command>` | Operator tools; see "Operations" below. |

## Groups ("circles")

Circles are group texts people start themselves with the people they invite. The site can't see
them, so it doesn't model or limit them: it tracks invitations and who invited whom. The copy
suggests keeping groups small (six is plenty). Members start with five links; an admin can give
anyone more from `/admin`. The `circles` and `circle_memberships` tables hold only data from before
this decision and aren't written to.

## How joining works

1. Someone opens `/join/<token>`. Nothing is reserved yet.
2. They submit name, email and the commitment. The invitation becomes **pending** and a
   confirmation link is emailed. No member exists yet.
3. They click the confirmation link. In one transaction: the member is created, joins the
   inviter is recorded, the invitation is **consumed**, and the member gets five fresh
   invitation links (shown once, then emailed).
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
5. **Admin.** `ADMIN_PASSWORD=<12+ characters>`. After deploying, open `/admin`, sign in, and use
   **Add a founding member** for the first people. They get their welcome email with five links.
6. **Check it.** Create a founder with your own email, open one of the links in a private window,
   join with a second address, and confirm both emails arrive.

Gmail allows roughly 500 emails a day and sends from a @gmail.com address. Moving to a domain
later (e.g. via Resend) only changes the SMTP variables.

## Operations

Day to day, use **`/admin`** (password-protected): headline numbers, find a member (who invited them,
who they invited, each link's status, recent emails), give someone 5 more links, replace someone's
unused links and email them,
revoke a leaked link (the slot gets a fresh link, emailed to the inviter), deactivate, delete
someone's details on request, add founders, run the expiry job, and see failed emails.

The same tools exist on the command line, run with the production `DATABASE_URL` and SMTP settings:
`pnpm admin find|resend-links|revoke|deactivate|forget|email-failures …` (see `scripts/admin.ts`)
and `pnpm seed:founder "Name" email`.

Every email attempt is logged in `email_events` (without the message body, which contains links).

## Database hosting (Supabase)

Any Postgres works. With Supabase, use only the database:

- Use the **Transaction pooler** connection string (port 6543) as `DATABASE_URL` on Vercel.
- Migration `0001_lock_public_api` turns on row-level security with no policies on every
  table, so Supabase's public REST API can't read anything. The app connects as the table
  owner and isn't affected. Don't add policies or use the Supabase client libraries.
- Free projects pause after a period of inactivity; a paused project makes the site's join
  pages fail until it's resumed.

## Security and privacy notes

- Invitation and confirmation tokens are 256-bit random values; only SHA-256 hashes are stored.
- `Referrer-Policy: no-referrer` keeps token URLs from leaking to other sites; join and admin pages
  are `no-store` and `noindex`.
- Rate limits per hashed IP: 60 invitation views, 10 join submissions, 20 confirmations and 10 admin
  sign-ins per hour.
- Admin sessions are signed, HttpOnly, SameSite=Strict cookies scoped to `/admin`, valid 12 hours.
  Changing `ADMIN_PASSWORD` signs everyone out. Server actions are also origin-checked by Next.js.

## Known limitations

- **Tokens appear in hosting request logs.** Links are `/join/<token>`, so Vercel's request logs
  (visible only to the project owner) contain them. Moving tokens into the URL fragment would avoid
  this at the cost of a client-side lookup; not done for the MVP.
- **Gmail sending** caps at about 500 emails a day, sends from a @gmail.com address, and may need a
  sign-in approval the first time Vercel connects. Moving to a domain later only changes SMTP settings.
- **Supabase free projects pause** after inactivity; join pages fail until the project is resumed.
- **An email can join only once.**
- Links are shown once and emailed; they can't be recovered, only reissued.
