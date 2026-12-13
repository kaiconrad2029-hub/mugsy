import type { ConfirmKind, FileChange, PlannedOp, Settings } from "../../shared/types";
import type { AgentBrowser } from "../services/webview";

export type RiskLevel = "read" | "write" | "high";

export interface Risk {
  level: RiskLevel;
  /** shown to the user in the confirmation card */
  reason?: string;
}

export interface ToolContext {
  chatId: string;
  settings: Settings;
  signal: AbortSignal;
  /** this chat's own browser tab (created on first use) */
  browser: () => AgentBrowser;
  /** Ask the user. Resolves true on approve, false on decline. */
  ask: (kind: ConfirmKind, title: string, detail: string, approveLabel?: string) => Promise<boolean>;
  /** Dry-run: queue an operation for the user to review and apply. */
  plan: (op: Omit<PlannedOp, "id">) => void;
  /** report a file the helper touched (shown in the chat's Files panel) */
  fileChanged: (change: Omit<FileChange, "at">) => void;
}

export interface JsonSchema {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ToolDef<A = any> {
  name: string;
  description: string;
  parameters: JsonSchema;
  /** short human description for the activity feed */
  summary: (args: A) => string;
  risk: (args: A, ctx: ToolContext) => Risk | Promise<Risk>;
  run: (args: A, ctx: ToolContext) => Promise<string>;
}

export const defineTool = <A>(t: ToolDef<A>) => t;
