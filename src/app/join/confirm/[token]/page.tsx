import type { Metadata } from "next";
import { join } from "@/content/site";
import { config } from "@/lib/config";
import { inspectConfirmation } from "@/server/invitations";
import { JoinShell } from "@/components/join/JoinShell";
import { ConfirmPanel } from "@/components/join/ConfirmPanel";
import { StateMessage } from "@/components/join/StateMessage";
import type { JoinProblem } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm · Light Club", robots: { index: false, follow: false } };

/**
 * Opening this page changes nothing (email scanners open links automatically).
 * Joining happens only when the person taps the button.
 */
export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const contactEmail = config.contactEmail;

  let problem: JoinProblem | null = null;
  let displayName = "";
  try {
    const s = await inspectConfirmation(token);
    if (s.state === "invalid") problem = "confirmInvalid";
    else if (s.state === "expired") problem = "confirmExpired";
    else if (s.state === "already_confirmed") problem = "alreadyConfirmed";
    else if (s.state === "ready") displayName = s.displayName;
  } catch (err) {
    console.error("inspectConfirmation failed", err instanceof Error ? err.message : err);
    problem = "error";
  }

  return (
    <JoinShell label={join.label}>
      {problem ? (
        <StateMessage problem={problem} contactEmail={contactEmail} />
      ) : (
        <ConfirmPanel token={token} contactEmail={contactEmail} displayName={displayName} />
      )}
    </JoinShell>
  );
}
