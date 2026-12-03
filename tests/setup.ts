import { afterAll, beforeEach } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";

beforeEach(async () => {
  await getDb().execute(
    sql.raw("truncate join_requests, circle_memberships, invitations, circles, members restart identity cascade"),
  );
});

afterAll(async () => {
  await closeDb();
});
