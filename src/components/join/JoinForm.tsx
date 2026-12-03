"use client";

import { useActionState } from "react";
import { join } from "@/content/site";
import { startJoinAction, type StartJoinState } from "@/app/join/actions";
import { StateMessage } from "./StateMessage";

const f = join.form;

export function JoinForm({ token, contactEmail }: { token: string; contactEmail: string }) {
  const [state, action, pending] = useActionState<StartJoinState, FormData>(startJoinAction.bind(null, token), {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <div className="state" role="status" aria-live="polite">
        <h2>
          {join.checkEmail.headline.before}
          <em>{join.checkEmail.headline.accent}</em>
        </h2>
        <p>{join.checkEmail.body(state.email)}</p>
        {state.resent ? <p>{join.checkEmail.resent}</p> : null}
        <p className="dim">{join.checkEmail.help}</p>
      </div>
    );
  }

  if (state.status === "problem" && !["rateLimited", "emailFailed", "error"].includes(state.problem)) {
    return <StateMessage problem={state.problem} contactEmail={contactEmail} />;
  }

  const errors = state.status === "fix" ? state.errors : {};
  const values = state.status === "fix" ? state.values : { displayName: "", email: "" };

  return (
    <form action={action} className="join-form" noValidate>
      {state.status === "problem" ? (
        <div className="form-alert" role="alert">
          <b>{join.states[state.problem].title}</b> {join.states[state.problem].body}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="displayName">{f.name}</label>
        <input
          id="displayName"
          name="displayName"
          autoComplete="given-name"
          maxLength={60}
          required
          defaultValue={values.displayName}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={errors.displayName ? "displayName-error" : "displayName-hint"}
        />
        {errors.displayName ? (
          <p className="field-error" id="displayName-error">
            {errors.displayName}
          </p>
        ) : (
          <p className="field-hint" id="displayName-hint">
            {f.nameHint}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="email">{f.email}</label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          required
          defaultValue={values.email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "email-error" : "email-hint"}
        />
        {errors.email ? (
          <p className="field-error" id="email-error">
            {errors.email}
          </p>
        ) : (
          <p className="field-hint" id="email-hint">
            {f.emailHint}
          </p>
        )}
      </div>

      <div className="field check">
        <input
          id="commitment"
          name="commitment"
          type="checkbox"
          required
          aria-invalid={errors.commitment ? true : undefined}
          aria-describedby={errors.commitment ? "commitment-error" : undefined}
        />
        <label htmlFor="commitment">{f.commitment}</label>
        {errors.commitment ? (
          <p className="field-error" id="commitment-error">
            {errors.commitment}
          </p>
        ) : null}
      </div>

      <button className="b1" type="submit" disabled={pending} aria-disabled={pending}>
        {pending ? f.submitting : f.submit} <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}
