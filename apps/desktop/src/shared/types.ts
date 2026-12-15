/**
 * Types shared by the Electron main process, preload bridge and React renderer.
 * Keep this file dependency-free.
 */

export type MugVariant =
  | "classic-cream"
  | "espresso-saucer"
  | "travel-tumbler"
  | "latte-diner"
  | "dark-roast"
  | "terracotta";

export type ThemeMode = "system" | "light" | "dark";
export type Specialty = "general" | "inbox" | "files" | "web";

export interface Helper {
  id: string;
  name: string;
  variant: MugVariant;
  specialty: Specialty;
  /** extra custom instructions appended to the system prompt */
  instructions: string;
}

export interface EmailSettings {
  preset: string;
  user: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
}

/**
 * one connected mailbox. Its app password lives in the vault as `emailPassword:<id>`, or, for
 * "Sign in with Microsoft" accounts, its tokens as `emailOAuth:<id>`.
 */
export interface EmailAccount extends EmailSettings {
  id: string;
  /** how Muggo signs in to it (default "password") */
  auth?: "password" | "microsoft";
}

/** free AI services Muggo can use; when one runs out it moves on to the next */
export type BuiltinProviderId = "chatgpt" | "groq" | "mistral" | "gemini" | "ollama";
/** a built-in service, `key:<id>` (any API key the user pasted) or `app:<id>` (an AI app on this computer) */
export type ProviderId = BuiltinProviderId | `key:${string}` | `app:${string}`;

/** an API key for any OpenAI-compatible service */
export interface ApiKeyEntry {
  id: string;
  /** shown in the UI, e.g. "DeepSeek" */
  label: string;
  /** detected service id, or "custom" */
  service: string;
  baseURL: string;
  /** "" = pick automatically */
  model: string;
}

/** a service a pasted key might belong to */
export interface KeyServiceGuess {
  service: string;
  label: string;
  baseURL: string;
}

/** an AI app (coding agent) from the ACP registry */
export interface AiAppInfo {
  id: string;
  name: string;
  description: string;
  version: string;
  icon?: string;
  website?: string;
  /** how Muggo runs it on this computer; null = no build for this computer */
  via: "download" | "npx" | "uvx" | null;
  /** downloaded already (download) or tool available (npx/uvx) */
  installed: boolean;
  /** what's missing before it can run, e.g. "Node.js" */
  needs?: string;
  enabled: boolean;
  /** last known: ready / needs sign-in / broken */
  status?: "ready" | "signin" | "error";
  note?: string;
}

export interface ChatGptStatus {
  connected: boolean;
  email?: string;
  /** the sign-in allows using the ChatGPT plan (Plus/Pro) */
  planUsage: boolean;
}

export interface Settings {
  theme: ThemeMode;
  /** preferred Groq model (Muggo falls back to Groq's other models when it runs out) */
  model: string;
  /** which AI services to use, in order. The first one that has room left does the work. */
  providerOrder: ProviderId[];
  /** API keys for any service (the keys themselves live in the vault) */
  apiKeys: ApiKeyEntry[];
  /** Ollama: AI running on this computer (advanced) */
  useOllama: boolean;
  ollamaUrl: string;
  ollamaModel: string;
  /** ChatGPT plan: model to use ("" = first available) */
  chatgptModel: string;
  /** shown the "You're using your ChatGPT plan" welcome once */
  chatgptWelcomed: boolean;
  /** Sign in with ChatGPT: this computer's host id and the client id OpenAI issued (not secrets) */
  chatgptHostId?: string;
  chatgptClientId?: string;
  autonomousMode: boolean;
  confirmHighRisk: boolean;
  dryRun: boolean;
  maxSteps: number;
  tokenSaver: boolean;
  /** how many helpers may work at the same time (each is a separate Groq conversation) */
  maxParallel: number;
  allowedFolders: string[];
  /** @deprecated single account from before v0.1.4 — moved into emailAccounts on load */
  email?: EmailSettings;
  emailAccounts: EmailAccount[];
  helpers: Helper[];
  /** chat that was open last time */
  lastChatId?: string;
}

/** Settings plus read-only facts computed in main (never secrets themselves). */
export interface SettingsView extends Settings {
  /** at least one AI service is ready to use */
  hasBrain: boolean;
  /** which services have a saved key (never the key itself) */
  /** which entries of providerOrder are ready to use */
  providerKeys: Record<string, boolean>;
  /** display names for every entry of providerOrder */
  providerNames: Record<string, string>;
  chatgpt: ChatGptStatus;
  /** account id → its password is saved */
  emailReady: Record<string, boolean>;
  /** saved keys/passwords that couldn't be unlocked (copied from Mugsy) and need entering again */
  lostSecrets: string[];
  /** "Sign in with Microsoft" is set up in this build (Muggo has a Microsoft app ID) */
  microsoftSignIn: boolean;
  vault: VaultStatus;
  platform: string;
  homeDir: string;
}

export interface VaultStatus {
  available: boolean;
  /** Linux only: e.g. "gnome_libsecret", "kwallet5", "basic_text" (weak) */
  backend?: string;
  weak: boolean;
}

