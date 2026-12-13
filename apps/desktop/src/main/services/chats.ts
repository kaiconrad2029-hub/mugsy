/**
 * Chats: every helper has its own chats, each with its own transcript, AI history,
 * worker state, confirmations, dry-run plan, file list and browser tab.
 *
 * Saved to userData/chats/<id>.json (transcript + AI history) so chats survive restarts.
 * Live state (running, waiting for you…) is kept in memory only.
 */
import { app } from "electron";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type {
  ActivityEntry,
  AppEvent,
  BrowserStatus,
  ChatItem,
  ChatMeta,
  ChatSnapshot,
  ConfirmKind,
  Confirmation,
  FileChange,
  PlannedOp,
  RunState,
} from "../../shared/types";

const MAX_ITEMS = 400;
const MAX_HISTORY = 160;

interface StoredChat {
  id: string;
  helperId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  items: ChatItem[];
  history: ChatCompletionMessageParam[];
}

const dir = () => join(app.getPath("userData"), "chats");
const uid = () => randomUUID().slice(0, 12);

export class ChatSession {
  meta: ChatMeta;
  items: ChatItem[];
  history: ChatCompletionMessageParam[];
  run: RunState = { phase: "idle", step: 0, maxSteps: 0 };
  confirmations: Confirmation[] = [];
  plan: PlannedOp[] = [];
  files: FileChange[] = [];
  browser: BrowserStatus = { open: false };
  private pending = new Map<string, (ok: boolean) => void>();

  constructor(
    stored: StoredChat,
    private hub: ChatHub,
  ) {
    this.meta = {
      id: stored.id,
      helperId: stored.helperId,
      title: stored.title,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      phase: "idle",
      needsYou: false,
      unread: false,
    };
    this.items = stored.items ?? [];
    // drop task cards that were mid-run when the app closed
    this.items = this.items.map((i) => (i.kind === "task" && i.running ? { ...i, running: false, reason: "stopped" as const } : i));
    this.history = stored.history ?? [];
  }

  get id() {
    return this.meta.id;
  }

  snapshot(): ChatSnapshot {
    return {
      meta: this.meta,
      items: this.items,
      run: this.run,
      confirmations: this.confirmations,
      plan: this.plan,
      files: this.files,
      browser: this.browser,
    };
  }

  toStored(): StoredChat {
    return {
      id: this.meta.id,
      helperId: this.meta.helperId,
      title: this.meta.title,
      createdAt: this.meta.createdAt,
      updatedAt: this.meta.updatedAt,
      items: this.items.slice(-MAX_ITEMS),
      history: trimHistory(this.history, MAX_HISTORY),
    };
  }

  private touch() {
    this.meta.updatedAt = Date.now();
    this.hub.save(this);
    this.hub.metasChanged();
  }

  upsertItem(item: ChatItem) {
    const i = this.items.findIndex((x) => x.id === item.id);
    if (i >= 0) this.items[i] = item;
    else this.items.push(item);
    this.hub.emit({ type: "item", chatId: this.id, item });
    this.touch();
  }

  addUser(text: string): ChatItem {
    const item: ChatItem = { id: uid(), kind: "user", text, at: Date.now() };
    if (!this.items.some((i) => i.kind === "user") && /^New chat$/.test(this.meta.title)) {
      this.meta.title = titleFrom(text);
    }
    this.upsertItem(item);
    return item;
  }

  note(text: string) {
    this.upsertItem({ id: uid(), kind: "note", text, at: Date.now() });
  }

  info(text: string) {
    this.upsertItem({ id: uid(), kind: "info", text, at: Date.now() });
  }

  setRun(run: RunState) {
    this.run = run;
    this.meta.phase = run.phase;
    this.hub.emit({ type: "run", chatId: this.id, run });
    this.hub.metasChanged();
  }

  endRun(reason: "done" | "stopped" | "max-steps" | "error") {
    this.setRun({ phase: "idle", step: 0, maxSteps: 0 });
    this.meta.lastEnd = { reason, at: Date.now() };
    if (this.hub.viewing !== this.id && reason !== "stopped") this.meta.unread = true;
    this.hub.metasChanged();
  }

  markRead() {
    if (this.meta.unread) {
      this.meta.unread = false;
      this.hub.metasChanged();
    }
  }

  ask(kind: ConfirmKind, title: string, detail: string, approveLabel?: string): Promise<boolean> {
    const id = randomUUID();
    const c: Confirmation = { id, kind, title, detail, approveLabel };
    this.confirmations.push(c);
    this.meta.needsYou = true;
    this.hub.emit({ type: "confirm", chatId: this.id, confirmation: c });
    this.hub.metasChanged();
    if (kind === "human") this.hub.emit({ type: "focus-browser", chatId: this.id });
    return new Promise<boolean>((resolve) => this.pending.set(id, resolve));
  }

  respond(id: string, approved: boolean) {
    const resolve = this.pending.get(id);
    if (!resolve) return;
    this.pending.delete(id);
    this.confirmations = this.confirmations.filter((c) => c.id !== id);
    this.meta.needsYou = this.confirmations.length > 0;
    resolve(approved);
    this.hub.emit({ type: "confirm-resolved", chatId: this.id, id, approved });
    this.hub.metasChanged();
  }

  declineAll() {
    for (const id of [...this.pending.keys()]) this.respond(id, false);
  }

