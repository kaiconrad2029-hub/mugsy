import type { MugState } from "@mugsy/brand";
import { useEffect, useState } from "react";
import { create } from "zustand";
import type { AgentEvent, BrowserStatus, ConfirmKind, FileChange, PlannedOp, SettingsView } from "@shared/types";

export type Screen = "chat" | "helpers" | "activity" | "sites" | "email" | "settings";

export interface TaskStep {
  callId: string;
  name: string;
  summary: string;
  ok?: boolean;
  preview?: string;
}

export type ChatItem =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string; helperId: string }
  | { id: string; kind: "error"; text: string }
  | { id: string; kind: "note"; text: string }
  | {
      id: string;
      kind: "task";
      runId: string;
      steps: TaskStep[];
      running: boolean;
      reason?: string;
      usage?: { prompt: number; completion: number };
    };

export interface Confirmation {
  id: string;
  kind: ConfirmKind;
  title: string;
  detail: string;
  approveLabel?: string;
}

export interface ActivityEntry {
  id: string;
  at: number;
  icon: "tool" | "ok" | "fail" | "file" | "web" | "info";
  text: string;
  detail?: string;
}

interface RunState {
  runId: string | null;
  state: "idle" | "thinking" | "working" | "waiting";
  step: number;
  maxSteps: number;
  label?: string;
  /** name of the tool currently running — drives the mug's expression */
  tool?: string;
}

interface Store {
  screen: Screen;
  setScreen: (s: Screen) => void;
  drawerOpen: boolean;
  toggleDrawer: () => void;

  settings: SettingsView | null;
  setSettings: (s: SettingsView) => void;

  chat: ChatItem[];
  run: RunState;
  confirmations: Confirmation[];
  plan: PlannedOp[];
  files: FileChange[];
  browser: BrowserStatus;
  activity: ActivityEntry[];
  /** short-lived mood after a task ends (happy / error) */
  mood: { state: MugState; until: number } | null;
  /** user is typing in the composer → the mug "listens" */
  typing: boolean;
  setTyping: (v: boolean) => void;

