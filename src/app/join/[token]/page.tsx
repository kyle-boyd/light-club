import type { Metadata } from "next";
import { join } from "@/content/site";
import { config } from "@/lib/config";
import { inspectInvitation, type InvitationState } from "@/server/invitations";
import { allow } from "@/server/rate-limit";
import { JoinShell } from "@/components/join/JoinShell";
import { JoinForm } from "@/components/join/JoinForm";
import { StateMessage } from "@/components/join/StateMessage";
import type { JoinProblem } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your invitation · Light Club", robots: { index: false, follow: false } };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const contactEmail = config.contactEmail;

  let result: InvitationState | { state: "rateLimited" | "error" };
  try {
    result = (await allow("viewInvitation")) ? await inspectInvitation(token) : { state: "rateLimited" };
  } catch (err) {
    console.error("inspectInvitation failed", err instanceof Error ? err.message : err);
    result = { state: "error" };
  }

  if (result.state !== "valid") {
    return (
      <JoinShell label={join.label}>
        <StateMessage problem={result.state as JoinProblem} contactEmail={contactEmail} />
      </JoinShell>
    );
  }

  return (
    <JoinShell label={join.label}>
      <p className="invited-by">{join.invitedBy(result.inviterName)}</p>
      <h1 className="page-h">
        {join.headline.before}
        <em>{join.headline.accent}</em>
      </h1>
      <p>{join.intro}</p>
      <ol className="commitment">
        {join.commitment.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <JoinForm token={token} contactEmail={contactEmail} />
    </JoinShell>
  );
}
