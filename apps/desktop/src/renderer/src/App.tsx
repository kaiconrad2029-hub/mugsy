import { MugHelperAvatar, syncTheme } from "@mugsy/brand";
import { useEffect } from "react";
import { ConfirmDock } from "./components/ConfirmDock";
import { RightDrawer } from "./components/RightDrawer";
import { Sidebar } from "./components/Sidebar";
import { useStore } from "./lib/store";
import { ActivityScreen } from "./screens/ActivityScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { EmailScreen } from "./screens/EmailScreen";
import { HelpersScreen } from "./screens/HelpersScreen";
import { SavedSitesScreen } from "./screens/SavedSitesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";

export default function App() {
  const { screen, settings, setSettings, handle } = useStore();

  useEffect(() => {
    void window.mugsy.settings.get().then(setSettings);
    return window.mugsy.agent.onEvent(handle);
  }, [setSettings, handle]);

  // OS theme sync (System) + manual Light/Dark override
  useEffect(() => syncTheme(settings?.theme ?? "system"), [settings?.theme]);

  if (!settings) {
    return (
      <div className="grid h-full place-items-center">
        <MugHelperAvatar variant="terracotta" state="thinking" size={120} />
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="relative min-w-0 flex-1">
        <div className="h-full overflow-y-auto">
          {screen === "chat" && <ChatScreen />}
          {screen === "helpers" && <HelpersScreen />}
          {screen === "activity" && <ActivityScreen />}
          {screen === "sites" && <SavedSitesScreen />}
          {screen === "email" && <EmailScreen />}
          {screen === "settings" && <SettingsScreen />}
        </div>
        <ConfirmDock />
      </main>
      {screen === "chat" ? <RightDrawer /> : null}
    </div>
  );
}
