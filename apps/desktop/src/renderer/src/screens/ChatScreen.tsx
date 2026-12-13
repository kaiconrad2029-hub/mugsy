import { IconBean, IconCup, IconFolder, IconGlobe, IconInboxBroom, IconPlus, IconSend, IconStop, MugHelperAvatar } from "@mugsy/brand";
import type { ChatSnapshot, Helper } from "@shared/types";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmDock } from "../components/ConfirmDock";
import { PlanCard } from "../components/PlanCard";
import { RightDrawer } from "../components/RightDrawer";
import { TaskCard } from "../components/TaskCard";
import { Markdown } from "../components/ui";
import { helperOf, useChatMood, useCurrentChat, useStore } from "../lib/store";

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
    blurb: "Opens right here, in the Web panel",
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
  const chat = useCurrentChat();
  if (!chat) return null;
  // key: each chat gets a fresh scroll position + composer
  return <ChatView key={chat.meta.id} chat={chat} />;
}

function ChatView({ chat }: { chat: ChatSnapshot }) {
  const settings = useStore((s) => s.settings);
  const setScreen = useStore((s) => s.setScreen);
  const newChat = useStore((s) => s.newChat);
  const setTyping = useStore((s) => s.setTyping);
  const draft = useStore((s) => s.drafts[chat.meta.id] ?? "");
  const setDraft = useStore((s) => s.setDraft);
  const running = useStore((s) => s.metas.filter((m) => m.phase !== "idle").length);
  const helper = helperOf(settings, chat.meta.helperId);
  const mood = useChatMood(chat.meta.id);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(draft);
  const id = chat.meta.id;
  const busy = chat.run.phase !== "idle";

  // remember unsent text per chat
  useEffect(() => () => setDraft(id, inputRef.current?.value ?? ""), [id, setDraft]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [chat.items, chat.plan.length]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [id]);

  const send = async (msg: string) => {
    const t = msg.trim();
    if (!t || busy) return;
    if (!settings?.hasBrain) {
      setScreen("settings");
      return;
    }
    setText("");
    setDraft(id, "");
    setTyping(false);
    await window.mugsy.agent.run(id, t);
  };

  const empty = chat.items.length === 0;
  const lastTaskId = [...chat.items].reverse().find((i) => i.kind === "task")?.id;

  return (
    <>
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        <header className="drag flex items-center gap-3 border-b-2 border-line px-8 py-3">
          <MugHelperAvatar variant={helper?.variant} state={mood} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-extrabold leading-tight">{chat.meta.title}</p>
            <p className="truncate text-xs font-semibold text-ink-soft">
              with {helper?.name ?? "Mugsy"}
              {running > 1 ? ` · ${running} helpers working at once` : ""}
            </p>
          </div>
          <button className="no-drag mg-btn px-3 py-1.5 text-sm" onClick={() => helper && newChat(helper.id)} title={`New chat with ${helper?.name}`}>
            <IconPlus size={16} /> New chat
          </button>
          {/* leave room for the collapsed drawer buttons */}
          <span className="w-10" />
        </header>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-8 pb-6 pt-6">
          {empty ? <Welcome helper={helper} mood={mood} onPick={(s) => (s.prefillOnly ? prefill(s.prompt) : void send(s.prompt))} /> : null}

          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            {chat.items.map((c) => {
              switch (c.kind) {
                case "user":
                  return (
                    <div key={c.id} className="flex animate-pop-in justify-end">
                      <div className="max-w-[75%] whitespace-pre-wrap rounded-3xl rounded-br-lg border-[3px] border-outline bg-accent px-5 py-3 font-semibold text-on-accent shadow-pop">
                        {c.text}
                      </div>
                    </div>
                  );
                case "assistant":
                  return (
                    <div key={c.id} className="flex animate-pop-in items-end gap-3">
                      <MugHelperAvatar variant={helper?.variant} size={44} />
                      <div className="mg-card max-w-[80%] rounded-bl-lg px-5 py-3">
                        <Markdown text={c.text} />
                      </div>
                    </div>
                  );
                case "task":
                  return <TaskCard key={c.id} task={c} run={c.id === lastTaskId ? chat.run : IDLE} chatId={id} />;
                case "error":
                  return (
                    <div
                      key={c.id}
                      className="ml-14 flex max-w-2xl items-center gap-3 rounded-3xl border-[3px] border-outline bg-accent-soft px-4 py-3 text-sm font-semibold shadow-pop-sm"
                    >
                      <MugHelperAvatar variant={helper?.variant} state="error" size={44} />
                      <span>{c.text}</span>
                    </div>
                  );
                case "info":
                  return (
                    <div key={c.id} className="ml-14 flex max-w-2xl animate-pop-in items-center gap-2 text-xs font-semibold text-ink-soft">
                      <IconBean size={18} className="shrink-0" />
                      <span>{c.text}</span>
                      {/ChatGPT plan's usage limit/.test(c.text) ? (
                        <button className="shrink-0 font-bold text-accent underline underline-offset-2" onClick={() => window.mugsy.chatgpt.manageUsage()}>
                          Manage usage
                        </button>
                      ) : null}
                    </div>
                  );
                case "note":
                  return (
                    <div
                      key={c.id}
                      className="ml-14 max-w-2xl whitespace-pre-wrap rounded-3xl border-[2.5px] border-dashed border-outline/40 px-5 py-3 font-mono text-xs text-ink-soft"
                    >
                      {c.text}
                    </div>
                  );
              }
            })}

            {chat.run.phase === "queued" ? (
              <div className="ml-14 flex max-w-2xl animate-pop-in items-center gap-3 rounded-3xl border-[2.5px] border-dashed border-outline px-4 py-3 text-sm">
                <span className="mg-badge">In line</span>
                <span className="flex-1 font-semibold text-ink-soft">
                  {settings?.maxParallel} helpers are already working. This one starts as soon as a slot frees up.
                </span>
                <button className="mg-btn px-3 py-1.5 text-sm" onClick={() => window.mugsy.agent.stop(id)}>
                  <IconStop size={16} /> Cancel
                </button>
              </div>
            ) : null}

            <PlanCard chat={chat} />
          </div>
        </div>

        {/* Composer */}
        <div className="border-t-2 border-line bg-canvas px-8 py-4">
          <form
            className="mx-auto flex max-w-3xl items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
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
                  !settings?.hasBrain
                    ? "Connect a free AI in Settings to start"
                    : busy
                      ? `${helper?.name ?? "Mugsy"} is on it — feel free to switch chats`
                      : `Ask ${helper?.name ?? "Mugsy"} to do something…`
                }
                className="max-h-40 w-full resize-none bg-transparent py-3 text-[15px] text-ink placeholder:text-ink-soft/70 focus:outline-none"
              />
            </div>
            {busy ? (
              <button type="button" className="mg-btn h-[52px] shrink-0 px-5" onClick={() => window.mugsy.agent.stop(id)}>
                <IconStop size={20} /> Stop
              </button>
            ) : (
              <button type="submit" className="mg-btn-primary h-[52px] shrink-0 px-5" disabled={!text.trim()}>
                <IconSend size={20} /> Send
              </button>
            )}
          </form>
          {usingChatGpt(settings) ? (
            <p className="mx-auto mt-2 flex max-w-3xl items-center justify-center gap-2 text-xs font-bold text-ink">
              Using ChatGPT plan
              <button className="font-bold text-accent underline underline-offset-2" onClick={() => window.mugsy.chatgpt.manageUsage()}>
                Manage usage
              </button>
            </p>
          ) : null}
          <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-soft">
            {settings?.autonomousMode ? "Autonomous mode" : "Step-by-step approval"} · {settings?.dryRun ? "Dry-run preview ON · " : ""}
            {brainLine(settings)} · up to {settings?.maxParallel} helpers at once
          </p>
        </div>

        <ConfirmDock chat={chat} />
      </div>
      <RightDrawer chat={chat} covered={false} />
    </>
  );

  function prefill(p: string) {
    setText(p);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(14, 14);
    }, 0);
  }
}

