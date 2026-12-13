import { IconCheck, IconStop, IconX } from "@mugsy/brand";
import { useState } from "react";
import type { ChatItem, RunState } from "@shared/types";

type Task = Extract<ChatItem, { kind: "task" }>;

const REASON: Record<string, string> = {
  done: "Finished",
  stopped: "Stopped",
  "max-steps": "Paused at step limit",
  error: "Hit a snag",
};

/** Rounded task-progress card with a clear Stop button. */
export function TaskCard({ task, run, chatId }: { task: Task; run: RunState; chatId: string }) {
  const [open, setOpen] = useState(false);
  const live = task.running && run.phase !== "idle";
  const pct = live && run.maxSteps ? Math.min(100, Math.round((run.step / run.maxSteps) * 100)) : 100;
  const shown = live || open ? task.steps : task.steps.slice(-3);

  return (
    <div className="ml-14 max-w-2xl animate-pop-in mg-card p-4">
      <div className="flex items-center gap-3">
        {live ? (
          <span className="mg-badge-live">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            {run.phase === "waiting" ? "Waiting for you" : run.phase === "queued" ? "In line" : run.phase === "thinking" ? "Thinking" : "Working"}
          </span>
        ) : (
          <span className="mg-badge">{REASON[task.reason ?? "done"]}</span>
        )}
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-soft">
          {live
            ? run.phase === "queued"
              ? "Waiting for a free helper slot — other chats are busy"
              : run.label ?? "Planning the next step…" : `${task.steps.length} step${task.steps.length === 1 ? "" : "s"}`}
          {!live && task.usage?.prompt ? ` · ${(task.usage.prompt + task.usage.completion).toLocaleString()} tokens` : ""}
        </p>
        {live ? (
          <button className="mg-btn px-3 py-1.5 text-sm" onClick={() => window.mugsy.agent.stop(chatId)}>
            <IconStop size={18} /> Stop
          </button>
        ) : task.steps.length > 3 ? (
          <button className="mg-btn-ghost text-sm" onClick={() => setOpen(!open)}>
            {open ? "Less" : "All steps"}
          </button>
        ) : null}
      </div>

      {live ? (
        <div className="mt-3 h-3.5 overflow-hidden rounded-full border-2 border-outline bg-sunken">
          <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${Math.max(6, pct)}%` }} />
        </div>
      ) : null}

      {shown.length ? (
        <ol className="mt-3 space-y-1.5">
          {shown.map((s) => (
            <li key={s.callId} className="flex items-start gap-2.5 text-sm">
              <span className="mt-0.5 shrink-0">
                {s.ok === undefined ? (
                  <span className="block h-[18px] w-[18px] animate-spin rounded-full border-[2.5px] border-outline/30 border-t-accent" />
                ) : s.ok ? (
                  <IconCheck size={18} />
                ) : (
                  <span className="grid h-[18px] w-[18px] place-items-center">
                    <IconX size={12} />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{s.summary}</span>
                {s.ok === false && s.preview ? <span className="block truncate text-xs text-ink-soft">{s.preview}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
