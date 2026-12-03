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
  { label: "Questions", href: "/#questions" },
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
    {
      title: "Your score.",
      text: "How many of the last seven days you read and prayed before opening your phone. Honestly. 0 to 7.",
    },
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
    "When you join, you get five invitation links. Give them to people you'd actually want to hear from on a Friday morning. Send them by text, email, or a napkin. Start a group text with them: that's your circle. Keep it small; six is plenty. They invite their own people, so the circles overlap and spread, and the whole thing looks nothing like a pyramid.",
};

/**
 * FAQ. Each answer is a list of blocks: a paragraph (string) or a bullet list
 * ({ list: [...] }). Bullets can start with a bold lead-in ({ lead, text }).
 */
type Bullet = string | { lead: string; text: string };
type Block = string | { list: Bullet[] };
export const faq: { label: string; headline: string; items: { q: string; a: Block[] }[] } = {
  label: "Questions",
  headline: "How it all works.",
  items: [
    {
      q: "Who's in my circle?",
      a: [
        "Whoever you text on Friday mornings. Light Club doesn't assign you a group. Your circle is a group text that you and your friends start yourselves.",
        "You'll usually be in:",
        {
          list: [
            { lead: "The one you were invited into.", text: "Text the person who invited you, and they'll add you to their group." },
            { lead: "One or two you start.", text: "When people join with your invitation links, start a group text with them." },
          ],
        },
      ],
    },
    {
      q: "How many circles can I have?",
      a: [
        "Ideally, the one you were invited into, plus one or a few that you start. We suggest starting with one or two. Each circle means reading a few more prayer requests on Friday and actually praying for those people, so only start as many as you'll really show up for. You can always start another later.",
      ],
    },
    {
      q: "Where's the app?",
      a: [
        "There isn't one. That's kind of the point. Everything happens on paper and in your group texts: a physical Bible, a prayer, and a message to your circle on Friday morning. Light Club doesn't track your score, remind you, or count your streak. Your circle does that, the old-fashioned way.",
      ],
    },
    {
      q: "How do I actually do it?",
      a: [
        "Every morning, before you look at or use your phone, read a physical Bible and pray. There's no reading plan and no minimum: a chapter or a verse, a minute of prayer or twenty. What matters is that God gets the first word, not your phone.",
        "A few things that help:",
        {
          list: [
            "Keep your Bible where you wake up.",
            "Charge your phone in another room, and use a cheap alarm clock.",
            "Decide where you'll start reading the night before.",
          ],
        },
      ],
    },
    {
      q: "How does it work on Friday?",
      a: [
        "There's no official start, no organizer and no reminder. We're an organic connection of people. On Friday morning, whoever in your circle texts first gets it going. Share:",
        {
          list: [
            {
              lead: "Your score:",
              text: "how many of the last seven days you read and prayed before opening your phone, 0 to 7. Be honest.",
            },
            {
              lead: "One prayer request about you:",
              text: "not your neighbor's aunt's dog, something you need your brothers and sisters to pray for.",
            },
          ],
        },
        "Then read everyone else's, and actually pray for them.",
        "And because most people are in more than one circle, one Friday text sets off the next, and the next: a chain of group threads, praying for each other, maybe all the way around the world.",
      ],
    },
    {
      q: "What if I miss a day?",
      a: [
        "Then you miss a day. It happens. Tell your circle on Friday, honestly, and start again the next morning. 2/7 is just as welcome here as 7/7. The point isn't a perfect streak. It's giving God the first word as often as you can, with friends who'll pray for you either way.",
      ],
    },
  ],
};

export const footer = {
  privacy: "Privacy",
  contact: "Contact",
};

