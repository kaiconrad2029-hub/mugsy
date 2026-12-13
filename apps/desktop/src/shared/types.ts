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
export type BrowserChannel = "auto" | "chrome" | "msedge" | "chromium";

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

export interface Settings {
  theme: ThemeMode;
  model: string;
  autonomousMode: boolean;
  confirmHighRisk: boolean;
  dryRun: boolean;
  maxSteps: number;
  tokenSaver: boolean;
  allowedFolders: string[];
  browserChannel: BrowserChannel;
  browserHeadless: boolean;
  email: EmailSettings;
  helpers: Helper[];
  activeHelperId: string;
}

/** Settings plus read-only facts computed in main (never secrets themselves). */
export interface SettingsView extends Settings {
  hasGroqKey: boolean;
  hasEmailPassword: boolean;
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

export type SecretName = "groqKey" | "emailPassword";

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
  open: boolean;
  url?: string;
  title?: string;
  /** small JPEG data URL of the current viewport */
  screenshot?: string;
}

export type ConfirmKind = "high-risk" | "step" | "human";

export type AgentEvent =
  | { type: "run-start"; runId: string }
  | { type: "status"; runId: string; state: "thinking" | "working" | "waiting"; step: number; maxSteps: number; label?: string }
  | { type: "assistant"; runId: string; text: string }
  | { type: "tool-start"; runId: string; callId: string; name: string; summary: string }
  | { type: "tool-end"; runId: string; callId: string; name: string; ok: boolean; preview: string }
  | { type: "confirm"; runId: string; id: string; kind: ConfirmKind; title: string; detail: string; approveLabel?: string }
  | { type: "confirm-resolved"; runId: string; id: string; approved: boolean }
  | { type: "plan"; runId: string; ops: PlannedOp[] }
  | { type: "file-change"; change: FileChange }
  | { type: "browser"; status: BrowserStatus }
  | { type: "error"; runId: string; message: string }
  | { type: "run-end"; runId: string; reason: "done" | "stopped" | "max-steps" | "error"; usage?: { prompt: number; completion: number } };

export interface GroqTestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

export interface TestResult {
  ok: boolean;
  message: string;
}

export const DEFAULT_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"];
