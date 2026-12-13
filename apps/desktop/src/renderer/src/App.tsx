import { MugHelperAvatar, syncTheme } from "@mugsy/brand";
import { useEffect } from "react";
import { Sidebar } from "./components/Sidebar";
import { helperOf, useStore } from "./lib/store";
import { ActivityScreen } from "./screens/ActivityScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { EmailScreen } from "./screens/EmailScreen";
import { HelpersScreen } from "./screens/HelpersScreen";
import { SavedSitesScreen } from "./screens/SavedSitesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";

export default function App() {
  const screen = useStore((s) => s.screen);
  const settings = useStore((s) => s.settings);
  const ready = useStore((s) => s.currentChatId !== null);

  useEffect(() => {
    const off = window.mugsy.onEvent(useStore.getState().handle);
    void useStore.getState().init();
    return off;
  }, []);

  // OS theme sync (System) + manual Light/Dark override
  useEffect(() => syncTheme(settings?.theme ?? "system"), [settings?.theme]);

  if (!settings || !ready) {
    return (
      <div className="grid h-full place-items-center">
        <MugHelperAvatar variant="terracotta" state="thinking" size={120} />
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="relative flex min-w-0 flex-1">
        {screen === "chat" ? (
          <ChatScreen />
        ) : (
          <div className="h-full min-w-0 flex-1 overflow-y-auto">
            {screen === "helpers" && <HelpersScreen />}
            {screen === "activity" && <ActivityScreen />}
            {screen === "sites" && <SavedSitesScreen />}
            {screen === "email" && <EmailScreen />}
            {screen === "settings" && <SettingsScreen />}
          </div>
        )}
        <NeedsYouToast />
      </main>
    </div>
  );
}

/** When a helper in ANOTHER chat is waiting on you, say so — wherever you are in the app. */
function NeedsYouToast() {
  const metas = useStore((s) => s.metas);
  const current = useStore((s) => (s.screen === "chat" ? s.currentChatId : null));
  const settings = useStore((s) => s.settings);
  const openChat = useStore((s) => s.openChat);
  const waiting = metas.filter((m) => m.needsYou && m.id !== current);
  if (!waiting.length) return null;
  const m = waiting[0];
  const h = helperOf(settings, m.helperId);
  return (
    <div className="pointer-events-none absolute left-6 top-4 z-40">
      <button
        onClick={() => openChat(m.id)}
        className="pointer-events-auto flex animate-pop-in items-center gap-3 rounded-full border-[3px] border-outline bg-card py-1.5 pl-1.5 pr-5 text-left shadow-sticker"
      >
        <MugHelperAvatar variant={h?.variant} state="waiting" size={40} />
        <span className="text-sm">
          <span className="block font-extrabold">{h?.name ?? "A helper"} needs you</span>
          <span className="block max-w-[320px] truncate text-ink-soft">
            in “{m.title}”{waiting.length > 1 ? ` · +${waiting.length - 1} more` : ""}
          </span>
        </span>
        <span className="mg-badge-live">Open</span>
      </button>
    </div>
  );
}