  addPlan(op: Omit<PlannedOp, "id">) {
    this.plan.push({ ...op, id: randomUUID() });
    this.hub.emit({ type: "plan", chatId: this.id, ops: [...this.plan] });
  }

  takePlan(): PlannedOp[] {
    const ops = this.plan;
    this.plan = [];
    this.hub.emit({ type: "plan", chatId: this.id, ops: [] });
    return ops;
  }

  addFile(change: FileChange) {
    this.files = [change, ...this.files].slice(0, 200);
    this.hub.emit({ type: "file-change", chatId: this.id, change });
    if (change.op !== "read") this.activity("file", `${change.op} ${change.path}`, change.to);
  }

  setBrowser(status: BrowserStatus) {
    const urlChanged = status.url && status.url !== this.browser.url;
    this.browser = status;
    this.hub.emit({ type: "browser", chatId: this.id, status });
    if (urlChanged && !status.loading) this.activity("web", status.title || status.url!, status.url);
  }

  activity(icon: ActivityEntry["icon"], text: string, detail?: string) {
    this.hub.emit({ type: "activity", entry: { id: randomUUID(), at: Date.now(), chatId: this.id, icon, text, detail } });
  }
}

export class ChatHub {
  private sessions = new Map<string, ChatSession>();
  private saveTimers = new Map<string, NodeJS.Timeout>();
  private metaTimer: NodeJS.Timeout | null = null;
  /** chat currently open in the UI (for unread badges) */
  viewing: string | null = null;

  constructor(public emit: (e: AppEvent) => void) {}

  load() {
    mkdirSync(dir(), { recursive: true });
    for (const f of readdirSync(dir())) {
      if (!f.endsWith(".json")) continue;
      try {
        const stored = JSON.parse(readFileSync(join(dir(), f), "utf8")) as StoredChat;
        if (stored?.id) this.sessions.set(stored.id, new ChatSession(stored, this));
      } catch {
        /* skip a damaged chat file */
      }
    }
  }

  list(): ChatMeta[] {
    return [...this.sessions.values()].map((s) => s.meta).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  get(id: string): ChatSession | undefined {
    return this.sessions.get(id);
  }

  all() {
    return [...this.sessions.values()];
  }

  create(helperId: string): ChatSession {
    const now = Date.now();
    // don't pile up blank chats: reuse this helper's empty one if there is one
    const blank = [...this.sessions.values()].find((x) => x.meta.helperId === helperId && x.items.length === 0 && x.run.phase === "idle");
    if (blank) {
      blank.meta.updatedAt = now;
      this.save(blank);
      this.metasChanged(true);
      return blank;
    }
    const s = new ChatSession({ id: uid(), helperId, title: "New chat", createdAt: now, updatedAt: now, items: [], history: [] }, this);
    this.sessions.set(s.id, s);
    this.save(s);
    this.metasChanged(true);
    return s;
  }

  /** newest chat for a helper, creating one if it has none */
  latestFor(helperId: string): ChatSession {
    const found = this.list().find((m) => m.helperId === helperId);
    return found ? this.sessions.get(found.id)! : this.create(helperId);
  }

  async remove(id: string) {
    const s = this.sessions.get(id);
    if (!s) return;
    s.declineAll();
    this.sessions.delete(id);
    clearTimeout(this.saveTimers.get(id));
    this.saveTimers.delete(id);
    await rm(join(dir(), `${id}.json`), { force: true });
    this.metasChanged(true);
  }

  rename(id: string, title: string) {
    const s = this.sessions.get(id);
    if (!s) return;
    s.meta.title = title.trim().slice(0, 80) || s.meta.title;
    this.save(s);
    this.metasChanged(true);
  }

  /** debounced write of one chat */
  save(s: ChatSession) {
    clearTimeout(this.saveTimers.get(s.id));
    this.saveTimers.set(
      s.id,
      setTimeout(() => void this.write(s), 400),
    );
  }

  private async write(s: ChatSession) {
    this.saveTimers.delete(s.id);
    if (!this.sessions.has(s.id)) return;
    const file = join(dir(), `${s.id}.json`);
    const tmp = file + ".tmp";
    try {
      await writeFile(tmp, JSON.stringify(s.toStored()), "utf8");
      await rename(tmp, file);
    } catch {
      /* disk full / locked — next change retries */
    }
  }

  async flush() {
    const pending = [...this.saveTimers.keys()];
    for (const id of pending) {
      clearTimeout(this.saveTimers.get(id));
      const s = this.sessions.get(id);
      if (s) await this.write(s);
    }
  }

  /** throttled broadcast of the chat list */
  metasChanged(now = false) {
    if (now) {
      if (this.metaTimer) clearTimeout(this.metaTimer);
      this.metaTimer = null;
      this.emit({ type: "chats", chats: this.list() });
      return;
    }
    if (this.metaTimer) return;
    this.metaTimer = setTimeout(() => {
      this.metaTimer = null;
      this.emit({ type: "chats", chats: this.list() });
    }, 120);
  }

  existsOnDisk(id: string) {
    return existsSync(join(dir(), `${id}.json`));
  }
}

function titleFrom(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 42 ? t.slice(0, 40).trimEnd() + "…" : t || "New chat";
}

/** keep the newest messages, always starting at a user turn so tool replies are never orphaned */
function trimHistory(h: ChatCompletionMessageParam[], max: number) {
  if (h.length <= max) return h;
  let start = h.length - max;
  while (start < h.length && h[start].role !== "user") start++;
  return h.slice(start);
}
