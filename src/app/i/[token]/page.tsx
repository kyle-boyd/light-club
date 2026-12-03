import type { Metadata } from "next";
import JoinPage from "../../join/[token]/page";

/** Short invitation links (/i/<code>). Old /join/<token> links keep working too. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your invitation · Light Club", robots: { index: false, follow: false } };

export default JoinPage;
