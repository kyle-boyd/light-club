import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { brand } from "@/content/site";
import { config } from "@/lib/config";

export const metadata: Metadata = { title: `Privacy · ${brand.name}` };

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="s">
          <div className="wrap row">
            <p className="index mono">Privacy</p>
            <div className="col prose">
              <h1 className="page-title">Privacy</h1>
              <p className="lede">Short version: we collect almost nothing, and we don&apos;t sell or share it.</p>

              <h2>What we collect</h2>
              <ul>
                <li>The name you give us.</li>
                <li>Your email address.</li>
                <li>When you accepted the commitment.</li>
                <li>Which invitation you used, and so who invited you and which circle you joined.</li>
              </ul>

              <h2>Why</h2>
              <p>
                To send you a confirmation email and your five invitation links, to keep each link from being used
                twice, and to keep circles to six people.
              </p>

              <h2>What we don&apos;t do</h2>
              <ul>
                <li>No tracking of your phone, screen time, or check-ins. Those stay in your group text.</li>
                <li>No newsletters, reminders, or marketing emails.</li>
                <li>No public member list. Nobody can look you up here.</li>
                <li>No selling or sharing your information.</li>
              </ul>

              <h2>Changes and deletion</h2>
              <p>
                Want your details corrected or deleted? Email{" "}
                <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a> and a human will sort it out.
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
