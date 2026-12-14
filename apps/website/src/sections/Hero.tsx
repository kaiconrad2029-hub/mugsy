import { IconCup, MUG_STATES, MUG_VARIANTS, MugHelperAvatar, type MugState } from "@mugsy/brand";
import { useEffect, useState } from "react";
import { DownloadButtons } from "../components/DownloadButtons";

export function Hero() {
  const [hover, setHover] = useState<string | null>(null);
  const [mood, setMood] = useState<MugState>("idle");
  const [auto, setAuto] = useState(true);
  const state = (id: string): MugState => (hover === id ? "happy" : mood);

  // gently cycle through moods until the visitor picks one
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      setMood((m) => MUG_STATES[(MUG_STATES.findIndex((s) => s.id === m) + 1) % MUG_STATES.length].id);
    }, 2600);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <section id="top" className="bean-pattern relative overflow-hidden border-b-2 border-line">
      <div className="mx-auto max-w-6xl px-6 pb-10 pt-16 md:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <span className="mg-badge mx-auto py-1 text-sm">
            <IconCup size={20} /> 100% free · open source · runs on your computer
          </span>
          <h1 className="mt-5 text-5xl font-black leading-[1.05] md:text-7xl">
            Your cozy little <span className="whitespace-nowrap text-accent">AI helper</span> for files, email &amp; the web.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-soft md:text-xl">
            Pick a coffee-mug helper, tell it what you need, and Muggo tidies your folders, cleans your inbox and browses websites for you — powered by free AI
            plans you connect yourself.
          </p>
        </div>
        <div id="download" className="mt-8 flex scroll-mt-28 justify-center">
          <DownloadButtons />
        </div>

        {/* The mug shelf */}
        <div id="helpers" className="relative mx-auto mt-16 max-w-5xl scroll-mt-28">
          <div className="flex items-end justify-between gap-2 px-4 md:px-10">
            {MUG_VARIANTS.map((m, i) => (
              <button
                key={m.id}
                onMouseEnter={() => setHover(m.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(m.id)}
                onBlur={() => setHover(null)}
                className="group flex flex-col items-center"
                style={{ animationDelay: `${i * 0.4}s` }}
                aria-label={`${m.name}: ${m.tagline}`}
              >
                <span className="transition-transform duration-300 group-hover:-translate-y-3">
                  <MugHelperAvatar variant={m.id} state={state(m.id)} size={128} className="h-auto w-[72px] sm:w-[100px] md:w-[128px]" />
                </span>
              </button>
            ))}
          </div>
          <div className="shelf relative z-0 -mt-3 h-5 rounded-full border-2 border-outline shadow-pop" />
          <div className="mt-4 grid grid-cols-6 gap-2 px-2 text-center md:px-8">
            {MUG_VARIANTS.map((m) => (
              <div key={m.id}>
                <p className={`text-xs font-extrabold md:text-sm ${hover === m.id ? "text-accent" : ""}`}>{m.name}</p>
                <p className="hidden text-xs text-ink-soft md:block">{m.tagline}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            <span className="w-full text-center text-sm font-extrabold text-ink-soft">Their eyes react to what they&apos;re doing — try a mood:</span>
            {MUG_STATES.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setAuto(false);
                  setMood(s.id);
                }}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold transition ${
                  mood === s.id ? "border-outline bg-accent text-on-accent shadow-pop-sm" : "border-line bg-card text-ink-soft hover:border-accent hover:text-ink"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
