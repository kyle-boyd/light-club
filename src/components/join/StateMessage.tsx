import Link from "next/link";
import { join } from "@/content/site";
import type { JoinProblem } from "@/app/join/actions";

/** A calm, human explanation of why a link or form didn't work. Safe in server and client components. */
export function StateMessage({ problem, contactEmail }: { problem: JoinProblem; contactEmail: string }) {
  const copy = join.states[problem];
  return (
    <div className="state" role="status">
      <h2>{copy.title}</h2>
      <p>{copy.body}</p>
      <p className="state-foot">
        {join.states.contact} <a href={`mailto:${contactEmail}`}>{contactEmail}</a> · <Link href="/">Back to Light Club</Link>
      </p>
    </div>
  );
}
