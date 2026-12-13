import { app } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { writeFile, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Helper, Settings } from "../../shared/types";

const DEFAULT_HELPERS: Helper[] = [
  { id: "mugsy", name: "Mugsy", variant: "terracotta", specialty: "general", instructions: "" },
  { id: "inbox-barista", name: "Inbox Barista", variant: "classic-cream", specialty: "inbox", instructions: "" },
  { id: "file-roaster", name: "File Roaster", variant: "dark-roast", specialty: "files", instructions: "" },
  { id: "web-runner", name: "Web Runner", variant: "travel-tumbler", specialty: "web", instructions: "" },
];

export const defaultSettings = (): Settings => ({
  theme: "system",
  model: "openai/gpt-oss-120b",
  autonomousMode: true,
  confirmHighRisk: true,
  dryRun: false,
  maxSteps: 15,
  tokenSaver: true,
  allowedFolders: [homedir()],
  browserChannel: "auto",
  browserHeadless: false,
  email: {
    preset: "gmail",
    user: "",
    imapHost: "imap.gmail.com",
    imapPort: 993,
    imapSecure: true,
    smtpHost: "smtp.gmail.com",
    smtpPort: 465,
    smtpSecure: true,
  },
  helpers: DEFAULT_HELPERS,
  activeHelperId: "mugsy",
});

const file = () => join(app.getPath("userData"), "settings.json");

let cache: Settings | null = null;

export function getSettings(): Settings {
  if (cache) return cache;
  const defaults = defaultSettings();
  try {
    if (existsSync(file())) {
      const saved = JSON.parse(readFileSync(file(), "utf8")) as Partial<Settings>;
      cache = {
        ...defaults,
        ...saved,
        email: { ...defaults.email, ...(saved.email ?? {}) },
        helpers: saved.helpers?.length ? saved.helpers : defaults.helpers,
      };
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
  if (!next.helpers.length) next.helpers = defaultSettings().helpers;
  if (!next.helpers.some((h) => h.id === next.activeHelperId)) next.activeHelperId = next.helpers[0].id;
  cache = next;
  const tmp = file() + ".tmp";
  await writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
  await rename(tmp, file());
  return next;
}

export const activeHelper = (s: Settings = getSettings()) =>
  s.helpers.find((h) => h.id === s.activeHelperId) ?? s.helpers[0];
