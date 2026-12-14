import type { MugState } from "@mugsy/brand";
import type { ActivityEntry, AppEvent, ChatItem, ChatMeta, ChatSnapshot, SettingsView, UpdateStatus } from "@shared/types";
import { useEffect, useState } from "react";
import { create } from "zustand";

export type Screen = "chat" | "helpers" | "activity" | "sites" | "email" | "settings";
export type DrawerTab = "files" | "web";

interface Store {
  screen: Screen;
  setScreen: (s: Screen) => void;

  settings: SettingsView | null;
  setSettings: (s: SettingsView) => void;

  /** automatic updates (see main/services/updates.ts) */
  update: UpdateStatus | null;

  /** every chat (newest first), with live status */
  metas: ChatMeta[];
  /** chats that have been opened in this session, kept live by events */
  chats: Record<string, ChatSnapshot>;
  currentChatId: string | null;
  drafts: Record<string, string>;
  setDraft: (chatId: string, text: string) => void;

  drawer: { open: boolean; tab: DrawerTab; wide: boolean };
  setDrawer: (patch: Partial<Store["drawer"]>) => void;

  typing: boolean;
  setTyping: (v: boolean) => void;

  activity: ActivityEntry[];

  init: () => Promise<void>;
  openChat: (id: string) => Promise<void>;
  newChat: (helperId: string) => Promise<void>;
  openHelper: (helperId: string) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  handle: (e: AppEvent) => void;
}

const upsertItem = (items: ChatItem[], item: ChatItem) => {
  const i = items.findIndex((x) => x.id === item.id);
  if (i < 0) return [...items, item];
  const next = items.slice();
  next[i] = item;
  return next;
};

export const useStore = create<Store>((set, get) => {
  const patchChat = (id: string, fn: (c: ChatSnapshot) => ChatSnapshot) => {
    const c = get().chats[id];
    if (c) set({ chats: { ...get().chats, [id]: fn(c) } });
  };

  const load = async (snap: ChatSnapshot | null) => {
    if (!snap) return;
    set({ chats: { ...get().chats, [snap.meta.id]: snap }, currentChatId: snap.meta.id, screen: "chat" });
    await window.mugsy.chats.viewing(snap.meta.id);
  };

  return {
    screen: "chat",
    setScreen: (screen) => {
      set({ screen });
      void window.mugsy.chats.viewing(screen === "chat" ? get().currentChatId : null);
    },

    settings: null,
    update: null,
    setSettings: (settings) => set({ settings }),

    metas: [],
    chats: {},
    currentChatId: null,
    drafts: {},
    setDraft: (chatId, text) => set({ drafts: { ...get().drafts, [chatId]: text } }),

    drawer: { open: true, tab: "files", wide: false },
    setDrawer: (patch) => set({ drawer: { ...get().drawer, ...patch } }),

    typing: false,
    setTyping: (typing) => {
      if (get().typing !== typing) set({ typing });
    },

    activity: [],

    init: async () => {
      const [settings, metas] = await Promise.all([window.mugsy.settings.get(), window.mugsy.chats.list()]);
      set({ settings, metas });
      void window.mugsy.update.status().then((update) => set({ update }));
      const last = settings.lastChatId && metas.find((m) => m.id === settings.lastChatId);
      if (last) await load(await window.mugsy.chats.get(last.id));
      else if (metas[0]) await load(await window.mugsy.chats.get(metas[0].id));
      else await load(await window.mugsy.chats.latestFor(settings.helpers[0].id));
    },

    openChat: async (id) => {
      if (get().currentChatId === id && get().chats[id]) {
        get().setScreen("chat");
        return;
      }
      await load(await window.mugsy.chats.get(id));
    },

    newChat: async (helperId) => {
      await load(await window.mugsy.chats.create(helperId));
    },

    openHelper: async (helperId) => {
      await load(await window.mugsy.chats.latestFor(helperId));
    },

    deleteChat: async (id) => {
      const meta = get().metas.find((m) => m.id === id);
      await window.mugsy.chats.remove(id);
      const chats = { ...get().chats };
      delete chats[id];
      set({ chats });
      if (get().currentChatId === id && meta) {
        const sibling = get().metas.find((m) => m.helperId === meta.helperId && m.id !== id);
        if (sibling) await load(await window.mugsy.chats.get(sibling.id));
        else await load(await window.mugsy.chats.latestFor(meta.helperId));
      }
    },

    handle: (e) => {
      switch (e.type) {
        case "update":
          set({ update: e.status });
          break;
        case "chats": {
          const chats = { ...get().chats };
          for (const m of e.chats) if (chats[m.id]) chats[m.id] = { ...chats[m.id], meta: m };
          set({ metas: e.chats, chats });
          break;
        }
        case "item":
          patchChat(e.chatId, (c) => ({ ...c, items: upsertItem(c.items, e.item) }));
          break;
        case "run":
          patchChat(e.chatId, (c) => ({ ...c, run: e.run }));
          break;
        case "confirm":
          patchChat(e.chatId, (c) => ({ ...c, confirmations: [...c.confirmations, e.confirmation] }));
          break;
        case "confirm-resolved":
          patchChat(e.chatId, (c) => ({ ...c, confirmations: c.confirmations.filter((x) => x.id !== e.id) }));
          break;
        case "plan":
          patchChat(e.chatId, (c) => ({ ...c, plan: e.ops }));
          break;
        case "file-change":
          patchChat(e.chatId, (c) => ({ ...c, files: [e.change, ...c.files].slice(0, 200) }));
          break;
        case "browser": {
          const wasOpen = get().chats[e.chatId]?.browser.open;
          patchChat(e.chatId, (c) => ({ ...c, browser: e.status }));
          // the first time a helper opens a page in the chat you're looking at, show it
          if (e.status.open && !wasOpen && get().currentChatId === e.chatId && get().screen === "chat")
            set({ drawer: { ...get().drawer, open: true, tab: "web" } });
          break;
        }
        case "activity":
          set({ activity: [e.entry, ...get().activity].slice(0, 400) });
          break;
        case "focus-browser":
          if (get().currentChatId === e.chatId && get().screen === "chat") set({ drawer: { ...get().drawer, open: true, tab: "web" } });
          break;
      }
    },
  };
});

