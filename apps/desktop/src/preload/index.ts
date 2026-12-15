import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type {
  AppEvent,
  UpdateStatus,
  ChatMeta,
  ChatSnapshot,
  EmailProviderInfo,
  EmailSettings,
  ProviderId,
  AiAppInfo,
  BrainTestResult,
  KeyServiceGuess,
  Rect,
  SavedSite,
  SavedSiteInput,
  SecretName,
  Settings,
  SettingsView,
  TestResult,
} from "../shared/types";

/**
 * The ONLY bridge between the sandboxed React UI and the main process.
 * Note there is no way to read a secret back — only to set one.
 */
const api = {
  settings: {
    get: (): Promise<SettingsView> => ipcRenderer.invoke("settings:get"),
    update: (patch: Partial<Settings>): Promise<SettingsView> => ipcRenderer.invoke("settings:update", patch),
  },
  secrets: {
    set: (name: SecretName, value: string): Promise<SettingsView> => ipcRenderer.invoke("secrets:set", name, value),
  },
  chatgpt: {
    /** opens the browser for Sign in with ChatGPT and waits for it to finish */
    signIn: (askConsent?: boolean): Promise<{ ok: boolean; message: string; settings: SettingsView }> => ipcRenderer.invoke("chatgpt:signIn", askConsent),
    cancel: (): Promise<void> => ipcRenderer.invoke("chatgpt:cancel"),
    signOut: (): Promise<SettingsView> => ipcRenderer.invoke("chatgpt:signOut"),
    manageUsage: (): Promise<void> => ipcRenderer.invoke("chatgpt:manageUsage"),
  },
  keys: {
    guess: (key: string): Promise<{ sure: KeyServiceGuess | null; options: KeyServiceGuess[] }> => ipcRenderer.invoke("keys:guess", key),
    test: (key: string, baseURL: string, service?: string): Promise<BrainTestResult & { suggested?: string }> => ipcRenderer.invoke("keys:test", key, baseURL, service),
    add: (input: { key: string; service: string; label: string; baseURL: string; model: string }): Promise<SettingsView> => ipcRenderer.invoke("keys:add", input),
    update: (id: string, patch: { label?: string; model?: string }): Promise<SettingsView> => ipcRenderer.invoke("keys:update", id, patch),
    remove: (id: string): Promise<SettingsView> => ipcRenderer.invoke("keys:remove", id),
    models: (id: string): Promise<BrainTestResult & { suggested?: string }> => ipcRenderer.invoke("keys:models", id),
  },
  apps: {
    list: (): Promise<AiAppInfo[]> => ipcRenderer.invoke("apps:list"),
    install: (id: string): Promise<AiAppInfo[]> => ipcRenderer.invoke("apps:install", id),
    uninstall: (id: string): Promise<AiAppInfo[]> => ipcRenderer.invoke("apps:uninstall", id),
    check: (id: string): Promise<{ status: "ready" | "signin" | "error"; message: string }> => ipcRenderer.invoke("apps:check", id),
    signIn: (id: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke("apps:signIn", id),
    enable: (id: string, on: boolean): Promise<SettingsView> => ipcRenderer.invoke("apps:enable", id, on),
    loginInput: (id: string, text: string): Promise<void> => ipcRenderer.invoke("apps:loginInput", id, text),
    loginCancel: (id: string): Promise<void> => ipcRenderer.invoke("apps:loginCancel", id),
    loginTerminal: (id: string): Promise<void> => ipcRenderer.invoke("apps:loginTerminal", id),
  },
  brain: {
    /** test a service with a new key (or the saved one) and list its models */
    test: (provider: ProviderId, candidateKey?: string): Promise<BrainTestResult> => ipcRenderer.invoke("brain:test", provider, candidateKey),
  },
  email: {
    detect: (address: string): Promise<EmailProviderInfo> => ipcRenderer.invoke("email:detect", address),
    connect: (address: string, password: string, servers?: Partial<EmailSettings>): Promise<TestResult & { settings: SettingsView }> =>
      ipcRenderer.invoke("email:connect", address, password, servers),
    /** "Sign in with Microsoft" in the browser; adds the account (or signs it in again) */
    connectMicrosoft: (address: string): Promise<TestResult & { settings: SettingsView }> => ipcRenderer.invoke("email:connectMicrosoft", address),
    cancelSignIn: (): Promise<void> => ipcRenderer.invoke("email:cancelSignIn"),
    test: (id: string): Promise<TestResult> => ipcRenderer.invoke("email:test", id),
    disconnect: (id: string): Promise<SettingsView> => ipcRenderer.invoke("email:disconnect", id),
  },
  sites: {
    list: (): Promise<SavedSite[]> => ipcRenderer.invoke("sites:list"),
    save: (input: SavedSiteInput): Promise<SavedSite> => ipcRenderer.invoke("sites:save", input),
    remove: (id: string): Promise<void> => ipcRenderer.invoke("sites:delete", id),
  },
  chats: {
    list: (): Promise<ChatMeta[]> => ipcRenderer.invoke("chats:list"),
    get: (id: string): Promise<ChatSnapshot | null> => ipcRenderer.invoke("chats:get", id),
    create: (helperId: string): Promise<ChatSnapshot> => ipcRenderer.invoke("chats:create", helperId),
    latestFor: (helperId: string): Promise<ChatSnapshot> => ipcRenderer.invoke("chats:latestFor", helperId),
    rename: (id: string, title: string): Promise<void> => ipcRenderer.invoke("chats:rename", id, title),
    remove: (id: string): Promise<void> => ipcRenderer.invoke("chats:delete", id),
    removeForHelper: (helperId: string): Promise<void> => ipcRenderer.invoke("chats:deleteForHelper", helperId),
    viewing: (id: string | null): Promise<void> => ipcRenderer.invoke("chats:viewing", id),
  },
  agent: {
    run: (chatId: string, text: string): Promise<boolean> => ipcRenderer.invoke("agent:run", chatId, text),
    stop: (chatId: string): Promise<void> => ipcRenderer.invoke("agent:stop", chatId),
    respond: (chatId: string, id: string, approved: boolean): Promise<void> => ipcRenderer.invoke("agent:respond", chatId, id, approved),
    applyPlan: (chatId: string): Promise<string[]> => ipcRenderer.invoke("plan:apply", chatId),
    discardPlan: (chatId: string): Promise<boolean> => ipcRenderer.invoke("plan:discard", chatId),
  },
  browser: {
    show: (chatId: string, rect: Rect): Promise<void> => ipcRenderer.invoke("browser:show", chatId, rect),
    hide: (chatId?: string): Promise<void> => ipcRenderer.invoke("browser:hide", chatId),
    go: (chatId: string, action: string): Promise<void> => ipcRenderer.invoke("browser:go", chatId, action),
    close: (chatId: string): Promise<void> => ipcRenderer.invoke("browser:close", chatId),
  },
  update: {
    status: (): Promise<UpdateStatus> => ipcRenderer.invoke("update:status"),
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke("update:check"),
    /** restart into a downloaded update, or open the download page; true = restarting */
    install: (): Promise<boolean> => ipcRenderer.invoke("update:install"),
  },
  os: {
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke("os:pickFolder"),
    showItem: (path: string): Promise<void> => ipcRenderer.invoke("os:showItem", path),
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke("os:openExternal", url),
  },
  onEvent: (cb: (e: AppEvent) => void): (() => void) => {
    const listener = (_: IpcRendererEvent, e: AppEvent) => cb(e);
    ipcRenderer.on("app:event", listener);
    return () => {
      ipcRenderer.removeListener("app:event", listener);
    };
  },
};

export type MuggoApi = typeof api;

contextBridge.exposeInMainWorld("mugsy", api);
