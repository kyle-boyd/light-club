"use client";

import { Analytics } from "@vercel/analytics/next";
import { redactAnalyticsUrl } from "@/lib/analytics-redact";

/**
 * Vercel Web Analytics: anonymous page counts, no cookies. Tokens are stripped from
 * join/confirm addresses and admin pages are excluded before anything is sent.
 */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = redactAnalyticsUrl(event.url);
        return url ? { ...event, url } : null;
      }}
    />
  );
}
