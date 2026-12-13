import {
  IconCup,
  IconFolder,
  IconGlobe,
  IconInboxBroom,
  IconPlus,
  IconSend,
  IconSparkle,
  MugHelperAvatar,
} from "@mugsy/brand";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Markdown } from "../components/ui";
import { PlanCard } from "../components/PlanCard";
import { TaskCard } from "../components/TaskCard";
import { activeHelperOf, useMugState, useStore } from "../lib/store";

const STARTERS: { title: string; blurb: string; prompt: string; icon: ReactNode; prefillOnly?: boolean }[] = [
  {
    title: "Summarize my Downloads",
    blurb: "What's in there, what's old, what can go",
    prompt: "Look through my Downloads folder and give me a short summary grouped by type, plus a list of things I could probably clean up.",
    icon: <IconFolder size={34} />,
  },
  {
    title: "Clean spam from my inbox",
    blurb: "Trash the junk, summarize the rest",
    prompt: "Check my unread emails. Move obvious spam and junk promotions to Trash, then give me a short summary of the emails that matter.",
    icon: <IconInboxBroom size={34} />,
  },
  {
    title: "Browse a website for me",
    blurb: "Open a page and answer a question",
    prompt: "Go to https:// and tell me ",
    icon: <IconGlobe size={34} />,
    prefillOnly: true,
  },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function ChatScreen() {
  const { settings, chat, run, pushUser, clearChat, setScreen } = useStore();
  const helper = activeHelperOf(settings);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = run.state !== "idle";
  const mugState = useMugState();
  const setTyping = useStore((st) => st.setTyping);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [chat]);

  const send = async (msg: string) => {
    const t = msg.trim();
    if (!t || busy) return;
    if (!settings?.hasGroqKey) {
      setScreen("settings");
      return;
    }
    pushUser(t);
    setText("");
    setTyping(false);
    await window.mugsy.agent.run(t);
  };

  const newChat = async () => {
    await window.mugsy.agent.reset();
    clearChat();
  };

  const switchHelper = async (id: string) => {
    useStore.getState().setSettings(await window.mugsy.settings.update({ activeHelperId: id }));
  };

  return (
    <div className="flex h-full flex-col">
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-8 pb-6 pt-6">
        {/* Greeting banner */}
        <section className="bean-pattern relative mx-auto max-w-4xl overflow-hidden mg-card-strong rounded-4xl p-7">
          <div className="flex items-center gap-6">
            <div className="animate-float">
              <MugHelperAvatar variant={helper?.variant} state={mugState} size={chat.length ? 92 : 132} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold uppercase tracking-wider text-accent">{greeting()} <IconCup size={20} className="-mt-1 ml-0.5 inline-block" /></p>
              <h1 className="mt-1 text-3xl font-black leading-tight">
                I'm {helper?.name ?? "Mugsy"}. What can I brew up for you?
              </h1>
              <div className="mt-4 flex flex-wrap gap-2">
                {settings?.helpers.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => switchHelper(h.id)}
                    disabled={busy}
                    className={`flex items-center gap-1.5 rounded-full border-2 py-1 pl-1 pr-3 text-sm font-bold transition ${
                      h.id === helper?.id ? "border-outline bg-accent text-on-accent shadow-pop-sm" : "border-outline/30 bg-canvas text-ink-soft hover:border-outline"
                    }`}
                  >
                    <MugHelperAvatar variant={h.variant} size={26} />
                    {h.name}
                  </button>
                ))}
                <button onClick={() => setScreen("helpers")} className="mg-btn-ghost py-1 text-sm">
                  <IconPlus size={16} /> New helper
                </button>
              </div>
            </div>
          </div>
        </section>

        {!chat.length ? (
          <div className="mx-auto mt-6 grid max-w-4xl grid-cols-3 gap-4">
            {STARTERS.map((s) => (
              <button
                key={s.title}
                onClick={() => {
                  if (s.prefillOnly) {
                    setText(s.prompt);
                    setTimeout(() => {
                      inputRef.current?.focus();
                      inputRef.current?.setSelectionRange(14, 14);
                    }, 0);
                  } else void send(s.prompt);
                }}
                className="group mg-card p-5 text-left transition hover:-translate-y-1 hover:shadow-sticker-lg"
              >
                <span className="mg-tile h-14 w-14 transition group-hover:-rotate-6">
                  {s.icon}
                </span>
                <span className="mt-4 block text-lg font-extrabold leading-snug">{s.title}</span>
                <span className="mt-1 block text-sm text-ink-soft">{s.blurb}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="mx-auto mt-6 flex max-w-4xl flex-col gap-4">
          {chat.map((c) => {
            switch (c.kind) {
              case "user":
                return (
                  <div key={c.id} className="flex justify-end animate-pop-in">
                    <div className="max-w-[75%] whitespace-pre-wrap rounded-3xl rounded-br-lg border-[3px] border-outline bg-accent px-5 py-3 font-semibold text-on-accent shadow-pop">
                      {c.text}
                    </div>
                  </div>
                );
              case "assistant": {
                const h = settings?.helpers.find((x) => x.id === c.helperId) ?? helper;
                return (
                  <div key={c.id} className="flex items-end gap-3 animate-pop-in">
                    <MugHelperAvatar variant={h?.variant} size={44} />
                    <div className="max-w-[80%] mg-card rounded-bl-lg px-5 py-3">
                      <Markdown text={c.text} />
                    </div>
                  </div>
                );
              }
              case "task":
                return <TaskCard key={c.id} task={c} />;
              case "error":
                return (
                  <div key={c.id} className="ml-14 flex max-w-2xl items-center gap-3 rounded-3xl border-[3px] border-outline bg-accent-soft px-4 py-3 text-sm font-semibold shadow-pop-sm">
                    <MugHelperAvatar variant={helper?.variant} state="error" size={44} />
                    <span>{c.text}</span>
                  </div>
                );
              case "note":
                return (
                  <div key={c.id} className="ml-14 max-w-2xl whitespace-pre-wrap rounded-3xl border-[2.5px] border-dashed border-outline/40 px-5 py-3 font-mono text-xs text-ink-soft">
                    {c.text}
                  </div>
                );
            }
          })}
          <PlanCard />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t-2 border-line bg-canvas px-8 py-4">
        <form
          className="mx-auto flex max-w-4xl items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <button type="button" className="mg-btn h-[52px] shrink-0 px-3" title="New chat" onClick={newChat} disabled={busy}>
            <IconSparkle size={22} />
          </button>
          <div className="flex min-h-[52px] flex-1 items-center rounded-3xl border-[2.5px] border-outline bg-card px-4 shadow-pop-sm transition focus-within:border-accent">
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setTyping(e.target.value.trim().length > 0);
              }}
              onFocus={() => setTyping(text.trim().length > 0)}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(text);
                }
              }}
              placeholder={
                settings?.hasGroqKey
                  ? `Ask ${helper?.name ?? "Mugsy"} to tidy files, triage email or browse…`
                  : "Add your free Groq API key in Settings to start"
              }
              className="max-h-40 w-full resize-none bg-transparent py-3 text-[15px] text-ink placeholder:text-ink-soft/70 focus:outline-none"
            />
          </div>
          <button type="submit" className="mg-btn-primary h-[52px] shrink-0 px-5" disabled={busy || !text.trim()}>
            <IconSend size={20} /> Send
          </button>
        </form>
        <p className="mx-auto mt-2 max-w-4xl text-center text-xs text-ink-soft">
          {settings?.autonomousMode ? "Autonomous mode" : "Step-by-step approval"} ·{" "}
          {settings?.dryRun ? "Dry-run preview ON · " : ""}
          {settings?.model} · max {settings?.maxSteps} steps
        </p>
      </div>
    </div>
  );
}
