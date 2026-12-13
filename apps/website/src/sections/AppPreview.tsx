import {
  IconActivity,
  IconChat,
  IconCheck,
  IconFolder,
  IconGear,
  IconGlobe,
  IconInboxBroom,
  IconMugs,
  IconStop,
  MUG_VARIANTS,
  MugHelperAvatar,
  MugsyWordmark,
  type MugState,
  type MugVariant,
} from "@mugsy/brand";
import { useEffect, useRef, useState, type ReactNode } from "react";

type View = "chat" | "helpers" | "browser" | "settings";

interface Script {
  key: string;
  title: string;
  icon: ReactNode;
  prompt: string;
  steps: string[];
  side: string[];
  reply: string;
}

const SCRIPTS: Script[] = [
  {
    key: "files",
    title: "Summarize my Downloads",
    icon: <IconFolder size={22} />,
    prompt: "Summarize my Downloads and file the invoices.",
    steps: ["Looking inside Downloads", "Reading invoice-march.pdf", "Creating folder Receipts/", "Moving 6 invoices → Receipts/", "Moving 4 old installers to Trash"],
    side: ["Created  Receipts/", "Moved  invoice-march.pdf", "Moved  invoice-april.pdf", "Trashed  setup-old.exe"],
    reply: "Done! 38 items in Downloads — 6 invoices are now in Receipts/, 4 old installers went to the Trash (recoverable), and the rest are screenshots from this week.",
  },
  {
    key: "inbox",
    title: "Clean spam from my inbox",
    icon: <IconInboxBroom size={22} />,
    prompt: "Clean spam from my inbox and tell me what matters.",
    steps: ["Checking 23 unread emails", "Reading “Your package has shipped”", "Moving 9 junk emails to Trash", "Labelling 4 emails “Receipts”"],
    side: ["Trash  9 promos & spam", "Label  4 × Receipts", "Unread  10 that matter"],
    reply: "Inbox brewed ☕ 9 junk emails are in Trash. Worth a look: your package ships Friday, the dentist moved you to Tue 3pm, and Sam asked about the weekend.",
  },
  {
    key: "web",
    title: "Browse a website for me",
    icon: <IconGlobe size={22} />,
    prompt: "What time does the city library close today?",
    steps: ["Opening citylibrary.example", "Reading the page", "Clicking “Hours & locations” [e14]", "Reading the page"],
    side: ["citylibrary.example", "→ /hours", "Main branch · Today"],
    reply: "The main branch closes at 8:00 pm today (it opens at 9:00 am tomorrow). The east branch is closed on Sundays.",
  },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function AppPreview() {
  const [view, setView] = useState<View>("chat");
  const [mug, setMug] = useState<MugVariant>("terracotta");
  const [script, setScript] = useState<Script | null>(null);
  const [done, setDone] = useState(0);
  const [phase, setPhase] = useState<"idle" | "thinking" | "working" | "finished" | "stopped">("idle");
  const [toggles, setToggles] = useState({ auto: true, risk: true, dry: false, saver: true });
  const token = useRef(0);

  useEffect(() => () => void (token.current = -1), []);

  const play = async (s: Script) => {
    const my = ++token.current;
    setScript(s);
    setDone(0);
    setPhase("thinking");
    await wait(700);
    for (let i = 0; i < s.steps.length; i++) {
      if (token.current !== my) return;
      setPhase("working");
      await wait(750);
      if (token.current !== my) return;
      setDone(i + 1);
    }
    if (token.current === my) setPhase("finished");
  };

  const stop = () => {
    token.current++;
    setPhase("stopped");
  };

  const reset = () => {
    token.current++;
    setScript(null);
    setPhase("idle");
    setDone(0);
  };

  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    if (phase !== "finished") return;
    setCelebrate(true);
    const t = setTimeout(() => setCelebrate(false), 3200);
    return () => clearTimeout(t);
  }, [phase]);
  const currentStep = script?.steps[Math.min(done, script.steps.length - 1)] ?? "";
  const mugState: MugState =
    phase === "thinking"
      ? "thinking"
      : phase === "working"
        ? /^(Reading|Checking|Looking)/.test(currentStep)
          ? "reading"
          : "working"
        : phase === "finished" && celebrate
          ? "happy"
          : "idle";
  const running = phase === "thinking" || phase === "working";
  const name = mug === "terracotta" ? "Mugsy" : (MUG_VARIANTS.find((m) => m.id === mug)?.name.split(" ")[0] ?? "Mugsy");

  const NAV: { id: View; label: string; icon: ReactNode }[] = [
    { id: "chat", label: "Helper Chat", icon: <IconChat size={18} /> },
    { id: "helpers", label: "Mug Helpers", icon: <IconMugs size={18} /> },
    { id: "browser", label: "Live Browser", icon: <IconActivity size={18} /> },
    { id: "settings", label: "Settings", icon: <IconGear size={18} /> },
  ];

  return (
    <div className="mx-auto max-w-6xl overflow-hidden rounded-4xl border-2 border-outline bg-card shadow-pop" role="region" aria-label="Interactive preview of the Mugsy desktop app">
      {/* title bar */}
      <div className="flex items-center gap-2 border-b-2 border-line bg-sunken px-4 py-2.5">
        <span className="h-3 w-3 rounded-full bg-accent" />
        <span className="h-3 w-3 rounded-full bg-latte-200" />
        <span className="h-3 w-3 rounded-full bg-foam-300" />
        <span className="mx-auto text-xs font-bold text-ink-soft">Mugsy — interactive preview (try clicking!)</span>
      </div>

      <div className="grid min-h-[520px] grid-cols-1 md:grid-cols-[190px_1fr_220px]">
        {/* sidebar */}
        <aside className="hidden flex-col gap-1 border-r-2 border-line bg-card p-3 md:flex">
          <div className="mb-3 px-1">
            <MugsyWordmark size={28} variant={mug} state={mugState} />
          </div>
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => setView(n.id)}
              className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-left text-sm font-bold transition ${
                view === n.id ? "border-espresso-900 bg-accent text-on-accent shadow-pop-sm" : "border-transparent text-ink-soft hover:bg-accent-soft"
              }`}
            >
              <span className={`grid h-6 w-6 place-items-center rounded-lg ${view === n.id ? "bg-cream-50" : "bg-sunken"}`}>{n.icon}</span>
              {n.label}
            </button>
          ))}
          <div className="mt-auto flex items-center gap-2 rounded-2xl bg-sunken p-2">
            <MugHelperAvatar variant={mug} state={mugState} size={36} />
            <span className="text-xs font-bold">
              {name}
              <span className="block font-semibold text-ink-soft">{running ? "Brewing…" : "Ready"}</span>
            </span>
          </div>
        </aside>

        {/* center */}
        <div className="min-w-0 bg-canvas p-5">
          <div className="mb-4 flex gap-1 overflow-x-auto md:hidden">
            {NAV.map((n) => (
              <button
                key={n.id}
                onClick={() => setView(n.id)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${view === n.id ? "bg-accent text-on-accent" : "bg-sunken text-ink-soft"}`}
              >
                {n.label}
              </button>
            ))}
          </div>
          {view === "chat" ? (
            <>
              <div className="bean-pattern flex items-center gap-4 rounded-3xl border-2 border-outline bg-card p-4 shadow-pop-sm">
                <MugHelperAvatar variant={mug} state={mugState} size={78} />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-accent">Good morning ☕</p>
                  <p className="font-display text-xl font-black leading-tight">I'm {name}. What can I brew up for you?</p>
                </div>
              </div>

              {!script ? (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {SCRIPTS.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => play(s)}
                      className="rounded-2xl border-2 border-line bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-outline hover:shadow-pop-sm"
                    >
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-sunken">{s.icon}</span>
                      <span className="mt-2 block text-sm font-extrabold leading-snug">{s.title}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex justify-end">
                    <p className="max-w-[80%] rounded-3xl rounded-br-md border-2 border-espresso-900 bg-accent px-4 py-2 text-sm font-semibold text-on-accent">{script.prompt}</p>
                  </div>
                  <div className="rounded-3xl border-2 border-line bg-card p-3">
                    <div className="flex items-center gap-2">
                      {running ? (
                        <span className="mg-badge-live">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                          {phase === "thinking" ? "Thinking" : "Working"}
                        </span>
                      ) : (
                        <span className="mg-badge">{phase === "stopped" ? "Stopped" : "Finished"}</span>
                      )}
                      <span className="flex-1 truncate text-xs font-semibold text-ink-soft">
                        {running ? script.steps[Math.min(done, script.steps.length - 1)] : `${done} steps`}
                      </span>
                      {running ? (
                        <button onClick={stop} className="mg-btn px-2.5 py-1 text-xs">
                          <IconStop size={14} /> Stop
                        </button>
                      ) : (
                        <button onClick={reset} className="mg-btn-ghost py-1 text-xs">
                          Try another
                        </button>
                      )}
                    </div>
                    {running ? (
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken">
                        <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${Math.max(8, (done / script.steps.length) * 100)}%` }} />
                      </div>
                    ) : null}
                    <ol className="mt-2 space-y-1">
                      {script.steps.slice(0, running ? done + 1 : done).map((st, i) => (
                        <li key={i} className="flex items-center gap-2 text-xs font-semibold">
                          {i < done ? <IconCheck size={15} /> : <span className="block h-[15px] w-[15px] animate-spin rounded-full border-2 border-line border-t-accent" />}
                          {st}
                        </li>
                      ))}
                    </ol>
                  </div>
                  {phase === "finished" ? (
                    <div className="flex animate-pop-in items-end gap-2">
                      <MugHelperAvatar variant={mug} size={36} />
                      <p className="rounded-3xl rounded-bl-md border-2 border-line bg-card px-4 py-2.5 text-sm">{script.reply}</p>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          ) : null}

          {view === "helpers" ? (
            <div>
              <p className="font-display text-xl font-black">Pick your mug</p>
              <p className="text-sm text-ink-soft">Assign different mugs to different jobs.</p>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {MUG_VARIANTS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMug(m.id)}
                    className={`flex flex-col items-center rounded-2xl border-2 p-2 transition ${
                      mug === m.id ? "border-espresso-900 bg-accent-soft shadow-pop-sm" : "border-line bg-card hover:border-accent"
                    }`}
                  >
                    <MugHelperAvatar variant={m.id} size={72} state={mug === m.id ? "happy" : "idle"} />
                    <span className="mt-1 text-xs font-extrabold">{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {view === "browser" ? (
            <div className="overflow-hidden rounded-2xl border-2 border-line bg-card">
              <div className="border-b-2 border-line bg-sunken px-3 py-2 font-mono text-xs text-ink-soft">https://citylibrary.example/hours</div>
              <div className="space-y-3 p-5">
                <div className="h-5 w-2/3 rounded-lg bg-latte-200" />
                <div className="h-3 w-full rounded bg-sunken" />
                <div className="h-3 w-5/6 rounded bg-sunken" />
                <div className="grid grid-cols-3 gap-3 pt-2">
                  {["Mon–Fri 9–8", "Sat 10–6", "Sun closed"].map((t) => (
                    <div key={t} className="rounded-xl border-2 border-line p-3 text-center text-xs font-bold">
                      {t}
                    </div>
                  ))}
                </div>
                <p className="pt-2 text-xs text-ink-soft">Mugsy uses its own separate browser profile and reads compact page snapshots to save tokens.</p>
              </div>
            </div>
          ) : null}

          {view === "settings" ? (
            <div className="space-y-2">
              <p className="font-display text-xl font-black">Automation &amp; Permissions</p>
              {(
                [
                  ["auto", "Autonomous Mode", "No pop-up on every step"],
                  ["risk", "Confirm High-Risk Actions", "Deleting, sending email, checkout"],
                  ["dry", "Dry-Run Preview", "Review file changes first"],
                  ["saver", "Token Saver", "Stay inside Groq's free limits"],
                ] as const
              ).map(([k, label, hint]) => (
                <button
                  key={k}
                  onClick={() => setToggles((t) => ({ ...t, [k]: !t[k] }))}
                  className="flex w-full items-center gap-3 rounded-2xl border-2 border-line bg-card px-4 py-3 text-left"
                  role="switch"
                  aria-checked={toggles[k]}
                >
                  <span className="flex-1">
                    <span className="block text-sm font-extrabold">{label}</span>
                    <span className="block text-xs text-ink-soft">{hint}</span>
                  </span>
                  <span className={`relative h-6 w-11 rounded-full border-2 transition ${toggles[k] ? "border-espresso-900 bg-accent" : "border-line bg-sunken"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full border-2 border-espresso-900 bg-cream-50 transition-all ${toggles[k] ? "left-[20px]" : "left-0.5"}`} />
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* right drawer */}
        <aside className="hidden border-l-2 border-line bg-card p-3 md:block">
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">{script?.key === "web" ? "Live page" : "Changes"}</p>
          {script && done > 0 ? (
            <ul className="space-y-2">
              {script.side.slice(0, Math.max(1, Math.ceil((done / script.steps.length) * script.side.length))).map((s) => (
                <li key={s} className="animate-pop-in rounded-xl border-2 border-line bg-canvas px-2.5 py-2 font-mono text-[11px]">
                  {s}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 flex flex-col items-center gap-2 text-center text-xs text-ink-soft">
              <span className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-dashed border-line bg-sunken">
                <IconFolder size={30} />
              </span>
              Files and pages Mugsy touches show up here.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
