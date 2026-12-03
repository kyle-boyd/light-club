"use client";

import { useActionState } from "react";
import type { AdminResult } from "./actions";

/** A small form bound to one admin action, with its result shown underneath. */
export function AdminForm({
  action,
  submit,
  children,
  danger,
  showSubmit = true,
}: {
  action: (prev: AdminResult, form: FormData) => Promise<AdminResult>;
  submit: string;
  children?: React.ReactNode;
  danger?: boolean;
  /** Keep the form (and its last result) mounted even when the action no longer applies. */
  showSubmit?: boolean;
}) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="admin-form">
      {children}
      {showSubmit ? (
        <button className={danger ? "b1 danger" : "b1"} type="submit" disabled={pending}>
          {pending ? "Working…" : submit}
        </button>
      ) : null}
      {result ? (
        <div className={result.ok ? "admin-ok" : "admin-err"} role="status" aria-live="polite">
          <p>{result.message}</p>
          {result.links?.length ? (
            <ol className="admin-links mono">
              {result.links.map((l) => (
                <li key={l.slot}>
                  <input readOnly value={l.url} aria-label={`Link ${l.slot}`} onFocus={(e) => e.currentTarget.select()} />
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
