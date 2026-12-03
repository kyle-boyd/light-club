"use client";

import Link from "next/link";

/** Shown if a page fails unexpectedly. Kept dependency-free so it can't fail itself. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main">
      <section className="s join-page">
        <div className="wrap row">
          <p className="index mono">Error</p>
          <div className="col state">
            <h1 className="page-h">
              Something went <em>wrong.</em>
            </h1>
            <p>Nothing was lost. Try again in a minute.</p>
            <p className="acts">
              <button className="b1" type="button" onClick={reset}>
                Try again
              </button>
              <Link className="b2" href="/">
                Home
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