  pushUser: (text: string) => void;
  pushNote: (text: string) => void;
  clearChat: () => void;
  clearPlan: () => void;
  handle: (e: AgentEvent) => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const log = (s: Store, entry: Omit<ActivityEntry, "id" | "at">): ActivityEntry[] =>
  [{ id: uid(), at: Date.now(), ...entry }, ...s.activity].slice(0, 300);

export const useStore = create<Store>((set, get) => ({
  screen: "chat",
  setScreen: (screen) => set({ screen }),
  drawerOpen: true,
  toggleDrawer: () => set((s) => ({ drawerOpen: !s.drawerOpen })),

  settings: null,
  setSettings: (settings) => set({ settings }),

  chat: [],
  run: { runId: null, state: "idle", step: 0, maxSteps: 0 },
  confirmations: [],
  plan: [],
  files: [],
  browser: { open: false },
  activity: [],
  mood: null,
  typing: false,
  setTyping: (typing) => {
    if (get().typing !== typing) set({ typing });
  },

  pushUser: (text) => set((s) => ({ chat: [...s.chat, { id: uid(), kind: "user", text }] })),
  pushNote: (text) => set((s) => ({ chat: [...s.chat, { id: uid(), kind: "note", text }] })),
  clearChat: () => set({ chat: [], plan: [] }),
  clearPlan: () => set({ plan: [] }),

  handle: (e) => {
    const s = get();
    const updateTask = (runId: string, fn: (t: Extract<ChatItem, { kind: "task" }>) => Extract<ChatItem, { kind: "task" }>) =>
      s.chat.map((c) => (c.kind === "task" && c.runId === runId ? fn(c) : c));

    switch (e.type) {
      case "run-start":
        set({
          run: { runId: e.runId, state: "thinking", step: 0, maxSteps: s.settings?.maxSteps ?? 0 },
          chat: [...s.chat, { id: uid(), kind: "task", runId: e.runId, steps: [], running: true }],
        });
        break;
      case "status":
        set({ run: { ...s.run, runId: e.runId, state: e.state, step: e.step, maxSteps: e.maxSteps, label: e.label } });
        break;
      case "assistant":
        set({ chat: [...s.chat, { id: uid(), kind: "assistant", text: e.text, helperId: s.settings?.activeHelperId ?? "" }] });
        break;
      case "tool-start":
        set({
          run: { ...s.run, tool: e.name },
          chat: updateTask(e.runId, (t) => ({ ...t, steps: [...t.steps, { callId: e.callId, name: e.name, summary: e.summary }] })),
          activity: log(s, { icon: "tool", text: e.summary, detail: e.name }),
        });
        break;
      case "tool-end":
        set({
          chat: updateTask(e.runId, (t) => ({
            ...t,
            steps: t.steps.map((st) => (st.callId === e.callId ? { ...st, ok: e.ok, preview: e.preview } : st)),
          })),
          activity: log(s, { icon: e.ok ? "ok" : "fail", text: e.ok ? `Done: ${e.name}` : `Didn't work: ${e.name}`, detail: e.preview }),
        });
        break;
      case "confirm":
        set({ confirmations: [...s.confirmations, { id: e.id, kind: e.kind, title: e.title, detail: e.detail, approveLabel: e.approveLabel }] });
        break;
      case "confirm-resolved":
        set({
          confirmations: s.confirmations.filter((c) => c.id !== e.id),
          activity: log(s, { icon: "info", text: e.approved ? "You approved a step" : "You declined a step" }),
        });
        break;
      case "plan":
        set({ plan: e.ops });
        break;
      case "file-change":
        set({
          files: [e.change, ...s.files].slice(0, 200),
          activity: e.change.op === "read" ? s.activity : log(s, { icon: "file", text: `${e.change.op} ${e.change.path}`, detail: e.change.to }),
        });
        break;
      case "browser":
        set({
          browser: e.status,
          activity:
            e.status.url && e.status.url !== s.browser.url ? log(s, { icon: "web", text: e.status.title || e.status.url, detail: e.status.url }) : s.activity,
        });
        break;
      case "error":
        set({ chat: [...s.chat, { id: uid(), kind: "error", text: e.message }], mood: { state: "error", until: Date.now() + 4500 } });
        break;
      case "run-end":
        set({
          run: { runId: null, state: "idle", step: 0, maxSteps: 0 },
          confirmations: [],
          chat: updateTask(e.runId, (t) => ({ ...t, running: false, reason: e.reason, usage: e.usage })),
          mood:
            e.reason === "done"
              ? { state: "happy", until: Date.now() + 3200 }
              : e.reason === "error"
                ? { state: "error", until: Date.now() + 4500 }
                : null,
        });
        break;
    }
  },
}));

export const activeHelperOf = (s: SettingsView | null) => s?.helpers.find((h) => h.id === s.activeHelperId) ?? s?.helpers[0];

const READ_TOOLS = new Set([
  "list_directory",
  "find_files",
  "read_file",
  "email_list_unread",
  "email_read",
  "email_list_folders",
  "browser_snapshot",
  "browser_page_text",
  "list_saved_sites",
]);

/**
 * What the active mug should look like right now, based on what Mugsy is doing:
 * needs you → waiting · AI call → thinking · reading tools → reading · other tools → working ·
 * just finished → happy · failed → error · you're typing → listening · no Groq key → sleepy.
 */
export function useMugState(): MugState {
  const run = useStore((s) => s.run);
  const mood = useStore((s) => s.mood);
  const typing = useStore((s) => s.typing);
  const waitingOnUser = useStore((s) => s.confirmations.length > 0);
  const hasKey = useStore((s) => s.settings?.hasGroqKey ?? true);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!mood) return;
    const t = setTimeout(() => tick((x) => x + 1), Math.max(0, mood.until - Date.now()) + 30);
    return () => clearTimeout(t);
  }, [mood]);

  if (waitingOnUser || run.state === "waiting") return "waiting";
  if (run.state === "thinking") return "thinking";
  if (run.state === "working") return run.tool && READ_TOOLS.has(run.tool) ? "reading" : "working";
  if (mood && mood.until > Date.now()) return mood.state;
  if (typing) return "listening";
  if (!hasKey) return "sleepy";
  return "idle";
}
