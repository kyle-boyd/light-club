import type { Metadata } from "next";
import Link from "next/link";
import { findMember, overview, recentEmailFailures } from "@/server/admin";
import { adminConfigured, isAdmin } from "@/server/admin-auth";
import { AdminForm } from "./AdminForm";
import {
  createFounderAction,
  deactivateAction,
  forgetAction,
  giveMoreLinksAction,
  loginAction,
  logoutAction,
  resendLinksAction,
  revokeAction,
  runExpiryAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · Light Club", robots: { index: false, follow: false } };

const fmt = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="admin">
      <div className="wrap">
        <p className="admin-top mono">
          <Link href="/">Light Club</Link> · Admin
        </p>
        {children}
      </div>
    </main>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  if (!adminConfigured()) {
    return (
      <Shell>
        <h1 className="page-h">Admin isn&apos;t set up.</h1>
        <p>Set <code>ADMIN_PASSWORD</code> (at least 12 characters) in your Vercel environment variables, then redeploy.</p>
      </Shell>
    );
  }

  if (!(await isAdmin())) {
    return (
      <Shell>
        <h1 className="page-h">Sign in</h1>
        <AdminForm action={loginAction} submit="Sign in">
          <div className="field">
            <label htmlFor="password">Admin password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
        </AdminForm>
      </Shell>
    );
  }

  const { email } = await searchParams;
  const [stats, failures, found] = await Promise.all([
    overview(),
    recentEmailFailures(7),
    email ? findMember(email) : Promise.resolve(undefined),
  ]);

  return (
    <Shell>
      <div className="admin-head">
        <h1 className="page-h">Admin</h1>
        <form action={logoutAction}>
          <button className="b2 copy" type="submit">Sign out</button>
        </form>
      </div>

      <dl className="admin-stats">
        <div><dt className="mono">Members</dt><dd>{stats.members}</dd></div>
        <div><dt className="mono">Joined (7d)</dt><dd>{stats.joined_7d}</dd></div>
        <div><dt className="mono">Unused links</dt><dd>{stats.unused_links}</dd></div>
        <div><dt className="mono">Pending invitations</dt><dd>{stats.pending_invitations}</dd></div>
        <div><dt className="mono">Failed emails (7d)</dt><dd>{stats.failed_emails_7d}</dd></div>
      </dl>

      <section className="admin-card" aria-labelledby="find-h">
        <h2 id="find-h">Find a member</h2>
        <form method="get" className="admin-form inline">
          <div className="field">
            <label htmlFor="find-email">Email</label>
            <input id="find-email" name="email" type="email" defaultValue={email ?? ""} required />
          </div>
          <button className="b1" type="submit">Find</button>
        </form>

        {email && !found ? <p className="admin-err">No member with that email.</p> : null}
        {found ? (
          <div className="admin-member">
            <p>
              <b>{found.member.name}</b> · {found.member.email} · {found.member.status} · joined {fmt(found.member.joined)}
              <br />
              Invited by: {found.invitedBy ? `${found.invitedBy.name} (${found.invitedBy.email})` : "nobody (founder)"}
            </p>

            <h3 className="mono">People they invited ({found.invited.length})</h3>
            <ul>
              {found.invited.length ? (
                found.invited.map((p) => (
                  <li key={p.email}>
                    {p.name} · {p.email} · joined {fmt(p.joined)}
                  </li>
                ))
              ) : (
                <li>Nobody yet</li>
              )}
            </ul>

            <h3 className="mono">Their invitation links</h3>
            <table className="admin-table">
              <thead>
                <tr><th>Slot</th><th>Status</th><th>Detail</th><th></th></tr>
              </thead>
              <tbody>
                {found.invitations.map((i) => (
                  <tr key={i.id}>
                    <td>{i.slot}</td>
                    <td>{i.status}</td>
                    <td>
                      {i.status === "consumed" ? `Used by ${i.acceptedBy}` : i.status === "pending" ? `Started ${fmt(i.pendingSince)}, expires ${fmt(i.expiresAt)}` : ""}
                    </td>
                    <td>
                      <AdminForm
                        action={revokeAction}
                        submit="Revoke + email new link"
                        showSubmit={i.status === "available" || i.status === "pending"}
                      >
                        <input type="hidden" name="invitationId" value={i.id} />
                      </AdminForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 className="mono">Recent emails</h3>
            <ul>
              {found.recentEmails.length ? (
                found.recentEmails.map((e, n) => (
                  <li key={n}>
                    {fmt(e.at)} · {e.type} · {e.status}
                    {e.error ? ` · ${e.error}` : ""}
                  </li>
                ))
              ) : (
                <li>None</li>
              )}
            </ul>

            <div className="admin-actions">
              <AdminForm action={giveMoreLinksAction} submit="Give 5 more links">
                <input type="hidden" name="email" value={found.member.email} />
              </AdminForm>
              <AdminForm action={resendLinksAction} submit="Replace unused links and email them">
                <input type="hidden" name="email" value={found.member.email} />
              </AdminForm>
              <AdminForm action={deactivateAction} submit="Deactivate" danger>
                <input type="hidden" name="email" value={found.member.email} />
                <label className="admin-check">
                  <input type="checkbox" name="confirm" /> Their unused links will stop working.
                </label>
              </AdminForm>
              <AdminForm action={forgetAction} submit="Delete their details" danger>
                <input type="hidden" name="email" value={found.member.email} />
                <div className="field">
                  <label htmlFor="typed">Type their email to confirm deletion</label>
                  <input id="typed" name="typed" type="email" autoComplete="off" />
                </div>
              </AdminForm>
            </div>
          </div>
        ) : null}
      </section>

      <section className="admin-card" aria-labelledby="founder-h">
        <h2 id="founder-h">Add a founding member</h2>
        <p className="dim">For the first people in. They get five links, emailed and shown here once. Use “Give 5 more links” on a member for more.</p>
        <AdminForm action={createFounderAction} submit="Create founder">
          <div className="field">
            <label htmlFor="f-name">First name</label>
            <input id="f-name" name="displayName" required maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="f-email">Email</label>
            <input id="f-email" name="email" type="email" required />
          </div>
        </AdminForm>
      </section>

      <section className="admin-card" aria-labelledby="jobs-h">
        <h2 id="jobs-h">Expired invitations</h2>
        <p className="dim">Runs daily on its own. Use this to run it now.</p>
        <AdminForm action={runExpiryAction} submit="Run now" />
      </section>

      <section className="admin-card" aria-labelledby="fail-h">
        <h2 id="fail-h">Failed emails (last 7 days)</h2>
        {failures.length ? (
          <table className="admin-table">
            <thead>
              <tr><th>When</th><th>Type</th><th>To</th><th>Error</th></tr>
            </thead>
            <tbody>
              {failures.map((f, n) => (
                <tr key={n}>
                  <td>{fmt(f.at)}</td><td>{f.type}</td><td>{f.to}</td><td>{f.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>None.</p>
        )}
      </section>
    </Shell>
  );
}
