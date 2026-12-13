/**
 * The Mugsy agent loop: Groq (OpenAI-compatible) + tool calling.
 *
 *   user message → model → tool calls → permission check → run tools →
 *   results back to model → … until the model answers without tools,
 *   the user presses Stop, or Max Steps is reached.
 */
import { randomUUID } from "node:crypto";
import OpenAI, { APIError } from "openai";
import type {
  ChatCompletionMessageFunctionToolCall,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import type { AgentEvent, ConfirmKind, GroqTestResult, PlannedOp } from "../../shared/types";
import { activeHelper, getSettings } from "../services/settings";
import { getSecret } from "../services/vault";
import { systemPrompt } from "./prompt";
import { toOpenAiTools, toolsFor } from "./tools";
import type { RiskLevel, ToolContext, ToolDef } from "./types";

// MUGSY_GROQ_BASE_URL lets developers point Mugsy at a local OpenAI-compatible mock for testing.
export const GROQ_BASE_URL = process.env.MUGSY_GROQ_BASE_URL || "https://api.groq.com/openai/v1";

export async function groqClient(apiKey?: string) {
  // GROQ_API_KEY env var is a developer fallback; normal users paste their key in Settings.
  const key = apiKey ?? (await getSecret("groqKey")) ?? process.env.GROQ_API_KEY;
  if (!key) throw new Error("Add your free Groq API key in Settings first (console.groq.com → API Keys).");
  return new OpenAI({ apiKey: key, baseURL: GROQ_BASE_URL, maxRetries: 3, timeout: 90_000 });
}

export async function testGroq(apiKey?: string): Promise<GroqTestResult> {
  try {
    const client = await groqClient(apiKey);
    const list = await client.models.list();
    const models = list.data.map((m) => m.id).filter((id) => !/whisper|tts|guard|playai/i.test(id)).sort();
    return { ok: true, message: `Connected to Groq — ${models.length} chat models available.`, models };
  } catch (e) {
    return { ok: false, message: friendlyError(e) };
  }
}

function friendlyError(e: unknown): string {
  if (e instanceof APIError) {
    if (e.status === 401) return "Groq rejected the API key. Double-check it in Settings.";
    if (e.status === 429) {
      const wait = e.headers?.get?.("retry-after");
      return `Groq's free-tier rate limit was hit${wait ? ` — try again in ~${wait}s` : ""}. Turning on Token Saver and lowering Max Steps helps.`;
    }
    if (e.status === 413) return "That request was too large for the model. Turn on Token Saver or start a new chat.";
    return `Groq error ${e.status ?? ""}: ${e.message}`;
  }
  return e instanceof Error ? e.message : String(e);
}

/* -------------------------------------------------------------------------- */

type Emit = (e: AgentEvent) => void;

interface Pending {
  resolve: (ok: boolean) => void;
  runId: string;
}

export class Agent {
  private history: ChatCompletionMessageParam[] = [];
  private controller: AbortController | null = null;
  private pending = new Map<string, Pending>();
  private plan: PlannedOp[] = [];
  private runId = "";

  constructor(private emit: Emit) {}

  get busy() {
    return this.controller !== null;
  }

  reset() {
    this.stop();
    this.history = [];
    this.plan = [];
  }

  stop() {
    this.controller?.abort();
    for (const [id, p] of this.pending) {
      p.resolve(false);
      this.emit({ type: "confirm-resolved", runId: p.runId, id, approved: false });
    }
    this.pending.clear();
  }

  respond(id: string, approved: boolean) {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    p.resolve(approved);
    this.emit({ type: "confirm-resolved", runId: p.runId, id, approved });
  }

  takePlan(): PlannedOp[] {
    const ops = this.plan;
    this.plan = [];
    return ops;
  }

  private ask(kind: ConfirmKind, title: string, detail: string, approveLabel?: string): Promise<boolean> {
    const id = randomUUID();
    const runId = this.runId;
    return new Promise<boolean>((resolve) => {
      this.pending.set(id, { resolve, runId });
      this.emit({ type: "confirm", runId, id, kind, title, detail, approveLabel });
    });
  }

  /** Trim old tool output so long sessions stay inside free-tier token limits. */
  private compact(tokenSaver: boolean): ChatCompletionMessageParam[] {
    const keepFull = tokenSaver ? 4 : 10;
    const cap = tokenSaver ? 400 : 1500;
    let toolSeen = 0;
    const out = [...this.history];
    for (let i = out.length - 1; i >= 0; i--) {
      const m = out[i];
      if (m.role !== "tool") continue;
      toolSeen++;
      if (toolSeen > keepFull && typeof m.content === "string" && m.content.length > cap) {
        out[i] = { ...m, content: m.content.slice(0, cap) + "\n…[older result trimmed to save tokens]" };
      }
    }
    // Drop the oldest turns once history gets long (always restart at a user turn).
    const maxMsgs = tokenSaver ? 40 : 90;
    if (out.length > maxMsgs) {
      let start = out.length - maxMsgs;
      while (start < out.length && out[start].role !== "user") start++;
      return out.slice(start);
    }
    return out;
  }

  private needsApproval(level: RiskLevel): boolean {
    const s = getSettings();
    if (level === "high") return s.confirmHighRisk || !s.autonomousMode;
    if (level === "write") return !s.autonomousMode;
    return false;
  }

  async run(userText: string) {
    if (this.busy) throw new Error("Mugsy is already working on something. Press Stop first.");
    const settings = getSettings();
    const helper = activeHelper(settings);
    const tools = toolsFor(helper.specialty, settings.tokenSaver);
    const byName = new Map<string, ToolDef>(tools.map((t) => [t.name, t]));
    const openAiTools = toOpenAiTools(tools);

    this.runId = randomUUID();
    const runId = this.runId;
    this.controller = new AbortController();
    const signal = this.controller.signal;
    const usage = { prompt: 0, completion: 0 };
    let reason: "done" | "stopped" | "max-steps" | "error" = "max-steps";

    this.history.push({ role: "user", content: userText });
    this.emit({ type: "run-start", runId });

    const ctx: ToolContext = {
      runId,
      settings,
      signal,
      emit: this.emit,
      ask: (k, t, d, a) => this.ask(k, t, d, a),
      plan: (op) => {
        this.plan.push({ ...op, id: randomUUID() });
        this.emit({ type: "plan", runId, ops: [...this.plan] });
      },
    };

    try {
      const client = await groqClient();
      let malformed = 0;

      for (let step = 1; step <= settings.maxSteps; step++) {
        if (signal.aborted) {
          reason = "stopped";
          break;
        }
        this.emit({ type: "status", runId, state: "thinking", step, maxSteps: settings.maxSteps });

        let completion;
        try {
          completion = await client.chat.completions.create(
            {
              model: settings.model,
              messages: [{ role: "system", content: systemPrompt(helper, settings) }, ...this.compact(settings.tokenSaver)],
              tools: openAiTools,
              tool_choice: "auto",
              temperature: 0.3,
              max_completion_tokens: settings.tokenSaver ? 1200 : 4096,
            },
            { signal },
          );
        } catch (e) {
          // Groq returns 400 "tool_use_failed" when the model emits a malformed tool call — nudge and retry.
          if (e instanceof APIError && e.status === 400 && /tool_use_failed|failed to call a function/i.test(e.message) && malformed < 2) {
            malformed++;
            this.history.push({
              role: "user",
              content: "(system note) Your last tool call was malformed. Call tools with valid JSON arguments that match the schema.",
            });
            continue;
          }
          throw e;
        }

        usage.prompt += completion.usage?.prompt_tokens ?? 0;
        usage.completion += completion.usage?.completion_tokens ?? 0;

        const msg = completion.choices[0]?.message;
        if (!msg) throw new Error("Groq returned an empty response.");
        const calls = (msg.tool_calls ?? []).filter(
          (c): c is ChatCompletionMessageFunctionToolCall => c.type === "function",
        );

        this.history.push({
          role: "assistant",
          content: msg.content ?? "",
          ...(calls.length ? { tool_calls: calls } : {}),
        });
        if (msg.content?.trim()) this.emit({ type: "assistant", runId, text: msg.content.trim() });

        if (!calls.length) {
          reason = "done";
          break;
        }

        for (const call of calls) {
          if (signal.aborted) {
            this.history.push({ role: "tool", tool_call_id: call.id, content: "Stopped by the user." });
            continue;
          }
          const result = await this.runTool(call, byName, ctx, step, settings.maxSteps);
          const limit = settings.tokenSaver ? 6000 : 16000;
          this.history.push({
            role: "tool",
            tool_call_id: call.id,
            content: result.length > limit ? result.slice(0, limit) + "\n…[truncated]" : result,
          });
        }
      }

      if (signal.aborted) reason = "stopped";
      if (reason === "max-steps") {
        this.emit({
          type: "assistant",
          runId,
          text: `I've used all ${settings.maxSteps} steps for this task. Say "keep going" and I'll pick up where I left off, or raise Max Steps in Settings.`,
        });
      }
    } catch (e) {
      if (signal.aborted || (e instanceof Error && e.name === "AbortError")) {
        reason = "stopped";
      } else {
        reason = "error";
        this.emit({ type: "error", runId, message: friendlyError(e) });
      }
    } finally {
      this.controller = null;
      // keep history valid: every assistant tool_call must have a tool reply
      this.repairHistory();
      this.emit({ type: "run-end", runId, reason, usage });
    }
  }

  private async runTool(
    call: ChatCompletionMessageFunctionToolCall,
    byName: Map<string, ToolDef>,
    ctx: ToolContext,
    step: number,
    maxSteps: number,
  ): Promise<string> {
    const tool = byName.get(call.function.name);
    if (!tool) return `Unknown tool "${call.function.name}". Available: ${[...byName.keys()].join(", ")}`;

    let args: Record<string, unknown>;
    try {
      args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
    } catch {
      return `Invalid JSON arguments for ${tool.name}. Try again with valid JSON.`;
    }

    const summary = safe(() => tool.summary(args), tool.name);
    this.emit({ type: "status", runId: ctx.runId, state: "working", step, maxSteps, label: summary });
    this.emit({ type: "tool-start", runId: ctx.runId, callId: call.id, name: tool.name, summary });

    try {
      const risk = await tool.risk(args, ctx);
      if (this.needsApproval(risk.level)) {
        this.emit({ type: "status", runId: ctx.runId, state: "waiting", step, maxSteps, label: "Waiting for your OK" });
        const approved = await this.ask(
          risk.level === "high" ? "high-risk" : "step",
          risk.level === "high" ? `Allow: ${summary}?` : `OK to continue? ${summary}`,
          risk.reason ?? summary,
          risk.level === "high" ? "Yes, do it" : "Allow",
        );
        if (!approved) {
          this.emit({ type: "tool-end", runId: ctx.runId, callId: call.id, name: tool.name, ok: false, preview: "Declined" });
          return "The user declined this action. Do not retry it.";
        }
      }
      const out = await tool.run(args, ctx);
      this.emit({ type: "tool-end", runId: ctx.runId, callId: call.id, name: tool.name, ok: true, preview: out.slice(0, 280) });
      return out;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.emit({ type: "tool-end", runId: ctx.runId, callId: call.id, name: tool.name, ok: false, preview: message.slice(0, 280) });
      return `Error: ${message}`;
    }
  }

  private repairHistory() {
    const answered = new Set(this.history.filter((m) => m.role === "tool").map((m) => (m as { tool_call_id: string }).tool_call_id));
    const fixed: ChatCompletionMessageParam[] = [];
    for (const m of this.history) {
      fixed.push(m);
      if (m.role === "assistant" && m.tool_calls?.length) {
        for (const c of m.tool_calls) {
          if (!answered.has(c.id)) fixed.push({ role: "tool", tool_call_id: c.id, content: "Stopped before this ran." });
        }
      }
    }
    this.history = fixed;
  }
}

function safe(fn: () => string, fallback: string) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