export interface SavedSite {
  id: string;
  name: string;
  url: string;
  loginUrl: string;
  username: string;
  hasPassword: boolean;
}

export interface SavedSiteInput {
  id?: string;
  name: string;
  url: string;
  loginUrl?: string;
  username: string;
  /** only sent when the user types a new password; never sent back out */
  password?: string;
}

export type SecretName = "groqKey" | "mistralKey" | "geminiKey" | "emailPassword" | "chatgptAuth" | `apiKey:${string}` | `emailPassword:${string}` | `emailOAuth:${string}`;

export interface PlannedOp {
  id: string;
  kind: "move" | "delete" | "create_folder";
  from?: string;
  to?: string;
  path?: string;
  permanent?: boolean;
}

export interface FileChange {
  op: "moved" | "deleted" | "trashed" | "created" | "read";
  path: string;
  to?: string;
  at: number;
}

export interface BrowserStatus {
  /** this chat has its own browser tab open */
  open: boolean;
  url?: string;
  title?: string;
  loading?: boolean;
  canGoBack?: boolean;
}

export type ConfirmKind = "high-risk" | "step" | "human";

export interface Confirmation {
  id: string;
  kind: ConfirmKind;
  title: string;
  detail: string;
  approveLabel?: string;
}

/* ------------------------------ chats ------------------------------ */

export type RunPhase = "idle" | "queued" | "thinking" | "working" | "waiting";

export interface RunState {
  phase: RunPhase;
  step: number;
  maxSteps: number;
  label?: string;
  /** tool currently running — drives the mug's expression */
  tool?: string;
}

export interface TaskStep {
  callId: string;
  name: string;
  summary: string;
  ok?: boolean;
  preview?: string;
}

export type ChatItem =
  | { id: string; kind: "user"; text: string; at: number }
  | { id: string; kind: "assistant"; text: string; at: number }
  | { id: string; kind: "error"; text: string; at: number }
  | { id: string; kind: "note"; text: string; at: number }
  /** small status line, e.g. "switched to Mistral" */
  | { id: string; kind: "info"; text: string; at: number }
  | {
      id: string;
      kind: "task";
      at: number;
      steps: TaskStep[];
      running: boolean;
      reason?: "done" | "stopped" | "max-steps" | "error";
      usage?: { prompt: number; completion: number };
    };

export interface ChatMeta {
  id: string;
  helperId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** live: what this chat's worker is doing right now */
  phase: RunPhase;
  /** live: a confirmation is waiting for the user */
  needsYou: boolean;
  /** live: finished while you were looking at another chat */
  unread: boolean;
  /** live: how the last run ended (for the mug's mood) */
  lastEnd?: { reason: "done" | "stopped" | "max-steps" | "error"; at: number };
}

/** Everything the renderer needs to show one chat. */
export interface ChatSnapshot {
  meta: ChatMeta;
  items: ChatItem[];
  run: RunState;
  confirmations: Confirmation[];
  plan: PlannedOp[];
  files: FileChange[];
  browser: BrowserStatus;
}

export interface ActivityEntry {
  id: string;
  at: number;
  chatId: string;
  icon: "tool" | "ok" | "fail" | "file" | "web" | "info";
  text: string;
  detail?: string;
}

/** main → renderer */
export interface UpdateStatus {
  /** unsupported = running from source (updates are for the installed app) */
  state: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error" | "unsupported";
  /** the version this computer runs */
  current: string;
  /** the newer version, once one is found */
  version?: string;
  percent?: number;
  message?: string;
  /** true where Muggo can install the update itself (Windows, Linux AppImage) */
  canInstall: boolean;
  checkedAt?: number;
}

export type AppEvent =
  | { type: "chats"; chats: ChatMeta[] }
  | { type: "item"; chatId: string; item: ChatItem }
  | { type: "run"; chatId: string; run: RunState }
  | { type: "confirm"; chatId: string; confirmation: Confirmation }
  | { type: "confirm-resolved"; chatId: string; id: string; approved: boolean }
  | { type: "plan"; chatId: string; ops: PlannedOp[] }
  | { type: "file-change"; chatId: string; change: FileChange }
  | { type: "browser"; chatId: string; status: BrowserStatus }
  | { type: "activity"; entry: ActivityEntry }
  | { type: "focus-browser"; chatId: string }
  | { type: "app-progress"; id: string; text: string }
  | { type: "app-login"; id: string; text: string }
  | { type: "update"; status: UpdateStatus };

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BrainTestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

export interface TestResult {
  ok: boolean;
  message: string;
}

/* ------------------------------ email ------------------------------ */

export interface EmailProviderInfo {
  id: string;
  name: string;
  /** false when the provider no longer allows app passwords for mail apps (e.g. Outlook.com) */
  supported: boolean;
  /** page where the user creates an app password, opened in their normal browser */
  appPasswordUrl?: string;
  /** page to turn on 2-step verification first, if the provider needs it */
  twoStepUrl?: string;
  steps: string[];
  note?: string;
  servers: Omit<EmailSettings, "user" | "preset">;
  /** how we figured it out */
  detectedBy: "domain" | "mx" | "guess";
  /** this provider uses an account sign-in in the browser instead of an app password */
  signIn?: "microsoft";
}

export const DEFAULT_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"];
