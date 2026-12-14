import { IconCheck, IconCup, IconFolder, IconGlobe, IconSparkle, IconX, MugHelperAvatar } from "@mugsy/brand";
import type { ActivityEntry, ChatMeta } from "@shared/types";
import type { ReactNode } from "react";
import { PageHeader } from "../components/ui";
import { helperOf, useStore } from "../lib/store";

const ICON: Record<ActivityEntry["icon"], ReactNode> = {
  tool: <IconSparkle size={20} />,
  ok: <IconCheck size={20} />,
  fail: <IconX size={16} />,
  file: <IconFolder size={20} />,
  web: <IconGlobe size={20} />,
  info: <IconCup size={20} />,
};

const PHASE: Record<ChatMeta["phase"], string> = {
  idle: "Idle",
  queued: "In line",
  thinking: "Thinking",
  working: "Working",
  waiting: "Needs you",
};

export function ActivityScreen() {
  const metas = useStore((s) => s.metas);
  const activity = useStore((s) => s.activity);
  const settings = useStore((s) => s.settings);
  const openChat = useStore((s) => s.openChat);
  const live = metas.filter((m) => m.phase !== "idle" || m.needsYou);
  const titleOf = (id: string) => metas.find((m) => m.id === id)?.title ?? "Deleted chat";

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        title="Activity"
        subtitle="Everything your helpers are doing, across every chat. They keep going while Muggo is minimized."
        right={
          live.length ? (
            <span className="mg-badge-live">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> {live.length} working · up to {settings?.maxParallel} at once
            </span>
          ) : null
        }
      />

      <div className="grid grid-cols-[1fr_1.3fr] gap-6">
        <section className="mg-card self-start p-5">
          <h2 className="text-lg font-extrabold">Working right now</h2>
          <p className="mb-4 text-sm text-ink-soft">Click one to jump into its chat.</p>
          {live.length ? (
            <ul className="space-y-2">
              {live.map((m) => {
                const h = helperOf(settings, m.helperId);
                return (
                  <li key={m.id}>
                    <button onClick={() => openChat(m.id)} className="mg-row flex w-full items-center gap-3 p-2.5 text-left transition hover:-translate-y-0.5">
                      <MugHelperAvatar variant={h?.variant} state={m.needsYou ? "waiting" : m.phase === "working" ? "working" : "thinking"} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold">{m.title}</span>
                        <span className="text-xs font-semibold text-ink-soft">{h?.name}</span>
                      </span>
                      <span className={m.needsYou ? "mg-badge-live" : "mg-badge"}>{m.needsYou ? "Needs you" : PHASE[m.phase]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-2xl border-[3px] border-dashed border-outline/40 p-6 text-center text-sm text-ink-soft">
              All helpers are resting. Start a task in any chat.
            </p>
          )}
        </section>

        <section className="mg-card flex max-h-[74vh] flex-col p-5">
          <h2 className="text-lg font-extrabold">Every step</h2>
          <p className="mb-4 text-sm text-ink-soft">Newest first, since Muggo opened.</p>
          <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {activity.length ? (
              activity.map((a) => (
                <li key={a.id} className="mg-row flex gap-3 p-3">
                  <span className="mg-tile mt-0.5 h-8 w-8 rounded-xl">{ICON[a.icon]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{a.text}</span>
                    <button onClick={() => openChat(a.chatId)} className="block max-w-full truncate text-xs font-semibold text-accent hover:underline">
                      {titleOf(a.chatId)}
                    </button>
                    {a.detail ? <span className="block truncate font-mono text-xs text-ink-soft">{a.detail}</span> : null}
                  </span>
                  <time className="shrink-0 text-xs text-ink-soft">{new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                </li>
              ))
            ) : (
              <li className="rounded-2xl border-[3px] border-dashed border-outline/40 p-6 text-center text-sm text-ink-soft">Nothing brewed yet today.</li>
            )}
          </ol>
        </section>
      </div>
    </div>
  );
}