/** Join, confirmation and error pages. */
export const join = {
  label: "Your invitation",
  invitedBy: (name: string) => `${name} invited you to Light Club.`,
  headline: { before: "Give God the ", accent: "first word." },
  intro: "Here's what you're saying yes to.",
  commitment: [
    "Every morning, before looking at or using your phone, read a physical Bible and pray.",
    "Every Friday morning, text your circle: how many days you did it (0 to 7), and one thing you'd like prayer for. Then pray for them.",
  ],
  form: {
    name: "Your first name",
    nameHint: "What your circle will call you.",
    email: "Email",
    emailHint: "We'll send a confirmation link here, then your five invitation links. Nothing else.",
    commitment:
      "I'm in. I'll read a physical Bible and pray before looking at or using my phone each day, and I'll check in with my circle on Fridays.",
    submit: "Send my confirmation link",
    submitting: "Sending…",
  },
  checkEmail: {
    headline: { before: "Check your ", accent: "email." },
    body: (email: string) => `We sent a link to ${email}. Open it to confirm your email and finish joining.`,
    resent: "We sent a fresh link. The earlier one won't work any more.",
    help: "Nothing there? Check spam, or fill in the form again with the same email and we'll send another.",
  },
  confirm: {
    // Shown after the email link is opened. Greets them by name; the button finishes joining.
    welcome: (name: string) => `Welcome, ${name}.`,
    body: "Thanks for confirming your email. Tap below to finish joining and get your five invitation links.",
    button: "Join and get my links",
    working: "Joining…",
  },
  welcome: {
    label: "Welcome",
    headline: { before: "You're ", accent: "in." },
    body: "Text the person who invited you, so they can add you to their group text.",
    friday:
      "Fridays: share how many of the last seven mornings you did it, one prayer request about you, then pray for the others.",
    linksTitle: "Your five invitation links",
    linksBody:
      "Each one works once. Give them to people you'd want to hear from on a Friday morning: by text, email, or in person. Then start a group text with the people who join. Keep it small; six is plenty.",
    emailed: "We've emailed these to you too. Keep that email.",
    notEmailed:
      "We couldn't email these to you, so copy them now and keep them somewhere safe. We can't show them again.",
    copy: "Copy",
    copied: "Copied",
    copyAll: "Copy all five",
    copiedAll: "All five copied",
    nudge: "Go on. Bring your people.",
  },
  states: {
    invalid: {
      title: "This link doesn't work.",
      body: "It may have been mistyped or cut off, or it was turned off. Ask the person who sent it for a fresh one.",
    },
    used: {
      title: "This invitation has already been used.",
      body: "Each link works once. If it was meant for you, ask whoever sent it for another.",
    },
    expired: {
      title: "This invitation has expired.",
      body: "Someone started joining with it but didn't finish, so it was released. Ask the person who invited you for a fresh link.",
    },
    pending: {
      title: "Someone is partway through joining with this link.",
      body: "If that's you, check your email for the confirmation link, or fill in the form again with the same email. Otherwise, ask whoever sent it for a different link.",
    },
    emailTaken: {
      title: "That email is already in Light Club.",
      body: "Each person joins once. If that's you, you're already in.",
    },
    confirmInvalid: {
      title: "This confirmation link doesn't work.",
      body: "It may be incomplete, or a newer one replaced it. Use the most recent email we sent, or start again from your invitation link.",
    },
    confirmExpired: {
      title: "This confirmation link has expired.",
      body: "Start again from your invitation link. If that's expired too, ask the person who invited you for a fresh one.",
    },
    alreadyConfirmed: {
      title: "You've already joined.",
      body: "Your five invitation links were shown when you confirmed and emailed to you. Check your inbox for the welcome email.",
    },
    rateLimited: {
      title: "Slow down a moment.",
      body: "Too many attempts from this connection. Try again in an hour.",
    },
    emailFailed: {
      title: "We couldn't send your confirmation email.",
      body: "Your spot is held. Try again in a few minutes with the same email.",
    },
    error: {
      title: "Something went wrong on our side.",
      body: "Nothing was lost. Try again in a minute.",
    },
    contact: "Stuck? Email",
  },
};
