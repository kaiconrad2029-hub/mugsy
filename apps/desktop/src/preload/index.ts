import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type {
  AgentEvent,
  EmailSettings,
  GroqTestResult,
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
    emailPresets: (): Promise<Record<string, Omit<EmailSettings, "user" | "preset">>> => ipcRenderer.invoke("settings:emailPresets"),
  },
  secrets: {
    set: (name: SecretName, value: string): Promise<SettingsView> => ipcRenderer.invoke("secrets:set", name, value),
  },
  groq: {
    test: (candidateKey?: string): Promise<GroqTestResult> => ipcRenderer.invoke("groq:test", candidateKey),
  },
  email: {
    test: (): Promise<TestResult> => ipcRenderer.invoke("email:test"),
  },
  sites: {
    list: (): Promise<SavedSite[]> => ipcRenderer.invoke("sites:list"),
    save: (input: SavedSiteInput): Promise<SavedSite> => ipcRenderer.invoke("sites:save", input),
    remove: (id: string): Promise<void> => ipcRenderer.invoke("sites:delete", id),
  },
  agent: {
    run: (text: string): Promise<boolean> => ipcRenderer.invoke("agent:run", text),
    stop: (): Promise<void> => ipcRenderer.invoke("agent:stop"),
    reset: (): Promise<void> => ipcRenderer.invoke("agent:reset"),
    respond: (id: string, approved: boolean): Promise<void> => ipcRenderer.invoke("agent:respond", id, approved),
    applyPlan: (ids?: string[]): Promise<string[]> => ipcRenderer.invoke("plan:apply", ids),
    discardPlan: (): Promise<boolean> => ipcRenderer.invoke("plan:discard"),
    onEvent: (cb: (e: AgentEvent) => void): (() => void) => {
      const listener = (_: IpcRendererEvent, e: AgentEvent) => cb(e);
      ipcRenderer.on("agent:event", listener);
      return () => {
        ipcRenderer.removeListener("agent:event", listener);
      };
    },
  },
  browser: {
    open: (url?: string): Promise<boolean> => ipcRenderer.invoke("browser:open", url),
    close: (): Promise<void> => ipcRenderer.invoke("browser:close"),
    refresh: (): Promise<void> => ipcRenderer.invoke("browser:refresh"),
  },
  os: {
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke("os:pickFolder"),
    showItem: (path: string): Promise<void> => ipcRenderer.invoke("os:showItem", path),
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke("os:openExternal", url),
  },
};

export type MugsyApi = typeof api;

contextBridge.exposeInMainWorld("mugsy", api);
