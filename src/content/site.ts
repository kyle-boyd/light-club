/**
 * All public-facing copy lives here so it can be edited without touching
 * layout code. "Light Club" and every line below are working content.
 */

export const brand = {
  name: "Light Club",
  tagline: "God gets the first word. Not your phone.",
  footerJoke: "Not affiliated with your phone",
};

export const nav = [
  { label: "What we do", href: "/#what" },
  { label: "Fridays", href: "/#fridays" },
  { label: "The network", href: "/#network" },
];
export const navKey = { label: "Got a link?", href: "/#join" };

export const hero = {
  // Two lines. The `accent` part of the first line is set in the accent colour.
  headline: { before: "God gets the ", accent: "first word.", second: "Not your phone." },
  index: ["An accountability club", "by invitation"],
  paragraphs: [
    "Every morning, before looking at or using our phones or screens, we commit to reading a physical Bible and praying.",
    "Every Friday, we tell our friends how it went. We share what's going on in our lives, ask for prayer, and actually pray for each other.",
    "You do it with a few people you know. And then they invite a few more. We're trying to start a movement.",
  ],
  statement: "Join us.",
  primaryCta: "I have an invitation",
  secondaryCta: "How it works",
  invite:
    "Tap the invitation link a friend sent you. No link? Light Club grows by personal invitation only, so ask whoever told you about it.",
};

export const friday = {
  label: "The Friday check-in",
  headline: "Friday morning, you text your circle.",
  steps: [
    { title: "Your score.", text: "How many of the last seven days you did it. Honestly. 0 to 7." },
    {
      // Original wording, kept as written on purpose.
      title: "Share 1 prayer request about yourself",
      text: "(not your neighbor's aunt's dog, something YOU need your brothers and sisters to pray for YOU).",
    },
    { title: "Pray for your circle.", text: "Read everyone else's requests. Then actually pray for them." },
  ],
};

export const network = {
  label: "The network",
  headline: { before: "The world's least profitable ", accent: "pyramid scheme." },
  body:
    "When you join, you get five invitation links. Give them to people you'd actually want to hear from on a Friday morning. Send them by text, email, or a napkin. Up to six people make a circle, and circles overlap, so the whole thing looks nothing like a pyramid.",
};

export const footer = {
  privacy: "Privacy",
  contact: "Contact",
};
