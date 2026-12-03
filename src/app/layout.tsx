import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, IBM_Plex_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { brand } from "@/content/site";
import { SiteAnalytics } from "@/components/SiteAnalytics";

// Newsreader italic for headings; Hanken Grotesk for reading; Plex Mono for labels and buttons.
const display = Newsreader({ subsets: ["latin"], style: "italic", axes: ["opsz"], variable: "--font-display" });
const text = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-text" });
const label = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-label" });

export const metadata: Metadata = {
  title: brand.name,
  description: brand.tagline,
};

export const viewport: Viewport = {
  // Let the page run under the iPhone status bar / Dynamic Island, so the frosted header
  // (which pads itself by env(safe-area-inset-top)) covers that strip too.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f0e8" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0c0a" },
  ],
};

// Applies a saved light/dark choice before first paint, so the page never flashes the wrong theme.
const themeScript = `try{var t=localStorage.getItem("lc-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${label.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <div className="light" aria-hidden="true">
          <div className="orb orb-a" />
          <div className="orb orb-b" />
        </div>
        {children}
        <div className="edge-fade-top" aria-hidden="true" />
        <div className="edge-fade" aria-hidden="true" />
        <SiteAnalytics />
      </body>
    </html>
  );
}
