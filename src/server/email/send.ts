/**
 * Sending email over SMTP (Gmail now; Resend or any provider later, by changing env vars).
 *
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM
 *
 * Without SMTP settings: in development, emails are printed to the console; in production,
 * sending reports failure and the pages say so. Every attempt is recorded in email_events,
 * without the message body (it contains invitation links).
 */
import nodemailer, { type Transporter } from "nodemailer";
import { config } from "@/lib/config";
import { getDb } from "../db/client";
import { emailEvents } from "../db/schema";
import type { IssuedLink } from "../invitations";
import { confirmationEmail, replacementLinkEmail, welcomeEmail, type Rendered } from "./templates";

export type SendResult = { ok: boolean };
type EmailType = "confirmation" | "welcome" | "welcome_reissue" | "extra_links" | "replacement_link";
type Refs = { memberId?: string; joinRequestId?: string };

let cached: Transporter | null | undefined;

function transporter(): Transporter | null {
  if (cached !== undefined) return cached;
  if (process.env.EMAIL_TRANSPORT === "json") {
    cached = nodemailer.createTransport({ jsonTransport: true }); // tests: renders, sends nothing
  } else if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    cached = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  } else {
    cached = null;
  }
  return cached;
}

/** For tests. */
export function resetTransportForTests() {
  cached = undefined;
}

async function record(type: EmailType, to: string, refs: Refs, ok: boolean, info: { id?: string; error?: string }) {
  try {
    await getDb()
      .insert(emailEvents)
      .values({
        type,
        toEmail: to,
        memberId: refs.memberId,
        joinRequestId: refs.joinRequestId,
        status: ok ? "sent" : "failed",
        providerMessageId: info.id,
        error: info.error?.slice(0, 500),
      });
  } catch (err) {
    console.error("could not record email event", err instanceof Error ? err.message : err);
  }
}

async function send(type: EmailType, to: string, msg: Rendered, refs: Refs = {}): Promise<SendResult> {
  const t = transporter();
  if (!t) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${msg.subject}\n${msg.text}\n`);
      await record(type, to, refs, true, { id: "dev-console" });
      return { ok: true };
    }
    await record(type, to, refs, false, { error: "SMTP is not configured" });
    return { ok: false };
  }
  try {
    const info = await t.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      replyTo: config.contactEmail,
      to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
    await record(type, to, refs, true, { id: info.messageId });
    return { ok: true };
  } catch (err) {
    // SMTP errors describe the connection, not the message, so they're safe to keep.
    const error = err instanceof Error ? err.message : String(err);
    console.error(`email (${type}) failed`, error);
    await record(type, to, refs, false, { error });
    return { ok: false };
  }
}

export const sendConfirmationEmail = (to: string, name: string, confirmUrl: string, joinRequestId?: string) =>
  send("confirmation", to, confirmationEmail(name, confirmUrl), { joinRequestId });

export const sendWelcomeEmail = (to: string, name: string, links: IssuedLink[], memberId?: string) =>
  send("welcome", to, welcomeEmail(name, links), { memberId });

export const sendReissuedLinksEmail = (to: string, name: string, links: IssuedLink[], memberId?: string) =>
  send("welcome_reissue", to, welcomeEmail(name, links, { kind: "reissued" }), { memberId });

export const sendExtraLinksEmail = (to: string, name: string, links: IssuedLink[], memberId?: string) =>
  send("extra_links", to, welcomeEmail(name, links, { kind: "extra" }), { memberId });

export const sendReplacementLinkEmail = (to: string, inviterName: string, link: IssuedLink, memberId?: string) =>
  send("replacement_link", to, replacementLinkEmail(inviterName, link), { memberId });
