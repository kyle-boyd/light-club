import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

/** Page frame for the join flow: same header, index column and reading column as the home page. */
export function JoinShell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="s join-page">
          <div className="wrap row">
            <p className="index mono">{label}</p>
            <div className="col">{children}</div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
