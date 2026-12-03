import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { createFounder, startJoin } from "@/server/invitations";

export const tokenOf = (url: string) => url.split("/").pop()!;

export async function founder(name = "Founder", email = "founder@example.com") {
  const f = await createFounder({ displayName: name, email });
  return { ...f, tokens: f.links.map((l) => tokenOf(l.url)) };
}

export const form = (name: string, email: string, commitment: unknown = true) => ({
  displayName: name,
  email,
  commitment,
});

/** Start a join and return the raw confirmation token. */
export async function start(token: string, name: string, email: string) {
  const r = await startJoin(token, form(name, email));
  if (r.status !== "confirmation_needed") throw new Error(`expected confirmation_needed, got ${r.status}`);
  return tokenOf(r.confirmUrl);
}

export async function q<T = Record<string, unknown>>(query: string): Promise<T[]> {
  return (await getDb().execute(sql.raw(query))) as unknown as T[];
}
