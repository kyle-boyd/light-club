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
                <li>The first name and email address you give us.</li>
                <li>When you accepted the commitment.</li>
                <li>Which invitation you used, and so who invited you and which circle you joined.</li>
                <li>A record of the emails we send you (type, time, and whether it went through), not their contents.</li>
                <li>
                  To stop abuse, a scrambled (one-way hashed) version of your connection&apos;s IP address, kept for about two
                  days.
                </li>
              </ul>

              <h2>Why</h2>
              <p>
                To send you a confirmation link and your five invitation links, to make sure each link is used once, and to
                keep circles to six people.
              </p>

              <h2>What we don&apos;t do</h2>
              <ul>
                <li>No tracking of your phone, screen time, or check-ins. Those stay in your group text.</li>
                <li>No advertising trackers. We count page visits anonymously, with no cookies and no tracking across sites; invitation links are never recorded.</li>
                <li>No newsletters, reminders, or marketing emails.</li>
                <li>No public member list. Nobody can look you up here.</li>
                <li>No selling or sharing your information.</li>
              </ul>

              <h2>Who processes it</h2>
              <p>
                The site is hosted on Vercel, the database on Supabase, and emails are sent through Gmail. They store data
                only to run the service for us.
              </p>

              <h2>Changes and deletion</h2>
              <p>
                Want your details corrected or deleted? Email{" "}
                <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a> and a human will sort it out. Deleting your details removes your name and email; your
                invitation links stop working.
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
