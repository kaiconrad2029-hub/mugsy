import type { ChatCompletionTool } from "openai/resources/chat/completions";
import type { Specialty } from "../../../shared/types";
import type { ToolDef } from "../types";
import { emailTools } from "./email";
import { fileTools } from "./files";
import { webTools } from "./web";

export const ALL_TOOLS: ToolDef[] = [...fileTools, ...emailTools, ...webTools];

const READ_FILE_TOOLS = ["list_directory", "find_files", "read_file"];

/**
 * Helpers with a specialty get a focused tool belt when Token Saver is on —
 * fewer tool schemas per request = fewer tokens against Groq's free limits.
 */
export function toolsFor(specialty: Specialty, tokenSaver: boolean): ToolDef[] {
  if (!tokenSaver || specialty === "general") return ALL_TOOLS;
  const names = new Set<string>(
    specialty === "files" ? fileTools.map((t) => t.name)
    : specialty === "inbox" ? [...emailTools.map((t) => t.name), ...READ_FILE_TOOLS]
    : [...webTools.map((t) => t.name), ...READ_FILE_TOOLS],
  );
  return ALL_TOOLS.filter((t) => names.has(t.name));
}

export const toOpenAiTools = (tools: ToolDef[]): ChatCompletionTool[] =>
  tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters as unknown as Record<string, unknown> },
  }));