const BRAIN_NAMES = { chatgpt: "ChatGPT plan", groq: "Groq", mistral: "Mistral", gemini: "Gemini", ollama: "Ollama" } as const;
function usingChatGpt(s: ReturnType<typeof useStore.getState>["settings"]) {
  return s?.providerOrder.find((p) => s.providerKeys[p]) === "chatgpt";
}

function brainLine(s: ReturnType<typeof useStore.getState>["settings"]) {
  const on = s?.providerOrder.filter((p) => s.providerKeys[p]) ?? [];
  return on.length ? `AI: ${on.map((p) => BRAIN_NAMES[p]).join(" → ")}` : "No AI connected";
}

const IDLE = { phase: "idle", step: 0, maxSteps: 0 } as const;

function Welcome({
  helper,
  mood,
  onPick,
}: {
  helper?: Helper;
  mood: ReturnType<typeof useChatMood>;
  onPick: (s: (typeof STARTERS)[number]) => void;
}) {
  return (
    <div className="mx-auto mb-6 max-w-3xl">
      <section className="bean-pattern mg-card-strong relative overflow-hidden rounded-4xl p-7">
        <div className="flex items-center gap-6">
          <div className="animate-float">
            <MugHelperAvatar variant={helper?.variant} state={mood} size={124} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold uppercase tracking-wider text-accent">
              {greeting()} <IconCup size={20} className="-mt-1 ml-0.5 inline-block" />
            </p>
            <h1 className="mt-1 text-3xl font-black leading-tight">I'm {helper?.name ?? "Mugsy"}. What can I brew up for you?</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Each chat is its own task. Start a few at once — every helper keeps working while you switch chats or minimize Mugsy.
            </p>
          </div>
        </div>
      </section>
      <div className="mt-5 grid grid-cols-3 gap-4">
        {STARTERS.map((s) => (
          <button key={s.title} onClick={() => onPick(s)} className="group mg-card p-5 text-left transition hover:-translate-y-1 hover:shadow-sticker-lg">
            <span className="mg-tile h-14 w-14 transition group-hover:-rotate-6">{s.icon}</span>
            <span className="mt-4 block text-lg font-extrabold leading-snug">{s.title}</span>
            <span className="mt-1 block text-sm text-ink-soft">{s.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
