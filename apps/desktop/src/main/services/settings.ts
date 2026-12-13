import { app } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Helper, ProviderId, Settings } from "../../shared/types";

const DEFAULT_HELPERS: Helper[] = [
  { id: "mugsy", name: "Mugsy", variant: "terracotta", specialty: "general", instructions: "" },
  { id: "inbox-barista", name: "Inbox Barista", variant: "classic-cream", specialty: "inbox", instructions: "" },
  { id: "file-roaster", name: "File Roaster", variant: "dark-roast", specialty: "files", instructions: "" },
  { id: "web-runner", name: "Web Runner", variant: "travel-tumbler", specialty: "web", instructions: "" },
];

export const defaultSettings = (): Settings => ({
  theme: "system",
  model: "openai/gpt-oss-120b",
  providerOrder: ["chatgpt", "groq", "mistral", "gemini", "ollama"],
  useOllama: false,
  ollamaUrl: "http://localhost:11434/v1",
  ollamaModel: "",
  chatgptModel: "",
  chatgptWelcomed: false,
  autonomousMode: true,
  confirmHighRisk: true,
  dryRun: false,
  maxSteps: 15,
  tokenSaver: true,
  maxParallel: 3,
  allowedFolders: [homedir()],
  email: {
    preset: "",
    user: "",
    imapHost: "",
    imapPort: 993,
    imapSecure: true,
    smtpHost: "",
    smtpPort: 465,
    smtpSecure: true,
  },
  helpers: DEFAULT_HELPERS,
});

const ALL_PROVIDERS: ProviderId[] = ["chatgpt", "groq", "mistral", "gemini", "ollama"];
/** every provider exactly once, keeping the user's order */
function fixOrder(order: unknown): ProviderId[] {
  const valid = (Array.isArray(order) ? order : []).filter((p): p is ProviderId => ALL_PROVIDERS.includes(p as ProviderId));
  const missing = ALL_PROVIDERS.filter((p) => !valid.includes(p));
  // ChatGPT (newest) goes first when an older settings file doesn't know about it yet
  return missing.includes("chatgpt") ? [...new Set<ProviderId>(["chatgpt", ...valid, ...missing])] : [...new Set([...valid, ...missing])];
}

const file = () => join(app.getPath("userData"), "settings.json");

let cache: Settings | null = null;

export function getSettings(): Settings {
  if (cache) return cache;
  const defaults = defaultSettings();
  try {
    if (existsSync(file())) {
      const saved = JSON.parse(readFileSync(file(), "utf8")) as Partial<Settings> & Record<string, unknown>;
      // drop settings from older versions
      delete saved.browserChannel;
      delete saved.browserHeadless;
      delete saved.activeHelperId;
      cache = {
        ...defaults,
        ...saved,
        email: { ...defaults.email, ...(saved.email ?? {}) },
        helpers: saved.helpers?.length ? saved.helpers : defaults.helpers,
      };
      cache.providerOrder = fixOrder(cache.providerOrder);
    } else {
      cache = defaults;
    }
  } catch {
    cache = defaults;
  }
  return cache!;
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = getSettings();
  const next: Settings = {
    ...current,
    ...patch,
    email: { ...current.email, ...(patch.email ?? {}) },
  };
  next.maxSteps = Math.min(60, Math.max(1, Math.round(next.maxSteps || 15)));
  next.maxParallel = Math.min(6, Math.max(1, Math.round(next.maxParallel || 3)));
  if (!next.helpers.length) next.helpers = defaultSettings().helpers;
  next.providerOrder = fixOrder(next.providerOrder);
  cache = next;
  const tmp = file() + ".tmp";
  await writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
  await rename(tmp, file());
  return next;
}

export const helperById = (id: string, s: Settings = getSettings()) => s.helpers.find((h) => h.id === id) ?? s.helpers[0];
