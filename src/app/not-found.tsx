import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="s join-page">
          <div className="wrap row">
            <p className="index mono">Not found</p>
            <div className="col state">
              <h1 className="page-h">
                Nothing <em>here.</em>
              </h1>
              <p>If someone sent you an invitation, check the link was copied whole.</p>
              <p>
                <Link href="/">Back to Light Club</Link>
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
