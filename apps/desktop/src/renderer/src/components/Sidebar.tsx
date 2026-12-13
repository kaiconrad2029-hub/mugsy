import {
  IconActivity,
  IconBean,
  IconChat,
  IconEnvelope,
  IconGear,
  IconKeyring,
  IconMugs,
  MugHelperAvatar,
  MugsyWordmark,
} from "@mugsy/brand";
import type { ReactNode } from "react";
import { activeHelperOf, useMugState, useStore, type Screen } from "../lib/store";

const NAV: { id: Screen; label: string; icon: (p: { size?: number }) => ReactNode }[] = [
  { id: "chat", label: "Helper Chat", icon: IconChat },
  { id: "helpers", label: "Mug Helpers", icon: IconMugs },
  { id: "activity", label: "Live Browser & Activity", icon: IconActivity },
  { id: "sites", label: "Saved Sites", icon: IconKeyring },
  { id: "email", label: "Email Setup", icon: IconEnvelope },
  { id: "settings", label: "Settings", icon: IconGear },
];

const MOOD_TEXT: Record<string, string> = {
  idle: "Ready to help",
  listening: "Listening…",
  thinking: "Thinking…",
  reading: "Reading…",
  working: "Brewing…",
  waiting: "Needs you",
  happy: "All done!",
  error: "Hit a snag",
  sleepy: "Needs a Groq key",
};

export function Sidebar() {
  const { screen, setScreen, settings, run, browser } = useStore();
  const helper = activeHelperOf(settings);
  const busy = run.state !== "idle";
  const mug = useMugState();

  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-r-2 border-line bg-card">
      <div className={`drag flex items-center px-5 ${settings?.platform === "darwin" ? "pt-10" : "pt-5"} pb-4`}>
        <MugsyWordmark size={38} state={mug} />
      </div>

      <nav className="no-drag flex flex-col gap-1.5 px-3">
        {NAV.map(({ id, label, icon: Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              onClick={() => setScreen(id)}
              className={`group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[15px] font-bold transition ${
                active
                  ? "border-[2.5px] border-outline bg-accent text-on-accent shadow-pop-sm"
                  : "border-[2.5px] border-transparent text-ink-soft hover:bg-accent-soft hover:text-ink"
              }`}
            >
              <span className={`mg-tile h-9 w-9 rounded-xl ${active ? "bg-cream-50" : ""}`} style={{ boxShadow: "none" }}>
                <Icon size={24} />
              </span>
              <span className="flex-1">{label}</span>
              {id === "activity" && browser.open ? <span className="h-2 w-2 rounded-full bg-[#6E9B5A]" title="Browser open" /> : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto p-3">
        {helper ? (
          <button
            onClick={() => setScreen("helpers")}
            className="no-drag flex w-full items-center gap-3 rounded-3xl border-[2.5px] border-outline bg-tile p-3 text-left shadow-pop-sm transition hover:-translate-y-0.5"
          >
            <MugHelperAvatar variant={helper.variant} state={mug} size={52} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold">{helper.name}</span>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                <span className={`h-2 w-2 rounded-full ${busy ? "animate-pulse bg-accent" : mug === "sleepy" || mug === "error" ? "bg-accent" : "bg-[#6E9B5A]"}`} />
                {MOOD_TEXT[mug]}
              </span>
            </span>
          </button>
        ) : null}
        {!settings?.hasGroqKey ? (
          <button
            onClick={() => setScreen("settings")}
            className="mt-3 flex w-full items-center gap-2 rounded-2xl border-[2.5px] border-outline bg-accent px-3 py-2 text-left text-xs font-extrabold text-on-accent shadow-pop-sm"
          >
            <IconBean size={20} /> Add your free Groq key to start →
          </button>
        ) : null}
      </div>
    </aside>
  );
}
