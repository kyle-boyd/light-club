"use server";

import { sendConfirmationEmail, sendWelcomeEmail } from "@/server/email/send";
import { confirmJoin, startJoin, type IssuedLink } from "@/server/invitations";
import { allow } from "@/server/rate-limit";
import type { FieldErrors } from "@/server/validation";

/** Problems the pages explain with a calm message (keys of `join.states`). */
export type JoinProblem =
  | "invalid"
  | "used"
  | "expired"
  | "pending"
  | "full"
  | "emailTaken"
  | "confirmInvalid"
  | "confirmExpired"
  | "alreadyConfirmed"
  | "rateLimited"
  | "emailFailed"
  | "error";

export type StartJoinState =
  | { status: "idle" }
  | { status: "sent"; email: string; resent: boolean }
  | { status: "fix"; errors: FieldErrors; values: { displayName: string; email: string } }
  | { status: "problem"; problem: JoinProblem };

export async function startJoinAction(token: string, _prev: StartJoinState, form: FormData): Promise<StartJoinState> {
  const values = {
    displayName: String(form.get("displayName") ?? ""),
    email: String(form.get("email") ?? ""),
  };
  try {
    if (!(await allow("startJoin"))) return { status: "problem", problem: "rateLimited" };
    const r = await startJoin(token, { ...values, commitment: form.get("commitment") });
    switch (r.status) {
      case "confirmation_needed": {
        const sent = await sendConfirmationEmail(r.email, r.displayName, r.confirmUrl, r.joinRequestId);
        if (!sent.ok) return { status: "problem", problem: "emailFailed" };
        return { status: "sent", email: r.email, resent: r.resent };
      }
      case "invalid_input":
        return { status: "fix", errors: r.errors, values };
      case "email_taken":
        // Keep the form so a mistyped address can be fixed.
        return { status: "fix", errors: { email: "That email is already in Light Club. Each person joins once." }, values };
      default:
        return { status: "problem", problem: r.status };
    }
  } catch (err) {
    console.error("startJoinAction failed", err instanceof Error ? err.message : err);
    return { status: "problem", problem: "error" };
  }
}

export type ConfirmJoinState =
  | { status: "idle" }
  | { status: "joined"; displayName: string; links: IssuedLink[]; emailed: boolean }
  | { status: "problem"; problem: JoinProblem };

export async function confirmJoinAction(token: string, _prev: ConfirmJoinState): Promise<ConfirmJoinState> {
  try {
    if (!(await allow("confirmJoin"))) return { status: "problem", problem: "rateLimited" };
    const r = await confirmJoin(token);
    switch (r.status) {
      case "joined": {
        // The join already happened. If the email fails, the links on screen are the backup.
        const sent = await sendWelcomeEmail(r.member.email, r.member.displayName, r.links, r.member.id).catch(() => ({ ok: false }));
        if (!sent.ok) console.error("welcome email not sent", { memberId: r.member.id });
        return { status: "joined", displayName: r.member.displayName, links: r.links, emailed: sent.ok };
      }
      case "already_confirmed":
        return { status: "problem", problem: "alreadyConfirmed" };
      case "email_taken":
        return { status: "problem", problem: "emailTaken" };
      case "full":
        return { status: "problem", problem: "full" };
      case "expired":
        return { status: "problem", problem: "confirmExpired" };
      default:
        return { status: "problem", problem: "confirmInvalid" };
    }
  } catch (err) {
    console.error("confirmJoinAction failed", err instanceof Error ? err.message : err);
    return { status: "problem", problem: "error" };
  }
}
