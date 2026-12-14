import { MugHelperAvatar, syncTheme } from "@mugsy/brand";
import { useEffect, useState } from "react";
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
        <UpdateToast />
        <ChatGptWelcome />
      </main>
    </div>
  );
}

/** A new version is downloaded (or, on Mac, out): say so once, bottom-right. */
function UpdateToast() {
  const update = useStore((s) => s.update);
  const [hidden, setHidden] = useState<string | null>(null);
  if (!update?.version || hidden === update.version) return null;
  const ready = update.state === "ready";
  if (!ready && !(update.state === "available" && !update.canInstall)) return null;
  return (
    <div className="pointer-events-none absolute right-6 top-4 z-40">
      <div className="pointer-events-auto flex max-w-[420px] animate-pop-in items-center gap-3 rounded-3xl border-[3px] border-outline bg-card py-2.5 pl-2.5 pr-3 shadow-sticker">
        <MugHelperAvatar variant="terracotta" state="happy" size={44} />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-extrabold">Muggo {update.version} is {ready ? "ready" : "out"}</p>
          <p className="text-ink-soft">{ready ? "Restart to switch to it, or it installs next time you quit." : "Download it to get the newest features."}</p>
        </div>
        <button className="mg-btn-primary shrink-0 text-sm" onClick={() => void window.mugsy.update.install()}>
          {ready ? "Restart" : "Download"}
        </button>
        <button className="mg-btn-ghost shrink-0 px-2 text-sm" onClick={() => setHidden(update.version!)}>
          Later
        </button>
      </div>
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

/** shown once, the first time a ChatGPT plan is connected (OpenAI's guidelines) */
function ChatGptWelcome() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  if (!settings?.providerKeys.chatgpt || settings.chatgptWelcomed) return null;
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-espresso-900/40 p-6">
      <div role="dialog" aria-labelledby="cg-welcome" className="mg-card-strong w-full max-w-md animate-pop-in p-6 text-center">
        <MugHelperAvatar variant="terracotta" state="happy" size={88} />
        <h2 id="cg-welcome" className="mt-3 text-2xl font-black">
          You're using your ChatGPT plan
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          Your helpers' AI requests now count toward your ChatGPT plan. You can check or limit how much Muggo uses in ChatGPT's settings.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            className="mg-btn-primary"
            autoFocus
            onClick={async () => setSettings(await window.mugsy.settings.update({ chatgptWelcomed: true }))}
          >
            Got it
          </button>
          <button className="mg-btn" onClick={() => window.mugsy.chatgpt.manageUsage()}>
            Manage usage
          </button>
        </div>
      </div>
    </div>
  );
}
