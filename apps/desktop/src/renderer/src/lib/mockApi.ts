/**
 * UI-only preview bridge. Used ONLY when the renderer runs outside Electron
 * (`npm run ui -w @mugsy/desktop` for design work). It fakes settings + chats and
 * plays a scripted task so every screen can be explored without a Groq key.
 */
import type { MuggoApi } from "../../../preload";
import type { AiAppInfo, AppEvent, ChatItem, ChatMeta, ChatSnapshot, EmailProviderInfo, RunState, SavedSite, SettingsView } from "@shared/types";

const IDLE: RunState = { phase: "idle", step: 0, maxSteps: 15 };

export function installMockApiIfNeeded() {
  if (typeof window === "undefined" || window.mugsy) return;

  let settings: SettingsView = {
    theme: "system",
    model: "openai/gpt-oss-120b",
    providerOrder: ["chatgpt", "groq", "mistral", "gemini", "ollama"],
    chatgptModel: "",
    chatgptWelcomed: false,
    chatgpt: { connected: false, planUsage: false },
    apiKeys: [],
    providerNames: { chatgpt: "ChatGPT plan", groq: "Groq", mistral: "Mistral", gemini: "Google Gemini", ollama: "Ollama (this computer)" },
    useOllama: false,
    ollamaUrl: "http://localhost:11434/v1",
    ollamaModel: "",
    autonomousMode: true,
    confirmHighRisk: true,
    dryRun: false,
    maxSteps: 15,
    tokenSaver: true,
    maxParallel: 3,
    allowedFolders: ["/Users/you"],
    emailAccounts: [],
    helpers: [
      { id: "mugsy", name: "Muggo", variant: "terracotta", specialty: "general", instructions: "" },
      { id: "inbox-barista", name: "Mailey", variant: "classic-cream", specialty: "inbox", instructions: "" },
      { id: "file-roaster", name: "Filo", variant: "dark-roast", specialty: "files", instructions: "" },
      { id: "web-runner", name: "Browsy", variant: "travel-tumbler", specialty: "web", instructions: "" },
    ],
    hasBrain: new URLSearchParams(location.search).has("key"),
    providerKeys: { chatgpt: false, groq: new URLSearchParams(location.search).has("key"), mistral: false, gemini: false, ollama: false },
    emailReady: {},
    lostSecrets: [],
    microsoftSignIn: false,
    vault: { available: true, weak: false },
    platform: "preview",
    homeDir: "/Users/you",
  };
  let sites: SavedSite[] = [
    { id: "s1", name: "Library account", url: "https://library.example.org/", loginUrl: "https://library.example.org/login", username: "you@example.com", hasPassword: true },
  ];

  const listeners = new Set<(e: AppEvent) => void>();
  const emit = (e: AppEvent) => listeners.forEach((l) => l(e));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const uid = () => Math.random().toString(36).slice(2, 10);

  const chats = new Map<string, ChatSnapshot>();
  const stopped = new Set<string>();
  let viewing: string | null = null;
  const t0 = Date.now();

  const mk = (helperId: string, title: string, items: ChatItem[] = [], ago = 0): ChatSnapshot => {
    const id = uid();
    const snap: ChatSnapshot = {
      meta: { id, helperId, title, createdAt: t0 - ago, updatedAt: t0 - ago, phase: "idle", needsYou: false, unread: false },
      items,
      run: IDLE,
      confirmations: [],
      plan: [],
      files: [],
      browser: { open: false },
    };
    chats.set(id, snap);
    return snap;
  };
  // a little history so the sidebar isn't empty in previews
  mk("inbox-barista", "Clean spam from my inbox", [
    { id: uid(), kind: "user", text: "Clean spam from my inbox", at: t0 - 7200e3 },
    { id: uid(), kind: "assistant", text: "Moved **12** junk emails to Trash and summarized the 4 that matter.", at: t0 - 7190e3 },
  ], 7200e3);
  mk("file-roaster", "Sort my Downloads into folders", [], 3600e3);
  mk("file-roaster", "Find duplicate photos", [], 86400e3);

  const metas = (): ChatMeta[] => [...chats.values()].map((c) => c.meta).sort((a, b) => b.updatedAt - a.updatedAt);
  const pushMetas = () => emit({ type: "chats", chats: metas() });
  const upd = (id: string, fn: (c: ChatSnapshot) => void) => {
    const c = chats.get(id);
    if (c) fn(c);
  };
  const item = (id: string, it: ChatItem) =>
    upd(id, (c) => {
      const i = c.items.findIndex((x) => x.id === it.id);
      if (i < 0) c.items.push(it);
      else c.items[i] = it;
      c.meta.updatedAt = Date.now();
      emit({ type: "item", chatId: id, item: it });
    });
  const setRun = (id: string, run: RunState) =>
    upd(id, (c) => {
      c.run = run;
      c.meta.phase = run.phase;
      emit({ type: "run", chatId: id, run });
      pushMetas();
    });

  const play = async (id: string, text: string) => {
    stopped.delete(id);
    upd(id, (c) => {
      if (c.meta.title === "New chat") c.meta.title = text.slice(0, 48);
    });
    item(id, { id: uid(), kind: "user", text, at: Date.now() });
    const busy = [...chats.values()].filter((c) => c.run.phase !== "idle").length;
    if (busy >= settings.maxParallel) {
      setRun(id, { ...IDLE, phase: "queued" });
      while ([...chats.values()].filter((c) => c.run.phase !== "idle" && c.run.phase !== "queued").length >= settings.maxParallel) await wait(400);
    }
    const max = settings.maxSteps;
    const task: Extract<ChatItem, { kind: "task" }> = { id: uid(), kind: "task", at: Date.now(), steps: [], running: true };
    item(id, task);
    const web = /https?:|web|site|browse/i.test(text);
    const steps: [string, string, string][] = web
      ? [
          ["browser_navigate", "Opening example.com", "Example Domain"],
          ["browser_snapshot", "Reading the page", "1 heading, 1 link"],
          ["browser_click", "Clicking “More information”", "Navigated"],
        ]
      : [
          ["list_directory", "Looking inside Downloads", "38 items: 14 PDFs, 9 images, 6 installers, 9 other"],
          ["read_file", "Reading invoice-march.pdf", "Invoice from Bean & Co…"],
          ["create_folder", "Creating folder Downloads/Receipts", "Created"],
          ["move_file", "Moving invoice-march.pdf → Downloads/Receipts", "Moved"],
        ];
    for (let i = 0; i < steps.length && !stopped.has(id); i++) {
      setRun(id, { phase: "thinking", step: i + 1, maxSteps: max });
      await wait(900);
      const [name, summary, preview] = steps[i];
      setRun(id, { phase: "working", step: i + 1, maxSteps: max, label: summary, tool: name });
      task.steps = [...task.steps, { callId: String(i), name, summary }];
      item(id, { ...task });
      if (name === "browser_navigate") {
        upd(id, (c) => (c.browser = { open: true, url: "https://example.com/", title: "Example Domain" }));
        emit({ type: "browser", chatId: id, status: chats.get(id)!.browser });
      }
      await wait(1000);
      task.steps = task.steps.map((s) => (s.callId === String(i) ? { ...s, ok: true, preview } : s));
      item(id, { ...task });
      emit({ type: "activity", entry: { id: uid(), at: Date.now(), chatId: id, icon: "ok", text: summary } });
      if (name === "move_file") {
        const change = { op: "moved" as const, path: "/Users/you/Downloads/invoice-march.pdf", to: "/Users/you/Downloads/Receipts/invoice-march.pdf", at: Date.now() };
        upd(id, (c) => c.files.unshift(change));
        emit({ type: "file-change", chatId: id, change });
      }
    }
    const reason = stopped.has(id) ? "stopped" : "done";
    if (reason === "done")
      item(id, {
        id: uid(),
        kind: "assistant",
        at: Date.now(),
        text: web
          ? "The page is **Example Domain** — it's a placeholder site reserved for documentation. I left it open in the Web panel."
          : "All done! Your Downloads has **38 items**:\n- 14 PDFs (mostly invoices — I filed one into `Receipts/` as a start)\n- 9 screenshots\n- 6 old installers you can probably delete\n\nWant me to file the rest of the invoices too?",
      });
    item(id, { ...task, running: false, reason, usage: { prompt: 4200, completion: 380 } });
    upd(id, (c) => {
      c.meta.lastEnd = { reason, at: Date.now() };
      c.meta.unread = viewing !== id;
    });
    setRun(id, IDLE);
  };

  let apps: AiAppInfo[] = [
    { id: "antigravity-acp", name: "Google Antigravity", description: "Google's agent-first coding environment.", version: "1.0", via: "download", installed: false, enabled: false, note: "Google's own Antigravity agent. Sign in with your Google account." },
    { id: "claude-acp", name: "Claude Agent", description: "ACP wrapper for Anthropic's Claude", version: "0.31", via: "npx", installed: true, enabled: false, note: "Anthropic counts Claude used from other apps separately from your Claude plan." },
    { id: "codex-acp", name: "Codex CLI", description: "ACP adapter for OpenAI's coding assistant", version: "0.12", via: "download", installed: false, enabled: false, note: "Sign in with your ChatGPT account (Plus/Pro) or an OpenAI API key." },
    { id: "github-copilot-cli", name: "GitHub Copilot", description: "GitHub's AI pair programmer", version: "1.0", via: "npx", installed: true, enabled: false, note: "Sign in with GitHub — Copilot Free works." },
    { id: "kimi-code", name: "Kimi Code", description: "Kimi's coding agent.", version: "1.0", via: "npx", installed: true, enabled: false, note: "Sign in with your Kimi account." },
    { id: "qwen-code", name: "Qwen Code", description: "Alibaba's Qwen coding assistant", version: "0.14", via: "npx", installed: true, enabled: false },
    { id: "opencode", name: "OpenCode", description: "The open source coding agent", version: "1.1", via: "download", installed: false, enabled: false },
    { id: "goose", name: "goose", description: "A local, extensible, open source AI agent", version: "1.2", via: "uvx", installed: false, enabled: false, needs: "uv (Python)" },
  ];
  const syncOrder = () => {
    const keys = Object.fromEntries(settings.providerOrder.map((p) => [p, p.startsWith("app:") || Boolean(settings.providerKeys[p])]));
    const names = { ...settings.providerNames };
    for (const a of apps) names[`app:${a.id}`] = a.name;
    for (const k of settings.apiKeys) names[`key:${k.id}`] = k.label;
    settings = { ...settings, providerKeys: { ...settings.providerKeys, ...keys }, providerNames: names, hasBrain: Object.values(keys).some(Boolean) };
    return settings;
  };

  const PROVIDERS: Record<string, EmailProviderInfo> = {
    gmail: {
      id: "gmail",
      name: "Gmail",
      supported: true,
      twoStepUrl: "https://myaccount.google.com/signinoptions/twosv",
      appPasswordUrl: "https://myaccount.google.com/apppasswords",
      steps: [
        "Turn on 2-Step Verification for your Google Account (Google only offers app passwords after that).",
        "Open the App passwords page, type “Muggo” as the name and click Create.",
        "Copy the 16-letter password Google shows and paste it below.",
      ],
      note: "School and work Google accounts usually can't make app passwords — use a personal Gmail.",
      servers: { imapHost: "imap.gmail.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.gmail.com", smtpPort: 465, smtpSecure: true },
      detectedBy: "domain",
    },
    outlook: {
      id: "outlook",
      name: "Outlook / Hotmail",
      supported: false,
      steps: [],
      note: "Microsoft turned off app-password access for Outlook.com mailboxes. It needs “Sign in with Microsoft”, which Muggo doesn't have yet.",
      servers: { imapHost: "outlook.office365.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.office365.com", smtpPort: 587, smtpSecure: false },
      detectedBy: "domain",
    },
  };

  const api: MuggoApi = {
    settings: {
      get: async () => settings,
      update: async (patch) => {
        settings = { ...settings, ...patch };
        settings.providerKeys = { ...settings.providerKeys, ollama: settings.useOllama };
        settings.hasBrain = Object.values(settings.providerKeys).some(Boolean);
        return settings;
      },
    },
    secrets: {
      set: async (name, value) => {
        const id = name.replace("Key", "") as "groq" | "mistral" | "gemini";
        const providerKeys = { ...settings.providerKeys, [id]: !!value };
        return (settings = { ...settings, providerKeys, hasBrain: Object.values(providerKeys).some(Boolean) });
      },
    },
    chatgpt: {
      signIn: async () => {
        await wait(1200);
        settings = { ...settings, chatgpt: { connected: true, planUsage: true, email: "you@example.com" }, providerKeys: { ...settings.providerKeys, chatgpt: true }, hasBrain: true };
        return { ok: true, message: "Connected as you@example.com (preview).", settings };
      },
      cancel: async () => {},
      signOut: async () => (settings = { ...settings, chatgpt: { connected: false, planUsage: false }, providerKeys: { ...settings.providerKeys, chatgpt: false } }),
      manageUsage: async () => void window.open("https://chatgpt.com/settings/usage", "_blank"),
    },
    keys: {
      guess: async (key) =>
        key.startsWith("sk-ant-")
          ? { sure: { service: "anthropic", label: "Anthropic (Claude)", baseURL: "https://api.anthropic.com/v1/" }, options: [] }
          : {
              sure: null,
              options: [
                { service: "openai", label: "OpenAI", baseURL: "https://api.openai.com/v1" },
                { service: "deepseek", label: "DeepSeek", baseURL: "https://api.deepseek.com/v1" },
                { service: "moonshot", label: "Moonshot (Kimi)", baseURL: "https://api.moonshot.ai/v1" },
                { service: "dashscope", label: "Alibaba (Qwen)", baseURL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1" },
              ],
            },
      test: async (_k, _u, service) => {
        await wait(600);
        const models = service === "anthropic" ? ["claude-haiku-4-5", "claude-sonnet-4-5"] : ["deepseek-chat", "deepseek-reasoner"];
        return { ok: true, message: `Key works — ${models.length} models available.`, models, suggested: models[0] };
      },
      add: async (input) => {
        const id = uid();
        settings = { ...settings, apiKeys: [...settings.apiKeys, { id, label: input.label, service: input.service, baseURL: input.baseURL, model: input.model }], providerOrder: [...settings.providerOrder, `key:${id}`] };
        settings.providerKeys = { ...settings.providerKeys, [`key:${id}`]: true };
        return syncOrder();
      },
      update: async (id, patch) => {
        settings = { ...settings, apiKeys: settings.apiKeys.map((k) => (k.id === id ? { ...k, ...patch } : k)) };
        return syncOrder();
      },
      remove: async (id) => {
        settings = { ...settings, apiKeys: settings.apiKeys.filter((k) => k.id !== id), providerOrder: settings.providerOrder.filter((p) => p !== `key:${id}`) };
        return syncOrder();
      },
      models: async () => ({ ok: true, message: "", models: ["deepseek-chat", "deepseek-reasoner"] }),
    },
    apps: {
      list: async () => apps.map((a) => ({ ...a, enabled: settings.providerOrder.includes(`app:${a.id}`) })),
      install: async (id) => {
        for (const t of ["Downloading…", "Unpacking…"]) {
          emit({ type: "app-progress", id, text: t });
          await wait(500);
        }
        apps = apps.map((a) => (a.id === id ? { ...a, installed: true } : a));
        return apps;
      },
      uninstall: async (id) => (apps = apps.map((a) => (a.id === id ? { ...a, installed: false } : a))),
      check: async (id) => {
        await wait(700);
        const a = apps.find((x) => x.id === id);
        return a?.status === "ready" ? { status: "ready", message: "Ready to work." } : (apps = apps.map((x) => (x.id === id ? { ...x, status: "signin" } : x)), { status: "signin", message: "Signed out — click Sign in." });
      },
      signIn: async (id) => {
        await wait(1200);
        apps = apps.map((x) => (x.id === id ? { ...x, status: "ready" } : x));
        return { ok: true, message: "Signed in." };
      },
      loginInput: async () => {},
      loginCancel: async () => {},
      loginTerminal: async () => {},
      enable: async (id, on) => {
        const key = `app:${id}` as const;
        const order = settings.providerOrder.filter((p) => p !== key);
        settings = { ...settings, providerOrder: on ? [key, ...order] : order };
        return syncOrder();
      },
    },
    brain: {
      test: async (id) =>
        id === "chatgpt"
          ? { ok: true, message: "Your ChatGPT plan is connected (preview).", models: ["gpt-6.2-sol", "gpt-6.1-sol"] }
          : id === "ollama"
          ? { ok: false, message: "Couldn't reach Ollama — check that it's running (preview)." }
          : { ok: true, message: "Preview mode — not really connected.", models: id === "groq" ? ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"] : [] },
    },
    email: {
      detect: async (address) => {
        const d = address.split("@")[1] ?? "";
        if (/outlook|hotmail|live/.test(d)) return PROVIDERS.outlook;
        if (/gmail/.test(d)) return PROVIDERS.gmail;
        return { ...PROVIDERS.gmail, id: "custom", name: d, appPasswordUrl: undefined, twoStepUrl: undefined, note: undefined, steps: ["Find “app passwords” in your mail account's security settings and create one."], servers: { ...PROVIDERS.gmail.servers, imapHost: `imap.${d}`, smtpHost: `smtp.${d}` }, detectedBy: "guess" };
      },
      connect: async (address) => {
        await wait(900);
        const old = settings.emailAccounts.find((a) => a.user === address);
        const id = old?.id ?? `acct-${Date.now()}`;
        const acct = { preset: "", user: address, imapHost: "", imapPort: 993, imapSecure: true, smtpHost: "", smtpPort: 465, smtpSecure: true, id };
        settings = {
          ...settings,
          emailAccounts: old ? settings.emailAccounts.map((a) => (a.id === id ? acct : a)) : [...settings.emailAccounts, acct],
          emailReady: { ...settings.emailReady, [id]: true },
        };
        return { ok: true, message: "Connected (preview).", settings };
      },
      test: async () => ({ ok: true, message: "Preview mode — pretend inbox has 3 unread emails." }),
      connectMicrosoft: async () => ({ ok: false, message: "Not available in the preview.", settings }),
      cancelSignIn: async () => {},
      disconnect: async (id) => {
        const emailReady = { ...settings.emailReady };
        delete emailReady[id];
        return (settings = { ...settings, emailAccounts: settings.emailAccounts.filter((a) => a.id !== id), emailReady });
      },
    },
    sites: {
      list: async () => sites,
      save: async (i) => {
        const s: SavedSite = { id: i.id ?? String(Date.now()), name: i.name, url: i.url, loginUrl: i.loginUrl || i.url, username: i.username, hasPassword: true };
        sites = [...sites.filter((x) => x.id !== s.id), s];
        return s;
      },
      remove: async (id) => void (sites = sites.filter((s) => s.id !== id)),
    },
    chats: {
      list: async () => metas(),
      get: async (id) => chats.get(id) ?? null,
      create: async (helperId) => {
        const c = mk(helperId, "New chat");
        pushMetas();
        return c;
      },
      latestFor: async (helperId) => {
        const c = metas().find((m) => m.helperId === helperId);
        if (c) return chats.get(c.id)!;
        const n = mk(helperId, "New chat");
        pushMetas();
        return n;
      },
      rename: async (id, title) => {
        upd(id, (c) => (c.meta.title = title));
        pushMetas();
      },
      remove: async (id) => {
        chats.delete(id);
        pushMetas();
      },
      removeForHelper: async (helperId) => {
        for (const [id, c] of chats) if (c.meta.helperId === helperId) chats.delete(id);
        pushMetas();
      },
      viewing: async (id) => {
        viewing = id;
        if (id) upd(id, (c) => (c.meta.unread = false));
        pushMetas();
      },
    },
    agent: {
      run: async (chatId, text) => {
        void play(chatId, text);
        return true;
      },
      stop: async (chatId) => void stopped.add(chatId),
      respond: async (chatId, id, approved) => emit({ type: "confirm-resolved", chatId, id, approved }),
      applyPlan: async () => ["✓ (preview) nothing applied"],
      discardPlan: async () => true,
    },
    browser: {
      show: async () => {},
      hide: async () => {},
      go: async () => {},
      close: async (chatId) => {
        upd(chatId, (c) => (c.browser = { open: false }));
        emit({ type: "browser", chatId, status: { open: false } });
      },
    },
    update: {
      status: async () => ({ state: "idle", current: "0.1.4", canInstall: true }),
      check: async () => ({ state: "none", current: "0.1.4", canInstall: true }),
      install: async () => false,
    },
    os: {
      pickFolder: async () => "/Users/you/Projects",
      showItem: async () => {},
      openExternal: async (url) => void window.open(url, "_blank"),
    },
    onEvent: (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
  window.mugsy = api;
}
