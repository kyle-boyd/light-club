import Link from "next/link";
import { brand, footer, nav, navKey } from "@/content/site";
import { config } from "@/lib/config";
import { PageEffects, ThemeToggle } from "./PageEffects";

export function SiteHeader() {
  const [first, ...rest] = brand.name.split(" ");
  return (
    <header className="site-header">
      <div className="wrap">
        <Link className="name" href="/">
          {first} <i>{rest.join(" ")}</i>
        </Link>
        <nav aria-label="Main" className="mono">
          {nav.map((n) => (
            <a key={n.href} href={n.href}>
              {n.label}
            </a>
          ))}
          <a className="key" href={navKey.href}>
            {navKey.label}
          </a>
          <ThemeToggle />
        </nav>
      </div>
      <PageEffects />
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <div className="wrap mono">
        <span>
          {brand.name} · {brand.footerJoke}
        </span>
        <span>
          <Link href="/privacy">{footer.privacy}</Link> · <a href={`mailto:${config.contactEmail}`}>{footer.contact}</a>
        </span>
      </div>
    </footer>
  );
}
