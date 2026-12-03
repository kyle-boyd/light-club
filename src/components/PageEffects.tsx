"use client";

import { useEffect } from "react";

/**
 * Small progressive enhancements. The page reads fine without any of them.
 * - Frosted header once the page has scrolled.
 * - Background light drifts with scroll (sets --scroll, eased).
 * - Sections further down fade in as they arrive.
 * Motion is skipped for visitors who prefer reduced motion.
 */
export function PageEffects() {
  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>(".site-header");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanups: Array<() => void> = [];

    // Header
    const onHeader = () => header?.classList.toggle("scrolled", scrollY > 8);
    addEventListener("scroll", onHeader, { passive: true });
    onHeader();
    cleanups.push(() => removeEventListener("scroll", onHeader));

    // Background light
    if (!reduce) {
      let target = 0;
      let current = 0;
      let frame = 0;
      const step = () => {
        current += (target - current) * 0.06;
        root.style.setProperty("--scroll", current.toFixed(4));
        frame = Math.abs(target - current) > 0.0005 ? requestAnimationFrame(step) : 0;
      };
      const read = () => {
        const max = Math.max(1, root.scrollHeight - innerHeight);
        target = Math.min(1, Math.max(0, scrollY / max));
        if (!frame) frame = requestAnimationFrame(step);
      };
      addEventListener("scroll", read, { passive: true });
      addEventListener("resize", read);
      read();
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

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const current = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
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
