"use client";

import { useActionState, useState } from "react";
import { join } from "@/content/site";
import { confirmJoinAction, type ConfirmJoinState } from "@/app/join/actions";
import type { IssuedLink } from "@/server/invitations";
import { StateMessage } from "./StateMessage";

const c = join.confirm;
const w = join.welcome;

export function ConfirmPanel({
  token,
  contactEmail,
  displayName,
}: {
  token: string;
  contactEmail: string;
  displayName: string;
}) {
  const [state, action, pending] = useActionState<ConfirmJoinState, FormData>(confirmJoinAction.bind(null, token), {
    status: "idle",
  });

  if (state.status === "joined") return <Welcome links={state.links} emailed={state.emailed} />;
  if (state.status === "problem" && state.problem !== "rateLimited" && state.problem !== "error") {
    return <StateMessage problem={state.problem} contactEmail={contactEmail} />;
  }

  return (
    <form action={action} className="confirm">
      <h1 className="page-h">
        <em>{c.welcome(displayName)}</em>
      </h1>
      <p>{c.body}</p>
      {state.status === "problem" ? (
        <div className="form-alert" role="alert">
          <b>{join.states[state.problem].title}</b> {join.states[state.problem].body}
        </div>
      ) : null}
      <button className="b1" type="submit" disabled={pending} aria-disabled={pending}>
        {pending ? c.working : c.button} <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}

/**
 * Shows a link so the distinctive end (/i/code) is always visible: the domain shrinks
 * first. The whole thing is one selectable unit, as a fallback if copying is blocked.
 */
function LinkText({ url, slot }: { url: string; slot: number }) {
  const bare = url.replace(/^https?:\/\//, "");
  const cut = bare.indexOf("/");
  const host = cut === -1 ? bare : bare.slice(0, cut);
  const path = cut === -1 ? "" : bare.slice(cut);
  return (
    <span className="links-url" aria-label={`Invitation link ${slot}: ${url}`} title={url}>
      <span className="links-host" aria-hidden="true">
        {host}
      </span>
      <span className="links-path" aria-hidden="true">
        {path}
      </span>
    </span>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function Welcome({ links, emailed }: { links: IssuedLink[]; emailed: boolean }) {
  const [copied, setCopied] = useState<number | "all" | null>(null);
  const [failed, setFailed] = useState(false);

  const copy = async (which: number | "all") => {
    const text = which === "all" ? links.map((l) => l.url).join("\n") : links.find((l) => l.slot === which)!.url;
    const ok = await copyText(text);
    setFailed(!ok);
    setCopied(ok ? which : null);
  };

  return (
    <div className="welcome">
      <h1 className="page-h">
        {w.headline.before}
        <em>{w.headline.accent}</em>
      </h1>
      <p>{w.body}</p>
      <p className="dim">{w.friday}</p>

      <h2 className="links-title">{w.linksTitle}</h2>
      <p>{w.linksBody}</p>
      <p className={emailed ? "dim" : "form-alert"}>{emailed ? w.emailed : w.notEmailed}</p>

      <ol className="links">
        {links.map((l) => (
          <li key={l.slot}>
            <span className="links-n mono">{String(l.slot).padStart(2, "0")}</span>
            <LinkText url={l.url} slot={l.slot} />
            <button type="button" className="b2 copy" onClick={() => copy(l.slot)}>
              {copied === l.slot ? w.copied : w.copy}
            </button>
          </li>
        ))}
      </ol>
      <div className="acts">
        <button type="button" className="b1" onClick={() => copy("all")}>
          {copied === "all" ? w.copiedAll : w.copyAll}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {copied === "all" ? w.copiedAll : copied ? `${w.copied} link ${copied}` : ""}
      </p>
      {failed ? (
        <div className="field-error">
          <p>Your browser blocked copying. Here are the links to copy by hand:</p>
          <pre className="links-plain">{links.map((l) => l.url).join("\n")}</pre>
        </div>
      ) : null}
      <p className="statement nudge">{w.nudge}</p>
    </div>
  );
}
