/**
 * Page addresses sent to analytics must never contain invitation or confirmation tokens,
 * and admin pages aren't counted at all. Query strings are dropped everywhere.
 */
export function redactAnalyticsUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const path = u.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  let safe = path;
  if (path.startsWith("/join/confirm/")) safe = "/join/confirm/[token]";
  else if (path.startsWith("/join/")) safe = "/join/[token]";
  else if (path.startsWith("/i/")) safe = "/i/[token]";
  return `${u.origin}${safe}`;
}
