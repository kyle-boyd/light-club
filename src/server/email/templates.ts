/**
 * Transactional emails. Plain, short, on-brand; no marketing. Every email has a
 * plain-text version, and anything a person typed (their name) is HTML-escaped.
 */
import { config } from "@/lib/config";
import type { IssuedLink } from "../invitations";

export type Rendered = { subject: string; text: string; html: string };

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const COMMITMENT = "Every morning, before looking at or using your phone, read a physical Bible and pray.";
const FRIDAY =
  "Every Friday morning, text your circle: how many of the last seven days you did it (0 to 7), and one prayer request about you. Then read theirs and actually pray for them.";

/** Minimal, email-client-safe HTML frame. */
function frame(bodyHtml: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#f4f0e8;">
<div style="max-width:560px;margin:0 auto;padding:40px 24px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#1b1815;">
<p style="margin:0 0 28px;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:20px;">Light <span style="color:#8a5a22;">Club</span></p>
${bodyHtml}
<p style="margin:36px 0 0;color:#6b645a;font-size:13px;">Light Club · Questions or want your details removed? Reply to this email or write to ${escapeHtml(config.contactEmail)}.</p>
</div></body></html>`;
}

const p = (html: string) => `<p style="margin:0 0 16px;">${html}</p>`;
const h = (html: string) =>
  `<h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-weight:normal;font-size:30px;line-height:1.15;">${html}</h1>`;
const button = (url: string, label: string) =>
  `<p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1b1815;color:#f4f0e8;text-decoration:none;padding:14px 22px;border-radius:12px;font-family:Menlo,Consolas,monospace;font-size:13px;letter-spacing:.08em;text-transform:uppercase;">${label}</a></p>`;
/** Each link labelled ("Invitation 6") with the short address shown in full, so it's easy to copy. */
const linkList = (links: IssuedLink[]) =>
  `<table role="presentation" style="border-collapse:collapse;margin:0 0 20px;width:100%;">${links
    .map(
      (l) =>
        `<tr><td style="padding:8px 14px 8px 0;white-space:nowrap;vertical-align:top;color:#6b645a;font-size:14px;">Invitation ${l.slot}</td>` +
        `<td style="padding:8px 0;font-family:Menlo,Consolas,monospace;font-size:14px;word-break:break-all;"><a href="${escapeHtml(l.url)}" style="color:#1b1815;">${escapeHtml(l.url)}</a></td></tr>`,
    )
    .join("")}</table>`;

export function confirmationEmail(name: string, confirmUrl: string): Rendered {
  const days = config.invitationCooldownDays;
  return {
    subject: "Confirm your email for Light Club",
    text: [
      `Hi ${name},`,
      "",
      "Open this link to confirm your email and finish joining Light Club:",
      confirmUrl,
      "",
      `The link works for ${days} days. If you didn't ask to join, ignore this email and nothing happens.`,
    ].join("\n"),
    html: frame(
      h("Confirm your email.") +
        p(`Hi ${escapeHtml(name)}, tap below to confirm your email and finish joining Light Club.`) +
        button(confirmUrl, "Confirm email") +
        p(`<span style="color:#6b645a;">Or paste this into your browser:<br><span style="word-break:break-all;">${escapeHtml(confirmUrl)}</span></span>`) +
        p(`<span style="color:#6b645a;">The link works for ${days} days. If you didn't ask to join, ignore this email and nothing happens.</span>`),
    ),
  };
}

export function welcomeEmail(
  name: string,
  links: IssuedLink[],
  opts: { kind?: "welcome" | "reissued" | "extra" } = {},
): Rendered {
  const kind = opts.kind ?? "welcome";
  const intro =
    kind === "reissued"
      ? "Here are fresh invitation links. They replace any unused links we sent you before; those no longer work."
      : kind === "extra"
        ? `Here are ${links.length} more invitation links. Your earlier links still work.`
        : "Welcome to Light Club. Here's everything you need.";
  return {
    subject:
      kind === "reissued"
        ? "Your new Light Club invitation links"
        : kind === "extra"
          ? `${links.length} more Light Club invitation links`
          : "You're in. Welcome to Light Club.",
    text: [
      `Hi ${name},`,
      "",
      intro,
      "",
      "The commitment:",
      COMMITMENT,
      "",
      "Fridays:",
      FRIDAY,
      "",
      `Your ${links.length === 1 ? "invitation link" : `${links.length} invitation links`}. Each works once. Send them however you like: by text, email, or in person. Then start a group text with the people who join. Keep it small; six is plenty.`,
      ...links.map((l) => `Invitation ${l.slot}: ${l.url}`),
      "",
      "Save this email. We only store scrambled versions of these links, so we can't show them to you again.",
    ].join("\n"),
    html: frame(
      h(kind === "reissued" ? "Fresh links." : kind === "extra" ? "More links." : "You're in.") +
        p(`Hi ${escapeHtml(name)},`) +
        p(escapeHtml(intro)) +
        p(`<b>The commitment.</b> ${COMMITMENT}`) +
        p(`<b>Fridays.</b> ${FRIDAY}`) +
        p(
          `<b>Your ${links.length} invitation links.</b> Each works once. Send them however you like: by text, email, or in person. Then start a group text with the people who join. Keep it small; six is plenty.`,
        ) +
        linkList(links) +
        p(`<b>Save this email.</b> We can't show these links to you again.`),
    ),
  };
}

export function replacementLinkEmail(inviterName: string, link: IssuedLink): Rendered {
  const days = config.invitationCooldownDays;
  return {
    subject: "A fresh Light Club invitation link",
    text: [
      `Hi ${inviterName},`,
      "",
      `Someone started joining with one of your invitation links but didn't finish within ${days} days, so we released it. That old link no longer works.`,
      "",
      `Here's a fresh one for the same spot (invitation ${link.slot}):`,
      link.url,
      "",
      "It works once, like the others.",
    ].join("\n"),
    html: frame(
      h("A fresh link.") +
        p(
          `Hi ${escapeHtml(inviterName)}, someone started joining with one of your invitation links but didn't finish within ${days} days, so we released it. That old link no longer works.`,
        ) +
        p(`Here's a fresh one for the same spot (invitation ${link.slot}):`) +
        linkList([link]) +
        p(`<span style="color:#6b645a;">It works once, like the others.</span>`),
    ),
  };
}
