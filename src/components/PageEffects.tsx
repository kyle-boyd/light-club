"use client";

import { useEffect } from "react";

/**
 * Small progressive enhancements. The page reads fine without any of them.
 * - Frosted header once the page has scrolled; on phones it hides while scrolling down.
 * - Background light wanders as you scroll (sets --ax/--ay/--bx/--by, eased).
 * - Sections further down fade in as they arrive.
 * Motion is skipped for visitors who prefer reduced motion.
 */
export function PageEffects() {
  useEffect(() => {
    const root = document.documentElement;
    syncThemeColor(root.dataset.theme);
    const header = document.querySelector<HTMLElement>(".site-header");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanups: Array<() => void> = [];

    // Header: frosted once scrolled. On phones, it also slides away while scrolling down
    // and comes back as soon as you scroll up (or reach the top). Never hides while
    // something inside it has keyboard focus.
    const touch = matchMedia("(hover: none) and (pointer: coarse)");
    let lastY = scrollY;
    const onHeader = () => {
      if (!header) return;
      const y = scrollY;
      header.classList.toggle("scrolled", y > 8);
      const dy = y - lastY;
      if (!touch.matches || y < 80 || header.contains(document.activeElement)) {
        header.classList.remove("tucked");
      } else if (dy > 6) {
        header.classList.add("tucked");
      } else if (dy < -6) {
        header.classList.remove("tucked");
      }
      if (Math.abs(dy) > 6 || y < 80) lastY = y;
    };
    addEventListener("scroll", onHeader, { passive: true });
    onHeader();
    cleanups.push(() => removeEventListener("scroll", onHeader));

    // Background light: scroll progress (0..1) is eased, then mapped onto a wandering path.
    // Each orb mixes a slow overall sweep with sine wobbles of different rhythms, so the
    // movement feels loose rather than mechanical.
    if (!reduce) {
      let target = 0;
      let current = 0;
      let frame = 0;
      const place = (p: number) => {
        const w = innerWidth;
        const h = innerHeight;
        const ax = -0.3 * w * p + 0.09 * w * Math.sin(p * 7.3 + 1.1) + 0.04 * w * Math.sin(p * 17.9);
        const ay = 0.45 * h * p + 0.12 * h * Math.sin(p * 5.2 + 0.4) + 0.05 * h * Math.cos(p * 13.1);
        const bx = 0.25 * w * p + 0.1 * w * Math.cos(p * 6.1 + 2.0) + 0.04 * w * Math.sin(p * 15.7);
        const by = -0.3 * h * p + 0.11 * h * Math.sin(p * 8.4 + 0.9) + 0.05 * h * Math.cos(p * 11.3);
        root.style.setProperty("--ax", `${ax.toFixed(1)}px`);
        root.style.setProperty("--ay", `${ay.toFixed(1)}px`);
        root.style.setProperty("--bx", `${bx.toFixed(1)}px`);
        root.style.setProperty("--by", `${by.toFixed(1)}px`);
      };
      const step = () => {
        current += (target - current) * 0.05;
        place(current);
        frame = Math.abs(target - current) > 0.0004 ? requestAnimationFrame(step) : 0;
      };
      const read = () => {
        const max = Math.max(1, root.scrollHeight - innerHeight);
        target = Math.min(1, Math.max(0, scrollY / max));
        if (!frame) frame = requestAnimationFrame(step);
      };
      addEventListener("scroll", read, { passive: true });
      addEventListener("resize", read);
      read();
      place(current);
      cleanups.push(() => {
        removeEventListener("scroll", read);
        removeEventListener("resize", read);
        cancelAnimationFrame(frame);
      });
    }

    // Reveal: only blocks that start below the fold are hidden, so nothing visible ever blinks.
    if (!reduce && "IntersectionObserver" in window) {
      const below = Array.from(document.querySelectorAll<HTMLElement>(".reveal")).filter(
        (el) => el.getBoundingClientRect().top > innerHeight,
      );
      if (below.length) {
        below.forEach((el) => el.classList.add("pending"));
        const io = new IntersectionObserver(
          (entries) =>
            entries.forEach((e) => {
              if (e.isIntersecting) {
                e.target.classList.remove("pending");
                io.unobserve(e.target);
              }
            }),
          { rootMargin: "0px 0px -8% 0px" },
        );
        below.forEach((el) => io.observe(el));
        cleanups.push(() => io.disconnect());
      }
    }

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}

const THEME_COLORS = { light: "#f4f0e8", dark: "#0d0c0a" } as const;

/**
 * Point the browser's theme colour (which Safari uses around the status bar) at the
 * chosen theme. Without this it follows the phone's setting, not the site's toggle.
 */
function syncThemeColor(theme: string | undefined) {
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((m) => {
    if (!m.dataset.media) m.dataset.media = m.getAttribute("media") ?? "";
    if (theme === "light" || theme === "dark") {
      m.removeAttribute("media");
      m.content = THEME_COLORS[theme];
    } else {
      if (m.dataset.media) m.setAttribute("media", m.dataset.media);
      m.content = m.dataset.media.includes("dark") ? THEME_COLORS.dark : THEME_COLORS.light;
    }
  });
}

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const current = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    syncThemeColor(next);
    try {
      localStorage.setItem("lc-theme", next);
    } catch {
      /* storage unavailable: the choice just won't be remembered */
    }
  };
  return (
    <button className="toggle" type="button" onClick={toggle} aria-label="Switch between light and dark">
      <svg className="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
      <svg className="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z" />
      </svg>
    </button>
  );
}
