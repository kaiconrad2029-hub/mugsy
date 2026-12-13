import { IconBean, IconDownload, IconMugs } from "@mugsy/brand";
import { DownloadButtons } from "../components/DownloadButtons";

const STEPS = [
  {
    icon: <IconDownload size={34} />,
    title: "Download & install",
    body: "Grab the installer for Windows, macOS or Linux. On a Mac, right-click → Open the first time (it's an unsigned community build).",
  },
  {
    icon: <IconBean size={34} />,
    title: "Paste your free Groq key",
    body: "Create a key at console.groq.com/keys, then paste it in Settings. Mugsy encrypts it in your OS vault.",
  },
  {
    icon: <IconMugs size={34} />,
    title: "Pick a mug & ask",
    body: "Choose a helper, tap a starter like “Summarize my Downloads”, or just type what you need.",
  },
];

export function Setup() {
  return (
    <section id="setup" className="scroll-mt-24 border-t-2 border-line bg-card px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-extrabold uppercase tracking-wider text-accent">Ready in three sips</p>
          <h2 className="mt-2 text-4xl font-black md:text-5xl">Set up in about two minutes.</h2>
        </div>
        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-3xl border-2 border-line bg-canvas p-6 pt-10">
              <span className="absolute -top-5 left-6 grid h-10 w-10 place-items-center rounded-full border-2 border-espresso-900 bg-accent font-display text-lg font-black text-white shadow-pop-sm">
                {i + 1}
              </span>
              <span className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-line bg-card">{s.icon}</span>
              <h3 className="mt-4 text-xl font-black">{s.title}</h3>
              <p className="mt-2 text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex justify-center">
          <DownloadButtons compact />
        </div>
      </div>
    </section>
  );
}
