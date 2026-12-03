"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deactivate, forget, giveMoreLinks, resendLinks, revoke } from "@/server/admin";
import { endSession, passwordMatches, requireAdmin, startSession } from "@/server/admin-auth";
import { sendWelcomeEmail } from "@/server/email/send";
import { createFounder, type IssuedLink } from "@/server/invitations";
import { runExpiryJob } from "@/server/jobs";
import { allow } from "@/server/rate-limit";

export type AdminResult = { ok: boolean; message: string; links?: IssuedLink[] } | null;

const fail = (message: string): AdminResult => ({ ok: false, message });
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function loginAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  if (!(await allow("adminLogin"))) return fail("Too many attempts. Try again in an hour.");
  if (!passwordMatches(String(form.get("password") ?? ""))) return fail("That password isn't right.");
  await startSession();
  redirect("/admin");
}

export async function logoutAction() {
  await endSession();
  redirect("/admin");
}

export async function createFounderAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  try {
    const f = await createFounder({ displayName: str(form, "displayName"), email: str(form, "email") });
    const sent = await sendWelcomeEmail(f.member.email, f.member.displayName, f.links, f.member.id);
    revalidatePath("/admin");
    return {
      ok: true,
      message: `Created ${f.member.displayName}. Welcome email ${sent.ok ? "sent" : "NOT sent (check email settings)"}. Links below are shown once.`,
      links: f.links,
    };
  } catch (err) {
    const msg = String((err as { cause?: { message?: string } })?.cause?.message ?? (err as Error)?.message ?? err);
    if (msg.includes("members_email_normalized_key")) return fail("That email is already a member.");
    if (msg.startsWith("Invalid founder details")) return fail("Check the name and email.");
    console.error("createFounderAction failed", msg);
    return fail("Something went wrong. Nothing was created.");
  }
}

export async function resendLinksAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const r = await resendLinks(str(form, "email"));
  if (!r.found) return fail("No member with that email.");
  if (!r.links.length) return fail("They have no unused links to replace.");
  revalidatePath("/admin");
  return { ok: true, message: `Issued ${r.links.length} new link(s). Emailed: ${r.emailed ? "yes" : "NO"}.`, links: r.links };
}

export async function giveMoreLinksAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const r = await giveMoreLinks(str(form, "email"));
  if (!r.found) return fail("No member with that email.");
  if (!r.links.length) return fail("They're deactivated, so no links were added.");
  revalidatePath("/admin");
  return { ok: true, message: `Added ${r.links.length} links. Emailed: ${r.emailed ? "yes" : "NO"}. Shown once below.`, links: r.links };
}

export async function revokeAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const r = await revoke(str(form, "invitationId"), { replace: true, email: true });
  revalidatePath("/admin");
  if (!r.revoked) return fail("Nothing revoked: that link is already used, expired or revoked.");
  return { ok: true, message: "Revoked. A fresh link for that slot was emailed to the inviter." };
}

export async function deactivateAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  if (form.get("confirm") !== "on") return fail("Tick the box to confirm.");
  const r = await deactivate(str(form, "email"));
  revalidatePath("/admin");
  return r.found ? { ok: true, message: "Deactivated. Their unused links no longer work." } : fail("No member with that email.");
}

export async function forgetAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  if (str(form, "typed").toLowerCase() !== str(form, "email").toLowerCase()) {
    return fail("Type their email address exactly to confirm deletion.");
  }
  const r = await forget(str(form, "email"));
  revalidatePath("/admin");
  return r.found ? { ok: true, message: "Deactivated and anonymised." } : fail("No member with that email.");
}

export async function runExpiryAction(_prev: AdminResult): Promise<AdminResult> {
  await requireAdmin();
  const r = await runExpiryJob();
  revalidatePath("/admin");
  return { ok: true, message: `Released ${r.released}; emailed ${r.emailed}; email failures ${r.failed}.` };
}
