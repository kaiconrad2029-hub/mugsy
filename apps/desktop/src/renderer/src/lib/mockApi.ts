/**
 * UI-only preview bridge. Used ONLY when the renderer runs outside Electron
 * (`npm run ui -w @mugsy/desktop` for design work). It fakes settings and plays
 * a scripted task so every screen can be explored without a Groq key.
 */
import type { MugsyApi } from "../../../preload";
import type { AgentEvent, SavedSite, SettingsView } from "@shared/types";

export function installMockApiIfNeeded() {
  if (typeof window === "undefined" || window.mugsy) return;

  let settings: SettingsView = {
    theme: "system",
    model: "openai/gpt-oss-120b",
    autonomousMode: true,
    confirmHighRisk: true,
    dryRun: false,
    maxSteps: 15,
    tokenSaver: true,
    allowedFolders: ["/Users/you"],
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
    helpers: [
      { id: "mugsy", name: "Mugsy", variant: "terracotta", specialty: "general", instructions: "" },
      { id: "inbox-barista", name: "Inbox Barista", variant: "classic-cream", specialty: "inbox", instructions: "" },
      { id: "file-roaster", name: "File Roaster", variant: "dark-roast", specialty: "files", instructions: "" },
      { id: "web-runner", name: "Web Runner", variant: "travel-tumbler", specialty: "web", instructions: "" },
    ],
    activeHelperId: "mugsy",
    hasGroqKey: false,
    hasEmailPassword: false,
    vault: { available: true, weak: false },
    platform: "preview",
    homeDir: "/Users/you",
  };
  let sites: SavedSite[] = [
    { id: "s1", name: "Library account", url: "https://library.example.org/", loginUrl: "https://library.example.org/login", username: "you@example.com", hasPassword: true },
  ];
  const listeners = new Set<(e: AgentEvent) => void>();
  const emit = (e: AgentEvent) => listeners.forEach((l) => l(e));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let stopped = false;

  const api: MugsyApi = {
    settings: {
      get: async () => settings,
      update: async (patch) => (settings = { ...settings, ...patch, email: { ...settings.email, ...(patch.email ?? {}) } }),
      emailPresets: async () => ({}),
    },
    secrets: {
      set: async (name, value) =>
        (settings = { ...settings, ...(name === "groqKey" ? { hasGroqKey: !!value } : { hasEmailPassword: !!value }) }),
    },
    groq: { test: async () => ({ ok: true, message: "Preview mode — not really connected.", models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"] }) },
    email: { test: async () => ({ ok: false, message: "Preview mode — no email connection." }) },
    sites: {
      list: async () => sites,
      save: async (i) => {
        const s: SavedSite = { id: i.id ?? String(Date.now()), name: i.name, url: i.url, loginUrl: i.loginUrl || i.url, username: i.username, hasPassword: true };
        sites = [...sites.filter((x) => x.id !== s.id), s];
        return s;
      },
      remove: async (id) => void (sites = sites.filter((s) => s.id !== id)),
    },
    agent: {
      run: async () => {
        stopped = false;
        const runId = "demo-" + Date.now();
        const max = settings.maxSteps;
        emit({ type: "run-start", runId });
        const steps: [string, string, string][] = [
          ["list_directory", "Looking inside Downloads", "38 items: 14 PDFs, 9 images, 6 installers, 9 other"],
          ["read_file", "Reading invoice-march.pdf", "Invoice from Bean & Co…"],
          ["create_folder", "Creating folder Downloads/Receipts", "Created"],
          ["move_file", "Moving invoice-march.pdf → Downloads/Receipts", "Moved"],
        ];
        for (let i = 0; i < steps.length && !stopped; i++) {
          emit({ type: "status", runId, state: "thinking", step: i + 1, maxSteps: max });
          await wait(700);
          const [name, summary, preview] = steps[i];
          emit({ type: "status", runId, state: "working", step: i + 1, maxSteps: max, label: summary });
          emit({ type: "tool-start", runId, callId: String(i), name, summary });
          await wait(800);
          emit({ type: "tool-end", runId, callId: String(i), name, ok: true, preview });
          if (name === "move_file")
            emit({ type: "file-change", change: { op: "moved", path: "/Users/you/Downloads/invoice-march.pdf", to: "/Users/you/Downloads/Receipts/invoice-march.pdf", at: Date.now() } });
        }
        if (!stopped)
          emit({
            type: "assistant",
            runId,
            text: "All done! ☕ Your Downloads has **38 items**:\n- 14 PDFs (mostly invoices — I filed one into `Receipts/` as a start)\n- 9 screenshots\n- 6 old installers you can probably delete\n\nWant me to file the rest of the invoices too?",
          });
        emit({ type: "run-end", runId, reason: stopped ? "stopped" : "done", usage: { prompt: 4200, completion: 380 } });
        return true;
      },
      stop: async () => void (stopped = true),
      reset: async () => {},
      respond: async (id, approved) => emit({ type: "confirm-resolved", runId: "", id, approved }),
      applyPlan: async () => ["✓ (preview) nothing applied"],
      discardPlan: async () => true,
      onEvent: (cb) => {
        listeners.add(cb);
        return () => {
          listeners.delete(cb);
        };
      },
    },
    browser: {
      open: async () => true,
      close: async () => {},
      refresh: async () => {},
    },
    os: {
      pickFolder: async () => "/Users/you/Projects",
      showItem: async () => {},
      openExternal: async (url) => void window.open(url, "_blank"),
    },
  };
  window.mugsy = api;
}
