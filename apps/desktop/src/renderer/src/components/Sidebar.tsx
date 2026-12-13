import {
  IconActivity,
  IconBean,
  IconChevron,
  IconEnvelope,
  IconGear,
  IconKeyring,
  IconMugs,
  IconPlus,
  IconX,
  MugHelperAvatar,
  MugsyWordmark,
} from "@mugsy/brand";
import type { ChatMeta, Helper } from "@shared/types";
import { useState, type ReactNode } from "react";
import {
  useChatMood,
  useHelperMood,
  useStore,
  type Screen,
} from "../lib/store";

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

const NAV: {
  id: Screen;
  label: string;
  icon: (p: { size?: number }) => ReactNode;
}[] = [
  { id: "helpers", label: "Helpers", icon: IconMugs },
  { id: "activity", label: "Activity", icon: IconActivity },
  { id: "sites", label: "Logins", icon: IconKeyring },
  { id: "email", label: "Email", icon: IconEnvelope },
  { id: "settings", label: "Settings", icon: IconGear },
];

export function Sidebar() {
  const settings = useStore((s) => s.settings);
  const screen = useStore((s) => s.screen);
  const setScreen = useStore((s) => s.setScreen);
  const currentChatId = useStore((s) => s.currentChatId);
  const logoMood = useChatMood(currentChatId);

  return (
    <aside className="flex w-[292px] shrink-0 flex-col border-r-[3px] border-outline bg-card">
      <div
        className={`drag flex items-center px-5 ${settings?.platform === "darwin" ? "pt-10" : "pt-5"} pb-3`}
      >
        <MugsyWordmark size={38} state={logoMood} />
      </div>

      <div className="no-drag flex items-center justify-between px-5 pb-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">
          Your helpers
        </span>
        <button
          className="mg-btn-ghost px-2 py-1 text-xs"
          onClick={() => setScreen("helpers")}
          title="Add or edit helpers"
        >
          <IconPlus size={14} /> Helper
        </button>
      </div>

      <div className="no-drag min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {settings?.helpers.map((h) => (
          <HelperGroup key={h.id} helper={h} />
        ))}
      </div>

      {!settings?.hasGroqKey ? (
        <div className="no-drag px-3 pb-2">
          <button
            onClick={() => setScreen("settings")}
            className="flex w-full items-center gap-2 rounded-2xl border-[2.5px] border-outline bg-accent px-3 py-2 text-left text-xs font-extrabold text-on-accent shadow-pop-sm"
          >
            <IconBean size={20} /> Add your free Groq key to start →
          </button>
        </div>
      ) : null}

      <nav className="no-drag grid grid-cols-5 gap-1 border-t-[3px] border-outline px-2 py-2.5">
        {NAV.map(({ id, label, icon: Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              onClick={() => setScreen(id)}
              title={label}
              className={`flex flex-col items-center gap-1 rounded-2xl border-[2.5px] py-1.5 text-[10.5px] font-extrabold transition ${
                active
                  ? "border-outline bg-accent text-on-accent shadow-pop-sm"
                  : "border-transparent text-ink-soft hover:bg-accent-soft hover:text-ink"
              }`}
            >
              <span
                className={`mg-tile h-9 w-9 rounded-xl ${active ? "bg-cream-50" : ""}`}
                style={{ boxShadow: "none" }}
              >
                <Icon size={24} />
              </span>
              {label}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

function HelperGroup({ helper }: { helper: Helper }) {
  const metas = useStore((s) => s.metas);
  const currentChatId = useStore((s) => s.currentChatId);
  const screen = useStore((s) => s.screen);
  const openHelper = useStore((s) => s.openHelper);
  const newChat = useStore((s) => s.newChat);
  const { mood, running, needsYou, unread } = useHelperMood(helper.id);
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);

  const chats = metas.filter((m) => m.helperId === helper.id);
  const allQueued =
    running > 0 &&
    chats.filter((c) => c.phase !== "idle").every((c) => c.phase === "queued");
  const active = screen === "chat" && chats.some((c) => c.id === currentChatId);
  const shown = all ? chats : chats.slice(0, 4);

  const status = needsYou
    ? "Needs you"
    : running > 1
      ? `${running} tasks running`
      : allQueued
        ? "Waiting in line"
        : running === 1
          ? MOOD_TEXT[mood]
          : unread
            ? `${unread} new result${unread === 1 ? "" : "s"}`
            : chats.length
              ? `${chats.length} chat${chats.length === 1 ? "" : "s"}`
              : "Start a chat";

  return (
    <div
      className={`rounded-3xl border-[2.5px] transition ${
        active
          ? "border-outline bg-tile shadow-pop-sm"
          : "border-transparent hover:border-outline/20 hover:bg-sunken"
      }`}
    >
      <div className="flex items-center gap-1.5 p-1.5">
        <button
          onClick={() => openHelper(helper.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl text-left"
        >
          <MugHelperAvatar variant={helper.variant} state={mood} size={48} />
          <span className="min-w-0">
            <span className="block truncate font-extrabold leading-tight">
              {helper.name}
            </span>
            <span
              className={`flex items-center gap-1.5 text-xs font-bold ${needsYou ? "text-accent" : "text-ink-soft"}`}
            >
              {running ? (
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
              ) : null}
              <span className="truncate">{status}</span>
            </span>
          </span>
        </button>
        {needsYou ? <span className="mg-badge-live px-2">!</span> : null}
        <button
          onClick={() => newChat(helper.id)}
          title={`New chat with ${helper.name}`}
          className="mg-tile h-8 w-8 rounded-xl transition hover:-translate-y-0.5"
        >
          <IconPlus size={15} />
        </button>
        {chats.length ? (
          <button
            onClick={() => setOpen(!open)}
            title={open ? "Hide chats" : "Show chats"}
            className="mg-btn-ghost h-8 w-7 justify-center px-0"
          >
            <IconChevron
              size={14}
              className={`transition ${open ? "rotate-90" : ""}`}
            />
          </button>
        ) : null}
      </div>

      {open && chats.length ? (
        <ul className="space-y-0.5 px-2 pb-2">
          {shown.map((c) => (
            <ChatRow
              key={c.id}
              meta={c}
              active={screen === "chat" && c.id === currentChatId}
            />
          ))}
          {chats.length > 4 ? (
            <li>
              <button
                onClick={() => setAll(!all)}
                className="w-full rounded-xl px-2.5 py-1 text-left text-xs font-bold text-ink-soft hover:text-ink"
              >
                {all ? "Show fewer" : `Show ${chats.length - 4} more`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function ChatRow({ meta, active }: { meta: ChatMeta; active: boolean }) {
  const openChat = useStore((s) => s.openChat);
  const deleteChat = useStore((s) => s.deleteChat);
  const busy = meta.phase !== "idle";

  return (
    <li className="group relative">
      <button
        onClick={() => openChat(meta.id)}
        className={`flex w-full items-center gap-2 rounded-xl border-2 py-1.5 pl-2 pr-7 text-left text-[13px] transition ${
          active
            ? "border-outline bg-accent font-extrabold text-on-accent"
            : "border-transparent font-semibold text-ink-soft hover:bg-card hover:text-ink"
        }`}
      >
        <span className="grid w-3 shrink-0 place-items-center">
          {meta.needsYou ? (
            <span
              className={`h-2.5 w-2.5 animate-pulse rounded-full ${active ? "bg-cream-50" : "bg-accent"}`}
              title="Needs you"
            />
          ) : busy ? (
            <span
              className={`block h-3 w-3 animate-spin rounded-full border-2 ${active ? "border-cream-50/40 border-t-cream-50" : "border-outline/25 border-t-accent"}`}
              title={
                meta.phase === "queued" ? "Waiting for a free slot" : "Working"
              }
            />
          ) : meta.unread ? (
            <span
              className="h-2 w-2 rounded-full bg-accent"
              title="New result"
            />
          ) : (
            <span
              className={`h-1.5 w-1.5 rounded-full ${active ? "bg-cream-50/70" : "bg-outline/25"}`}
            />
          )}
        </span>
        <span className="truncate">{meta.title}</span>
      </button>
      <button
        onClick={() => {
          if (window.confirm(`Delete the chat “${meta.title}”?`))
            void deleteChat(meta.id);
        }}
        title="Delete chat"
        className={`absolute right-1 top-1/2 hidden -translate-y-1/2 rounded-lg p-1 group-hover:block ${active ? "hover:bg-accent-hover" : "hover:bg-sunken"}`}
      >
        <IconX size={12} />
      </button>
    </li>
  );
}
