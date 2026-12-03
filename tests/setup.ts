import { afterAll, beforeEach } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";

beforeEach(async () => {
  await getDb().execute(
    sql.raw("truncate email_events, join_requests, circle_memberships, invitations, circles, members, rate_limits restart identity cascade"),
  );
});

afterAll(async () => {
  await closeDb();
});
