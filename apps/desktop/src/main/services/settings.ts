import { app } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Helper, ProviderId, Settings } from "../../shared/types";

const DEFAULT_HELPERS: Helper[] = [
  { id: "mugsy", name: "Muggo", variant: "terracotta", specialty: "general", instructions: "" },
  { id: "inbox-barista", name: "Mailey", variant: "classic-cream", specialty: "inbox", instructions: "" },
  { id: "file-roaster", name: "Filo", variant: "dark-roast", specialty: "files", instructions: "" },
  { id: "web-runner", name: "Browsy", variant: "travel-tumbler", specialty: "web", instructions: "" },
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
  apiKeys: [],
  autonomousMode: true,
  confirmHighRisk: true,
  dryRun: false,
  maxSteps: 15,
  tokenSaver: true,
  maxParallel: 3,
  allowedFolders: [homedir()],
  emailAccounts: [],
  helpers: DEFAULT_HELPERS,
});

const ALL_PROVIDERS: ProviderId[] = ["chatgpt", "groq", "mistral", "gemini", "ollama"];
/** every built-in provider exactly once, plus the user's own keys/apps, keeping the user's order */
function fixOrder(order: unknown, keys: { id: string }[] = []): ProviderId[] {
  const keyIds = new Set(keys.map((k) => `key:${k.id}`));
  const valid = (Array.isArray(order) ? order : []).filter(
    (p): p is ProviderId => typeof p === "string" && (ALL_PROVIDERS.includes(p as ProviderId) || keyIds.has(p) || /^app:[\w.-]+$/.test(p)),
  );
  const missing = ALL_PROVIDERS.filter((p) => !valid.includes(p));
  // ChatGPT (newest) goes first when an older settings file doesn't know about it yet
  return missing.includes("chatgpt") ? [...new Set<ProviderId>(["chatgpt", ...valid, ...missing])] : [...new Set([...valid, ...missing])];
}

const OLD_NAMES: Record<string, string> = { mugsy: "Mugsy", "inbox-barista": "Inbox Barista", "file-roaster": "File Roaster", "web-runner": "Web Runner" };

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
        helpers: saved.helpers?.length ? saved.helpers : defaults.helpers,
      };
      // v0.1.4 renamed the app (Mugsy → Muggo) and gave the mugs friendlier names; names you changed yourself stay
      cache.helpers = cache.helpers.map((h) => (OLD_NAMES[h.id] === h.name ? { ...h, name: DEFAULT_HELPERS.find((d) => d.id === h.id)!.name } : h));
      // before v0.1.4 there was one email account in `email`
      if (!Array.isArray(saved.emailAccounts)) cache.emailAccounts = saved.email?.user ? [{ ...saved.email, id: "main" }] : [];
      delete cache.email;
      cache.apiKeys = cache.apiKeys ?? [];
      cache.providerOrder = fixOrder(cache.providerOrder, cache.apiKeys);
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
  };
  delete next.email;
  next.emailAccounts = (next.emailAccounts ?? []).filter((a) => a && a.id && a.user);
  next.maxSteps = Math.min(60, Math.max(1, Math.round(next.maxSteps || 15)));
  next.maxParallel = Math.min(6, Math.max(1, Math.round(next.maxParallel || 3)));
  if (!next.helpers.length) next.helpers = defaultSettings().helpers;
  next.apiKeys = (next.apiKeys ?? []).filter((k) => k && k.id && k.baseURL);
  next.providerOrder = fixOrder(next.providerOrder, next.apiKeys);
  for (const k of next.apiKeys) if (!next.providerOrder.includes(`key:${k.id}`)) next.providerOrder.push(`key:${k.id}`);
  cache = next;
  const tmp = file() + ".tmp";
  await writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
  await rename(tmp, file());
  return next;
}

export const helperById = (id: string, s: Settings = getSettings()) => s.helpers.find((h) => h.id === id) ?? s.helpers[0];
