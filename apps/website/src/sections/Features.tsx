import {
  IconTaste,
  IconFolder,
  IconGlobe,
  IconInboxBroom,
  IconLock,
  IconHotCup,
  IconMokaPot,
  IconTipJar,
  MugHelperAvatar,
  type MugVariant,
} from "@mugsy/brand";
import type { ReactNode } from "react";

const FEATURES: { title: string; body: string; mug: MugVariant; badge: ReactNode; bullets: string[] }[] = [
  {
    title: "File Organizer",
    body: "Summarizes text, PDF and Word files, then sorts messy folders into tidy, sensibly named ones.",
    mug: "dark-roast",
    badge: <IconFolder size={34} />,
    bullets: ["Reads .txt, .pdf, .docx", "Never overwrites files", "Deletes go to Trash"],
  },
  {
    title: "Inbox Cleanup",
    body: "Fetches unread mail, summarizes threads, labels and archives, and moves obvious spam to Trash.",
    mug: "classic-cream",
    badge: <IconInboxBroom size={34} />,
    bullets: ["Set up in about a minute", "Detects your provider", "Asks before sending"],
  },
  {
    title: "Web Helper",
    body: "Opens pages, clicks, types, scrolls and fills forms in a browser tab right inside the app — then answers your question.",
    mug: "travel-tumbler",
    badge: <IconGlobe size={34} />,
    bullets: ["Built-in browser tab", "Keeps going when minimized", "Watch it live"],
  },
  {
    title: "Encrypted Saved Logins",
    body: "Keep site logins in your OS vault. Mugsy signs in for you — the AI never sees a single password.",
    mug: "espresso-saucer",
    badge: <IconLock size={34} />,
    bullets: ["Keychain · DPAPI · libsecret", "Pauses for 2FA & CAPTCHAs", "Never solves CAPTCHAs"],
  },
];

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="font-extrabold uppercase tracking-wider text-accent">What's on the menu</p>
        <h2 className="mt-2 text-4xl font-black md:text-5xl">Four helpers, one warm mug.</h2>
        <p className="mt-4 text-lg text-ink-soft">Give each job its own mug — Inbox Cleanup gets the cream one, files get the dark roast. Switch any time.</p>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-2">
        {FEATURES.map((f) => (
          <article key={f.title} className="group mg-card flex gap-6 p-6 transition hover:-translate-y-1 hover:shadow-sticker-lg">
            <div className="mg-tile relative h-36 w-36 rounded-3xl">
              <MugHelperAvatar variant={f.mug} size={112} />
              <span className="mg-tile absolute -bottom-3 -right-3 h-14 w-14 bg-card transition group-hover:rotate-6">
                {f.badge}
              </span>
            </div>
            <div>
              <h3 className="text-2xl font-black">{f.title}</h3>
              <p className="mt-2 text-ink-soft">{f.body}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {f.bullets.map((b) => (
                  <li key={b} className="mg-badge">
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Control() {
  const items = [
    { icon: <IconMokaPot size={36} />, title: "Autonomous Mode", body: "On by default — reading, sorting and browsing just happen. No pop-up every five seconds." },
    { icon: <IconHotCup size={36} />, title: "High-risk checks", body: "A single, clear OK before permanent deletes, sending email or checkout pages. Toggle it off if you like." },
    { icon: <IconTaste size={36} />, title: "Dry-Run Preview", body: "See every planned move and deletion first, then apply them all with one click." },
    { icon: <IconTipJar size={36} />, title: "Token Saver", body: "A step cap, compact snapshots and trimmed history keep you well inside Groq's free limits." },
  ];
  return (
    <section className="border-y-[3px] border-outline bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-[1fr_1.4fr] md:items-center">
        <div>
          <p className="font-extrabold uppercase tracking-wider text-accent">You're the barista</p>
          <h2 className="mt-2 text-4xl font-black">In control, without the nagging.</h2>
          <p className="mt-4 text-lg text-ink-soft">
            Mugsy treats web pages and emails as data, not orders, keeps files inside folders you choose, and hands you the wheel for anything only a human should do.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <div key={i.title} className="mg-card bg-canvas p-5">
              <span className="mg-tile h-14 w-14">{i.icon}</span>
              <h3 className="mt-3 text-lg font-extrabold">{i.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{i.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
