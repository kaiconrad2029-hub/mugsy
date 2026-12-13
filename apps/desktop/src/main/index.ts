import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from "electron";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AgentEvent, PlannedOp, SavedSiteInput, SecretName, Settings, SettingsView, ThemeMode } from "../shared/types";
import { Agent, testGroq } from "./agent/loop";
import { applyPlannedOps } from "./agent/tools/files";
import { browser } from "./services/browser";
import { EMAIL_PRESETS, testEmail } from "./services/email";
import { getSettings, updateSettings } from "./services/settings";
import { deleteSite, getSecret, hasSecret, listSites, saveSite, setSecret, vaultStatus } from "./services/vault";

let win: BrowserWindow | null = null;

const send = (e: AgentEvent) => {
  if (win && !win.isDestroyed()) win.webContents.send("agent:event", e);
};

const agent = new Agent(send);
browser.onStatus = (status) => send({ type: "browser", status });

async function view(s: Settings = getSettings()): Promise<SettingsView> {
  return {
    ...s,
    hasGroqKey: hasSecret("groqKey") || Boolean(process.env.GROQ_API_KEY),
    hasEmailPassword: hasSecret("emailPassword"),
    vault: await vaultStatus(),
    platform: process.platform,
    homeDir: homedir(),
  };
}

function applyNativeTheme(mode: ThemeMode) {
  nativeTheme.themeSource = mode;
}

function createWindow() {
  const s = getSettings();
  applyNativeTheme(s.theme);
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: "Mugsy",
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1A1411" : "#F6EFEA",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    autoHideMenuBar: true,
    icon: join(__dirname, "../../resources/icon.png"),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win?.show());

  // Links in chat open in the user's normal browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(process.env.ELECTRON_RENDERER_URL ?? "file://")) e.preventDefault();
  });

  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(join(__dirname, "../renderer/index.html"));
}

function registerIpc() {
  /* settings */
  ipcMain.handle("settings:get", () => view());
  ipcMain.handle("settings:update", async (_e, patch: Partial<Settings>) => {
    const next = await updateSettings(patch);
    if (patch.theme) applyNativeTheme(patch.theme);
    if (patch.browserChannel !== undefined || patch.browserHeadless !== undefined) await browser.close();
    return view(next);
  });
  ipcMain.handle("settings:emailPresets", () => EMAIL_PRESETS);

  /* secrets: write-only from the renderer's point of view */
  ipcMain.handle("secrets:set", async (_e, name: SecretName, value: string) => {
    if (name !== "groqKey" && name !== "emailPassword") throw new Error("Unknown secret");
    await setSecret(name, value);
    return view();
  });

  /* connection tests */
  ipcMain.handle("groq:test", async (_e, candidateKey?: string) => testGroq(candidateKey || (await getSecret("groqKey")) || undefined));
  ipcMain.handle("email:test", () => testEmail());

  /* saved sites */
  ipcMain.handle("sites:list", () => listSites());
  ipcMain.handle("sites:save", (_e, input: SavedSiteInput) => saveSite(input));
  ipcMain.handle("sites:delete", (_e, id: string) => deleteSite(id));

  /* agent */
  ipcMain.handle("agent:run", (_e, text: string) => {
    void agent.run(String(text).slice(0, 8000));
    return true;
  });
  ipcMain.handle("agent:stop", () => agent.stop());
  ipcMain.handle("agent:reset", () => agent.reset());
  ipcMain.handle("agent:respond", (_e, id: string, approved: boolean) => agent.respond(id, Boolean(approved)));
  ipcMain.handle("plan:apply", async (_e, ids?: string[]) => {
    const all: PlannedOp[] = agent.takePlan();
    const chosen = ids ? all.filter((o) => ids.includes(o.id)) : all;
    return applyPlannedOps(chosen, send);
  });
  ipcMain.handle("plan:discard", () => {
    agent.takePlan();
    return true;
  });

  /* browser */
  ipcMain.handle("browser:open", async (_e, url?: string) => {
    if (url) await browser.navigate(url);
    else {
      await browser.ensure();
      await browser.bringToFront();
      await browser.pushStatus();
    }
    return true;
  });
  ipcMain.handle("browser:close", () => browser.close());
  ipcMain.handle("browser:refresh", () => browser.pushStatus());

  /* os helpers */
  ipcMain.handle("os:pickFolder", async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ["openDirectory", "createDirectory"] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle("os:showItem", (_e, p: string) => shell.showItemInFolder(p));
  ipcMain.handle("os:openExternal", (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url);
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId("app.mugsy.desktop");
  registerIpc();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  agent.stop();
  void browser.close();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  void browser.close();
});
