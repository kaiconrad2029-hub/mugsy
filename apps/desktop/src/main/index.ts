// must run before anything reads settings or chats
import "./migrate";
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from "electron";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AppEvent, EmailAccount, EmailSettings, ProviderId, Rect, SavedSiteInput, SecretName, Settings, SettingsView, ThemeMode } from "../shared/types";
import { cancelLogin, closeAllAppSessions, checkApp, loginInput, signInApp, signInInTerminal } from "./agent/acp";
import { installApp, listApps, registry, setAppEnabled, uninstallApp } from "./agent/apps";
import { nameOf, providerReady, refreshChatgptReady, testProvider } from "./agent/brain";
import { addKey, guessService, removeKey, testKey, updateKey } from "./agent/keys";
import { stopMcpHost } from "./agent/mcpHost";
import { cancelSignIn, signIn as chatgptSignIn, signOut as chatgptSignOut, MANAGE_USAGE_URL } from "./services/chatgpt";
import { Workers } from "./agent/loop";
import { applyPlannedOps } from "./agent/tools/files";
import { ChatHub } from "./services/chats";
import { detectProvider, testEmail } from "./services/email";
import { getSettings, updateSettings } from "./services/settings";
import { checkVault, deleteSite, getSecret, hasSecret, listSites, saveSite, setSecret, unreadableSecrets, vaultStatus } from "./services/vault";
import { checkForUpdates, installUpdate, startUpdates, updateStatus } from "./services/updates";
import { cancelMicrosoftSignIn, microsoftReady, saveMicrosoftTokens, signInWithMicrosoft } from "./services/microsoft";
import { browsers } from "./services/webview";

let win: BrowserWindow | null = null;

const send = (e: AppEvent) => {
  if (win && !win.isDestroyed()) win.webContents.send("app:event", e);
};

const hub = new ChatHub(send);
const workers = new Workers(hub);

browsers.onStatus = (chatId, status) => hub.get(chatId)?.setBrowser(status);
browsers.onFocus = (chatId) => send({ type: "focus-browser", chatId });
browsers.onNote = (chatId, text) => hub.get(chatId)?.note(text);

/** friendly names for the saved secrets that need entering again (only ones still in use) */
function lostSecretLabels(s: Settings): string[] {
  const out: string[] = [];
  for (const n of unreadableSecrets()) {
    if (n === "groqKey" || n === "mistralKey" || n === "geminiKey") {
      if (s.providerOrder.includes(n.replace("Key", "") as ProviderId)) out.push(`your ${nameOf(n.replace("Key", "") as ProviderId, s)} key (Settings → AI brain)`);
    } else if (n === "chatgptAuth") out.push("your ChatGPT sign-in (Settings → AI brain)");
    else if (n.startsWith("apiKey:")) {
      const k = s.apiKeys.find((x) => `apiKey:${x.id}` === n);
      if (k) out.push(`your ${nameOf(`key:${k.id}` as ProviderId, s)} key (Settings → AI brain)`);
    } else if (n.startsWith("emailPassword:")) {
      const a = s.emailAccounts.find((x) => `emailPassword:${x.id}` === n && x.auth !== "microsoft");
      if (a) out.push(`the app password for ${a.user} (Email)`);
    } else if (n.startsWith("emailOAuth:")) {
      const a = s.emailAccounts.find((x) => `emailOAuth:${x.id}` === n);
      if (a) out.push(`the Microsoft sign-in for ${a.user} (Email)`);
    } else if (n.startsWith("site:")) {
      const site = listSites().find((x) => `site:${x.id}` === n);
      if (site) out.push(`the password for ${site.name} (Logins)`);
    }
  }
  return out;
}

async function view(s: Settings = getSettings()): Promise<SettingsView> {
  const chatgpt = await refreshChatgptReady();
  return {
    ...s,
    chatgpt,
    hasBrain: s.providerOrder.some((p) => p.startsWith("app:") || providerReady(p, s)),
    providerKeys: Object.fromEntries(s.providerOrder.map((p) => [p, p.startsWith("app:") ? true : providerReady(p, s)])),
    providerNames: Object.fromEntries(s.providerOrder.map((p) => [p, nameOf(p, s)])),
    emailReady: Object.fromEntries(s.emailAccounts.map((a) => [a.id, hasSecret(a.auth === "microsoft" ? `emailOAuth:${a.id}` : `emailPassword:${a.id}`)])),
    microsoftSignIn: microsoftReady(),
    vault: await vaultStatus(),
    lostSecrets: lostSecretLabels(s),
    platform: process.platform,
    homeDir: homedir(),
  };
}

