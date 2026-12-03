import { faq, friday, hero, network } from "@/content/site";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero" id="what" aria-labelledby="hero-h">
          <div className="wrap">
            <h1 id="hero-h">
              <span className="l">
                {hero.headline.before}
                <em>{hero.headline.accent}</em>
              </span>
              <br />
              <span className="l">{hero.headline.second}</span>
            </h1>
            <div className="row">
              <p className="index mono">
                {hero.index[0]}
                <br />
                {hero.index[1]}
              </p>
              <div className="col copy">
                {hero.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </div>
            <div className="row">
              <span aria-hidden="true" />
              <div className="col" id="join">
                <p className="statement">{hero.statement}</p>
                <div className="acts">
                  <a className="b1" href="#join">
                    {hero.primaryCta} <span aria-hidden="true">→</span>
                  </a>
                  <a className="b2" href="#fridays">
                    {hero.secondaryCta}
                  </a>
                </div>
                <p className="invite">{hero.invite}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="s" id="fridays" aria-labelledby="friday-h">
          <div className="wrap row">
            <p className="index mono">{friday.label}</p>
            <div className="col wide reveal">
              <h2 id="friday-h">{friday.headline}</h2>
              <ol className="steps">
                {friday.steps.map((s) => (
                  <li key={s.title}>
                    <div>
                      <b>{s.title}</b> {s.text}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="s" id="network" aria-labelledby="network-h">
          <div className="wrap row">
            <p className="index mono">{network.label}</p>
            <div className="col wide reveal">
              <h2 id="network-h">
                {network.headline.before}
                <em>{network.headline.accent}</em>
              </h2>
              <p className="measure">{network.body}</p>
            </div>
          </div>
        </section>

        <section className="s" id="questions" aria-labelledby="faq-h">
          <div className="wrap row">
            <p className="index mono">{faq.label}</p>
            <div className="col wide reveal">
              <h2 id="faq-h">{faq.headline}</h2>
              <div className="faq">
                {faq.items.map((item) => (
                  <details key={item.q}>
                    <summary>{item.q}</summary>
                    <div className="faq-a">
                      {item.a.map((block, i) =>
                        typeof block === "string" ? (
                          <p key={i}>{block}</p>
                        ) : (
                          <ul key={i}>
                            {block.list.map((b, j) => (
                              <li key={j}>
                                {typeof b === "string" ? (
                                  b
                                ) : (
                                  <>
                                    <b>{b.lead}</b> {b.text}
                                  </>
                                )}
                              </li>
                            ))}
                          </ul>
                        ),
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
