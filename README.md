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
| `pnpm invitations:expire` | Release invitations pending longer than the cooldown and print their replacement links. Run daily (Phase 4 adds a scheduled job and emails the links). |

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

## Database hosting (Supabase)

Any Postgres works. With Supabase, use only the database:

- Use the **Transaction pooler** connection string (port 6543) as `DATABASE_URL` on Vercel.
- Migration `0001_lock_public_api` turns on row-level security with no policies on every
  table, so Supabase's public REST API can't read anything. The app connects as the table
  owner and isn't affected. Don't add policies or use the Supabase client libraries.
- Free projects pause after a period of inactivity; a paused project makes the site's join
  pages fail until it's resumed.