function createWindow() {
  const s = getSettings();
  nativeTheme.themeSource = s.theme;
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1040,
    minHeight: 660,
    title: "Muggo",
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
      // keep the UI in sync while the window is minimized; helpers run in the main process either way
      backgroundThrottling: false,
    },
  });

  win.once("ready-to-show", () => win?.show());
  browsers.attachWindow(win);

  // Links in chat open in the user's normal browser, never inside the Muggo UI itself.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(process.env.ELECTRON_RENDERER_URL ?? "file://")) e.preventDefault();
  });

  // Closing the window while helpers are working: ask first.
  win.on("close", (e) => {
    if (workers.activeCount === 0 || !win) return;
    const choice = dialog.showMessageBoxSync(win, {
      type: "question",
      buttons: ["Keep working", "Stop and quit"],
      defaultId: 0,
      cancelId: 0,
      title: "Helpers are still working",
      message: `${workers.activeCount} helper task${workers.activeCount === 1 ? " is" : "s are"} still running.`,
      detail: "Minimize Muggo instead if you want them to keep going in the background.",
    });
    if (choice === 0) e.preventDefault();
    else workers.stopAll();
  });

  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(join(__dirname, "../renderer/index.html"));
}

function registerIpc() {
  /* settings */
  ipcMain.handle("settings:get", () => view());
  ipcMain.handle("settings:update", async (_e, patch: Partial<Settings>) => {
    // these identify this computer to OpenAI; only the sign-in flow sets them
    delete patch.chatgptClientId;
    delete patch.chatgptHostId;
    const next = await updateSettings(patch);
    if (patch.theme) nativeTheme.themeSource = patch.theme as ThemeMode;
    return view(next);
  });

  /* secrets: write-only from the renderer's point of view */
  ipcMain.handle("secrets:set", async (_e, name: SecretName, value: string) => {
    if (!["groqKey", "mistralKey", "geminiKey", "emailPassword"].includes(name)) throw new Error("Unknown secret");
    await setSecret(name, value);
    return view();
  });

  /* Sign in with ChatGPT (use a ChatGPT Plus/Pro plan) */
  ipcMain.handle("chatgpt:signIn", async (_e, askConsent?: boolean) => {
    try {
      const r = await chatgptSignIn({ askConsent: Boolean(askConsent) });
      return { ok: r.connected && r.planUsage, message: r.message, settings: await view() };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e), settings: await view() };
    }
  });
  ipcMain.handle("chatgpt:cancel", () => cancelSignIn());
  ipcMain.handle("chatgpt:signOut", async () => {
    await chatgptSignOut();
    return view();
  });
  ipcMain.handle("chatgpt:manageUsage", () => shell.openExternal(MANAGE_USAGE_URL));

  /* any API key */
  ipcMain.handle("keys:guess", (_e, key: string) => guessService(String(key)));
  ipcMain.handle("keys:test", (_e, key: string, baseURL: string, service?: string) => testKey(String(key), String(baseURL), service ? String(service) : "custom"));
  ipcMain.handle("keys:add", async (_e, input: { key: string; service: string; label: string; baseURL: string; model: string }) => view(await addKey(input)));
  ipcMain.handle("keys:update", async (_e, id: string, patch: { label?: string; model?: string }) => view(await updateKey(String(id), patch)));
  ipcMain.handle("keys:remove", async (_e, id: string) => view(await removeKey(String(id))));
  ipcMain.handle("keys:models", async (_e, id: string) => {
    const k = getSettings().apiKeys.find((x) => x.id === id);
    const secret = k ? await getSecret(`apiKey:${k.id}`) : null;
    return k && secret ? testKey(secret, k.baseURL, k.service) : { ok: false, message: "Key not found." };
  });

  /* AI apps (ACP) */
  ipcMain.handle("apps:list", () => listApps());
  ipcMain.handle("apps:install", async (_e, id: string) => {
    await installApp(String(id), (text) => send({ type: "app-progress", id: String(id), text }));
    return listApps();
  });
  ipcMain.handle("apps:uninstall", async (_e, id: string) => {
    await uninstallApp(String(id));
    return listApps();
  });
  ipcMain.handle("apps:check", (_e, id: string) => checkApp(String(id)));
  ipcMain.handle("apps:signIn", async (_e, id: string) => {
    const a = (await registry()).find((x) => x.id === id);
    return signInApp(String(id), a?.name ?? String(id), (text) => send({ type: "app-login", id: String(id), text }));
  });
  ipcMain.handle("apps:loginInput", (_e, id: string, text: string) => void loginInput(String(id), String(text)));
  ipcMain.handle("apps:loginCancel", (_e, id: string) => void cancelLogin(String(id)));
  ipcMain.handle("apps:loginTerminal", async (_e, id: string) => {
    const a = (await registry()).find((x) => x.id === id);
    await signInInTerminal(String(id), a?.name ?? String(id));
  });
  ipcMain.handle("apps:enable", async (_e, id: string, on: boolean) => view(await setAppEnabled(String(id), Boolean(on))));

  ipcMain.handle("brain:test", (_e, provider: ProviderId, candidateKey?: string) => {
    if (!["chatgpt", "groq", "mistral", "gemini", "ollama"].includes(provider)) throw new Error("Unknown AI service");
    return testProvider(provider, candidateKey ? String(candidateKey) : undefined);
  });

  /* email: detect → connect → test */
  ipcMain.handle("email:detect", (_e, address: string) => detectProvider(String(address)));
  /** add an account, or update it if that address is already connected */
  ipcMain.handle("email:connect", async (_e, address: string, password: string, servers?: Partial<EmailSettings>) => {
    const user = String(address).trim();
    const provider = await detectProvider(user);
    const all = getSettings().emailAccounts;
    const existing = all.find((a) => a.user.toLowerCase() === user.toLowerCase());
    const id = existing?.id ?? randomUUID().slice(0, 8);
    const account: EmailAccount = { id, preset: provider.id, user, ...provider.servers, ...(servers ?? {}) };
    const secret = `emailPassword:${id}` as const;
    const oldPass = existing ? await getSecret(secret) : null;
    await updateSettings({ emailAccounts: existing ? all.map((a) => (a.id === id ? account : a)) : [...all, account] });
    const pass = String(password ?? "").replace(/\s+/g, ""); // app passwords are often shown in groups of 4
    if (pass) await setSecret(secret, pass);
    const result = await testEmail(id);
    if (!result.ok) {
      // don't keep a setup that doesn't work: put things back as they were
      if (existing) {
        await updateSettings({ emailAccounts: all });
        if (oldPass) await setSecret(secret, oldPass);
      } else {
        await setSecret(secret, "");
        await updateSettings({ emailAccounts: all });
      }
    }
    return { ...result, settings: await view() };
  });
  /** "Sign in with Microsoft": add the account, or sign an existing one in again */
  ipcMain.handle("email:connectMicrosoft", async (_e, address: string) => {
    const typed = String(address).trim();
    try {
      const { tokens, address: user } = await signInWithMicrosoft(typed);
      const provider = await detectProvider(user);
      const all = getSettings().emailAccounts;
      const existing = all.find((a) => a.user.toLowerCase() === user.toLowerCase() || a.user.toLowerCase() === typed.toLowerCase());
      const id = existing?.id ?? randomUUID().slice(0, 8);
      const testServers = process.env.MUGGO_TEST_MAIL_SERVERS ? (JSON.parse(process.env.MUGGO_TEST_MAIL_SERVERS) as Partial<EmailSettings>) : {};
      const account: EmailAccount = { id, preset: provider.id, user, ...provider.servers, ...testServers, auth: "microsoft" };
      const before = existing ? await getSecret(`emailOAuth:${id}`) : null;
      await saveMicrosoftTokens(id, tokens);
      await updateSettings({ emailAccounts: existing ? all.map((a) => (a.id === id ? account : a)) : [...all, account] });
      const result = await testEmail(id);
      if (!result.ok) {
        // don't keep a setup that doesn't work: put things back as they were
        await updateSettings({ emailAccounts: all });
        await setSecret(`emailOAuth:${id}`, before ?? "");
      } else if (existing) {
        await setSecret(`emailPassword:${id}`, ""); // it used an app password before
      }
      return { ...result, settings: await view() };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e), settings: await view() };
    }
  });
  ipcMain.handle("email:cancelSignIn", () => cancelMicrosoftSignIn());
  ipcMain.handle("email:test", (_e, id: string) => testEmail(String(id)));
  ipcMain.handle("email:disconnect", async (_e, id: string) => {
    await setSecret(`emailPassword:${String(id)}`, "");
    await setSecret(`emailOAuth:${String(id)}`, "");
    await updateSettings({ emailAccounts: getSettings().emailAccounts.filter((a) => a.id !== id) });
    return view();
  });

  /* saved sites */
  ipcMain.handle("sites:list", () => listSites());
  ipcMain.handle("sites:save", (_e, input: SavedSiteInput) => saveSite(input));
  ipcMain.handle("sites:delete", (_e, id: string) => deleteSite(id));

  /* chats */
  ipcMain.handle("chats:list", () => hub.list());
  ipcMain.handle("chats:get", (_e, id: string) => {
    const s = hub.get(id);
    if (!s) return null;
    hub.viewing = id;
    s.markRead();
    return s.snapshot();
  });
  ipcMain.handle("chats:create", (_e, helperId: string) => hub.create(helperId).snapshot());
  ipcMain.handle("chats:latestFor", (_e, helperId: string) => hub.latestFor(helperId).snapshot());
  ipcMain.handle("chats:rename", (_e, id: string, title: string) => hub.rename(id, title));
  ipcMain.handle("chats:delete", async (_e, id: string) => {
    workers.forget(id);
    await browsers.close(id);
    await hub.remove(id);
  });
  ipcMain.handle("chats:deleteForHelper", async (_e, helperId: string) => {
    for (const m of hub.list().filter((c) => c.helperId === helperId)) {
      workers.forget(m.id);
      await browsers.close(m.id);
      await hub.remove(m.id);
    }
  });
  ipcMain.handle("chats:viewing", (_e, id: string | null) => {
    hub.viewing = id;
    if (id) {
      hub.get(id)?.markRead();
      void updateSettings({ lastChatId: id });
    }
  });

  /* helpers at work */
  ipcMain.handle("agent:run", (_e, chatId: string, text: string) => {
    workers.start(chatId, String(text).slice(0, 8000));
    return true;
  });
  ipcMain.handle("agent:stop", (_e, chatId: string) => workers.stop(chatId));
  ipcMain.handle("agent:respond", (_e, chatId: string, id: string, approved: boolean) => hub.get(chatId)?.respond(id, Boolean(approved)));
  ipcMain.handle("plan:apply", async (_e, chatId: string) => {
    const s = hub.get(chatId);
    if (!s) return [];
    const results = await applyPlannedOps(s.takePlan(), (c) => s.addFile(c));
    s.note(`Applied the dry-run plan:\n${results.join("\n")}`);
    return results;
  });
  ipcMain.handle("plan:discard", (_e, chatId: string) => {
    const s = hub.get(chatId);
    if (s?.takePlan().length) s.note("Discarded the dry-run plan. Nothing was changed.");
    return true;
  });

  /* built-in browser: the renderer tells us where the preview panel is */
  ipcMain.handle("browser:show", (_e, chatId: string, rect: Rect) => browsers.show(chatId, rect));
  ipcMain.handle("browser:hide", (_e, chatId?: string) => browsers.hide(chatId));
  ipcMain.handle("browser:go", async (_e, chatId: string, action: string) => {
    await browsers.tab(chatId).userNavigate(String(action));
  });
  ipcMain.handle("browser:close", (_e, chatId: string) => browsers.close(chatId));

  /* os helpers */
  /* updates */
  ipcMain.handle("update:status", () => updateStatus());
  ipcMain.handle("update:check", () => checkForUpdates(true));
  ipcMain.handle("update:install", () => installUpdate());

  ipcMain.handle("os:pickFolder", async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ["openDirectory", "createDirectory"] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle("os:showItem", (_e, p: string) => shell.showItemInFolder(p));
  ipcMain.handle("os:openExternal", (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url);
  });
}


/** before v0.1.4 the one email account's password was saved as "emailPassword" */
async function migrateEmailSecret() {
  const main = getSettings().emailAccounts.find((a) => a.id === "main");
  if (!main || !hasSecret("emailPassword") || hasSecret("emailPassword:main")) return;
  const pass = await getSecret("emailPassword");
  if (pass) await setSecret("emailPassword:main", pass);
  await setSecret("emailPassword", "");
}

app.whenReady().then(async () => {
  app.setAppUserModelId("app.muggo.desktop");
  await checkVault().catch(() => []);
  await migrateEmailSecret().catch(() => {});
  hub.load();
  registerIpc();
  createWindow();
  startUpdates((status) => send({ type: "update", status }));
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  workers.stopAll();
  if (process.platform !== "darwin") app.quit();
});

let quitting = false;
app.on("before-quit", (e) => {
  if (quitting) return;
  e.preventDefault();
  quitting = true;
  void (async () => {
    await hub.flush();
    closeAllAppSessions();
    stopMcpHost();
    await browsers.closeAll();
    app.quit();
  })();
});
