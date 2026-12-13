import { IconEye } from "@mugsy/brand";
import { useState } from "react";
import type { ChatSnapshot } from "@shared/types";

/** Dry-Run Preview: review queued moves/deletions, then apply or discard. */
export function PlanCard({ chat }: { chat: ChatSnapshot }) {
  const [busy, setBusy] = useState(false);
  const plan = chat.plan;
  if (!plan.length || chat.run.phase !== "idle") return null;

  const apply = async () => {
    setBusy(true);
    await window.mugsy.agent.applyPlan(chat.meta.id);
    setBusy(false);
  };
  const discard = async () => {
    await window.mugsy.agent.discardPlan(chat.meta.id);
  };

  return (
    <div className="ml-14 max-w-2xl animate-pop-in rounded-[1.75rem] border-[3px] border-dashed border-outline bg-tile p-5 shadow-pop">
      <div className="flex items-center gap-2">
        <IconEye size={24} />
        <h3 className="text-lg font-extrabold">Dry-run preview · {plan.length} planned change{plan.length === 1 ? "" : "s"}</h3>
      </div>
      <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto font-mono text-xs">
        {plan.map((op) => (
          <li key={op.id} className="mg-row bg-card px-3 py-2">
            {op.kind === "move" ? `MOVE   ${op.from} → ${op.to}` : op.kind === "delete" ? `${op.permanent ? "DELETE " : "TRASH  "} ${op.path}` : `MKDIR  ${op.path}`}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-2">
        <button className="mg-btn-primary" disabled={busy} onClick={apply}>
          Apply all changes
        </button>
        <button className="mg-btn" disabled={busy} onClick={discard}>
          Discard
        </button>
      </div>
    </div>
  );
}