export const helperOf = (s: SettingsView | null, helperId: string | undefined) =>
  s?.helpers.find((h) => h.id === helperId) ?? s?.helpers[0];

export const useCurrentChat = () => useStore((s) => (s.currentChatId ? s.chats[s.currentChatId] : undefined));

/** re-render every second while something time-based (a happy/oops mood) is showing */
function useTicker(active: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [active]);
}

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

const recentMood = (meta?: ChatMeta): MugState | null => {
  const end = meta?.lastEnd;
  if (!end) return null;
  const age = Date.now() - end.at;
  if (end.reason === "done" && age < 3200) return "happy";
  if (end.reason === "error" && age < 4500) return "error";
  return null;
};

/**
 * What a chat's mug should look like right now:
 * needs you → waiting · AI call → thinking · reading tools → reading · other tools → working ·
 * just finished → happy · failed → error · you're typing → listening · no AI connected → sleepy.
 */
export function useChatMood(chatId: string | null | undefined): MugState {
  const chat = useStore((s) => (chatId ? s.chats[chatId] : undefined));
  const meta = useStore((s) => s.metas.find((m) => m.id === chatId));
  const typing = useStore((s) => s.typing && s.currentChatId === chatId);
  const hasKey = useStore((s) => s.settings?.hasBrain ?? true);
  const mood = recentMood(meta);
  useTicker(mood !== null);
  const run = chat?.run;
  if (chat?.confirmations.length || meta?.needsYou || run?.phase === "waiting") return "waiting";
  if (run?.phase === "thinking" || run?.phase === "queued" || meta?.phase === "thinking") return "thinking";
  if (run?.phase === "working") return run.tool && READ_TOOLS.has(run.tool) ? "reading" : "working";
  if (meta?.phase === "working") return "working";
  if (mood) return mood;
  if (typing) return "listening";
  if (!hasKey) return "sleepy";
  return "idle";
}

/** A helper's overall mood across all of its chats (for the sidebar). */
export function useHelperMood(helperId: string): { mood: MugState; running: number; needsYou: number; unread: number } {
  const metas = useStore((s) => s.metas);
  const hasKey = useStore((s) => s.settings?.hasBrain ?? true);
  const mine = metas.filter((m) => m.helperId === helperId);
  const moods = mine.map(recentMood).filter(Boolean) as MugState[];
  useTicker(moods.length > 0);
  const running = mine.filter((m) => m.phase !== "idle").length;
  const needsYou = mine.filter((m) => m.needsYou).length;
  const unread = mine.filter((m) => m.unread).length;
  let mood: MugState = hasKey ? "idle" : "sleepy";
  if (needsYou) mood = "waiting";
  else if (mine.some((m) => m.phase === "working")) mood = "working";
  else if (running) mood = "thinking";
  else if (moods.includes("error")) mood = "error";
  else if (moods.includes("happy")) mood = "happy";
  return { mood, running, needsYou, unread };
}
