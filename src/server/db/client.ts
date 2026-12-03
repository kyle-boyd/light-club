import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * One shared connection pool per process. In development Next.js reloads modules,
 * so the pool is cached on globalThis to avoid opening a new one on every change.
 */
function createDb(url: string) {
  const client = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    // Neon's pooled endpoint (PgBouncer, transaction mode) can't use prepared statements.
    prepare: false,
    onnotice: () => {},
  });
  return { client, db: drizzle(client, { schema }) };
}

type DbBundle = ReturnType<typeof createDb>;
const g = globalThis as unknown as { __lcDb?: DbBundle };

export function getDb() {
  if (!g.__lcDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__lcDb = createDb(url);
  }
  return g.__lcDb.db;
}

export async function closeDb() {
  if (g.__lcDb) {
    await g.__lcDb.client.end({ timeout: 5 });
    g.__lcDb = undefined;
  }
}

export type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
