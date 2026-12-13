/**
 * The Mugsy agent loop: Groq (OpenAI-compatible) + tool calling.
 *
 *   user message → model → tool calls → permission check → run tools →
 *   results back to model → … until the model answers without tools,
 *   the user presses Stop, or Max Steps is reached.
 *
 * One Agent per chat. `Workers` runs several chats at the same time
 * (up to Settings → "Helpers working at once"); extra tasks wait in a queue.
 */
import { randomUUID } from "node:crypto";
import { powerSaveBlocker } from "electron";
import OpenAI, { APIError } from "openai";
import type { ChatCompletionMessageFunctionToolCall, ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { ChatItem, GroqTestResult, TaskStep } from "../../shared/types";
import type { ChatHub, ChatSession } from "../services/chats";
import { getSettings, helperById } from "../services/settings";
import { getSecret } from "../services/vault";
import { browsers } from "../services/webview";
import { systemPrompt } from "./prompt";
import { toOpenAiTools, toolsFor } from "./tools";
import type { RiskLevel, ToolContext, ToolDef } from "./types";

// MUGSY_GROQ_BASE_URL lets developers point Mugsy at a local OpenAI-compatible mock for testing.
export const GROQ_BASE_URL = process.env.MUGSY_GROQ_BASE_URL || "https://api.groq.com/openai/v1";

export async function groqClient(apiKey?: string) {
  // GROQ_API_KEY env var is a developer fallback; normal users paste their key in Settings.
  const key = apiKey ?? (await getSecret("groqKey")) ?? process.env.GROQ_API_KEY;
  if (!key) throw new Error("Add your free Groq API key in Settings first (console.groq.com → API Keys).");
  return new OpenAI({ apiKey: key, baseURL: GROQ_BASE_URL, maxRetries: 4, timeout: 90_000 });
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
      return `Groq's free-tier rate limit was hit${wait ? ` — try again in ~${wait}s` : ""}. Fewer helpers at once, Token Saver and a lower Max Steps all help.`;
    }
    if (e.status === 413) return "That request was too large for the model. Turn on Token Saver or start a new chat.";
    return `Groq error ${e.status ?? ""}: ${e.message}`;
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network|fetch failed/i.test(msg)) return "Couldn't reach Groq — check your internet connection.";
  return msg;
}

const uid = () => randomUUID().slice(0, 12);

/* -------------------------------------------------------------------------- */

export class Agent {
  private controller: AbortController | null = null;

  constructor(private session: ChatSession) {}

  get busy() {
    return this.controller !== null;
  }

  stop() {
    this.controller?.abort();
    this.session.declineAll();
  }

  /** Trim old tool output so long sessions stay inside free-tier token limits. */
  private compact(tokenSaver: boolean): ChatCompletionMessageParam[] {
    const keepFull = tokenSaver ? 4 : 10;
    const cap = tokenSaver ? 400 : 1500;
    let toolSeen = 0;
    const out = [...this.session.history];
    for (let i = out.length - 1; i >= 0; i--) {
      const m = out[i];
      if (m.role !== "tool") continue;
      toolSeen++;
      if (toolSeen > keepFull && typeof m.content === "string" && m.content.length > cap) {
        out[i] = { ...m, content: m.content.slice(0, cap) + "\n…[older result trimmed to save tokens]" };
      }
    }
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
    if (this.busy) throw new Error("This helper is already working on something in this chat.");
    const session = this.session;
    const settings = getSettings();
    const helper = helperById(session.meta.helperId, settings);
    const tools = toolsFor(helper.specialty, settings.tokenSaver);
    const byName = new Map<string, ToolDef>(tools.map((t) => [t.name, t]));
    const openAiTools = toOpenAiTools(tools);

    this.controller = new AbortController();
    const signal = this.controller.signal;
    const usage = { prompt: 0, completion: 0 };
    let reason: "done" | "stopped" | "max-steps" | "error" = "max-steps";

    session.history.push({ role: "user", content: userText });
    const task: Extract<ChatItem, { kind: "task" }> = { id: uid(), kind: "task", at: Date.now(), steps: [], running: true };
    session.upsertItem({ ...task });
    const updateTask = (patch: Partial<typeof task>) => {
      Object.assign(task, patch);
      session.upsertItem({ ...task, steps: [...task.steps] });
    };

    const ctx: ToolContext = {
      chatId: session.id,
      settings,
      signal,
      browser: () => browsers.tab(session.id),
      ask: (k, t, d, a) => session.ask(k, t, d, a),
      plan: (op) => session.addPlan(op),
      fileChanged: (c) => session.addFile({ ...c, at: Date.now() }),
    };

    try {
      const client = await groqClient();
      let malformed = 0;

      for (let step = 1; step <= settings.maxSteps; step++) {
        if (signal.aborted) {
          reason = "stopped";
          break;
        }
        session.setRun({ phase: "thinking", step, maxSteps: settings.maxSteps });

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
            session.history.push({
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
        const calls = (msg.tool_calls ?? []).filter((c): c is ChatCompletionMessageFunctionToolCall => c.type === "function");

        session.history.push({ role: "assistant", content: msg.content ?? "", ...(calls.length ? { tool_calls: calls } : {}) });
        if (msg.content?.trim()) session.upsertItem({ id: uid(), kind: "assistant", text: msg.content.trim(), at: Date.now() });

        if (!calls.length) {
          reason = "done";
          break;
        }

        for (const call of calls) {
          if (signal.aborted) {
            session.history.push({ role: "tool", tool_call_id: call.id, content: "Stopped by the user." });
            continue;
          }
          const result = await this.runTool(call, byName, ctx, step, settings.maxSteps, task, updateTask);
          const limit = settings.tokenSaver ? 6000 : 16000;
          session.history.push({
            role: "tool",
            tool_call_id: call.id,
            content: result.length > limit ? result.slice(0, limit) + "\n…[truncated]" : result,
          });
        }
      }

      if (signal.aborted) reason = "stopped";
      if (reason === "max-steps") {
        session.upsertItem({
          id: uid(),
          kind: "assistant",
          text: `I've used all ${settings.maxSteps} steps for this task. Say "keep going" and I'll pick up where I left off, or raise Max Steps in Settings.`,
          at: Date.now(),
        });
      }
    } catch (e) {
      if (signal.aborted || (e instanceof Error && e.name === "AbortError")) {
        reason = "stopped";
      } else {
        reason = "error";
        session.upsertItem({ id: uid(), kind: "error", text: friendlyError(e), at: Date.now() });
      }
    } finally {
      this.controller = null;
      this.repairHistory();
      updateTask({ running: false, reason, usage });
      session.endRun(reason);
      session.activity(
        "info",
        reason === "done" ? "Finished a task" : reason === "error" ? "A task hit a snag" : reason === "stopped" ? "Task stopped" : "Paused at the step limit",
      );
    }
  }

  private async runTool(
    call: ChatCompletionMessageFunctionToolCall,
    byName: Map<string, ToolDef>,
    ctx: ToolContext,
    step: number,
    maxSteps: number,
    task: { steps: TaskStep[] },
    updateTask: (patch: { steps?: TaskStep[] }) => void,
  ): Promise<string> {
    const session = this.session;
    const tool = byName.get(call.function.name);
    if (!tool) return `Unknown tool "${call.function.name}". Available: ${[...byName.keys()].join(", ")}`;

    let args: Record<string, unknown>;
    try {
      args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
    } catch {
      return `Invalid JSON arguments for ${tool.name}. Try again with valid JSON.`;
    }

    const summary = safe(() => tool.summary(args), tool.name);
    session.setRun({ phase: "working", step, maxSteps, label: summary, tool: tool.name });
    updateTask({ steps: [...task.steps, { callId: call.id, name: tool.name, summary }] });
    session.activity("tool", summary, tool.name);
    const finish = (ok: boolean, preview: string) => {
      updateTask({ steps: task.steps.map((s) => (s.callId === call.id ? { ...s, ok, preview: preview.slice(0, 280) } : s)) });
      session.activity(ok ? "ok" : "fail", ok ? `Done: ${summary}` : `Didn't work: ${summary}`, preview.slice(0, 200));
    };

    try {
      const risk = await tool.risk(args, ctx);
      if (this.needsApproval(risk.level)) {
        session.setRun({ phase: "waiting", step, maxSteps, label: "Waiting for your OK", tool: tool.name });
        const approved = await session.ask(
          risk.level === "high" ? "high-risk" : "step",
          risk.level === "high" ? `Allow: ${summary}?` : `OK to continue? ${summary}`,
          risk.reason ?? summary,
          risk.level === "high" ? "Yes, do it" : "Allow",
        );
        session.setRun({ phase: "working", step, maxSteps, label: summary, tool: tool.name });
        if (!approved) {
          finish(false, "Declined");
          return "The user declined this action. Do not retry it.";
        }
      }
      const out = await tool.run(args, ctx);
      finish(true, out);
      return out;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      finish(false, message);
      return `Error: ${message}`;
    }
  }

  private repairHistory() {
    const h = this.session.history;
    const answered = new Set(h.filter((m) => m.role === "tool").map((m) => (m as { tool_call_id: string }).tool_call_id));
    const fixed: ChatCompletionMessageParam[] = [];
    for (const m of h) {
      fixed.push(m);
      if (m.role === "assistant" && m.tool_calls?.length) {
        for (const c of m.tool_calls) if (!answered.has(c.id)) fixed.push({ role: "tool", tool_call_id: c.id, content: "Stopped before this ran." });
      }
    }
    this.session.history = fixed;
  }
}

function safe(fn: () => string, fallback: string) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/* -------------------------------------------------------------------------- */
/* Several helpers at once                                                     */
/* -------------------------------------------------------------------------- */

export class Workers {
  private agents = new Map<string, Agent>();
  private running = new Set<string>();
  private queue: { chatId: string; text: string }[] = [];
  private blocker: number | null = null;

  constructor(private hub: ChatHub) {}

  get activeCount() {
    return this.running.size + this.queue.length;
  }

  private agent(chatId: string) {
    let a = this.agents.get(chatId);
    if (!a) {
      const s = this.hub.get(chatId);
      if (!s) throw new Error("That chat no longer exists.");
      a = new Agent(s);
      this.agents.set(chatId, a);
    }
    return a;
  }

  isBusy(chatId: string) {
    return this.running.has(chatId) || this.queue.some((q) => q.chatId === chatId);
  }

  start(chatId: string, text: string) {
    const s = this.hub.get(chatId);
    if (!s) throw new Error("That chat no longer exists.");
    if (this.isBusy(chatId)) throw new Error("This helper is still working in this chat — press Stop first or open a new chat.");
    s.addUser(text);
    if (this.running.size >= getSettings().maxParallel) {
      this.queue.push({ chatId, text });
      s.setRun({ phase: "queued", step: 0, maxSteps: 0, label: "Waiting for a free helper slot" });
      return;
    }
    void this.go(chatId, text);
  }

  private async go(chatId: string, text: string) {
    this.running.add(chatId);
    this.updateBlocker();
    try {
      await this.agent(chatId).run(text);
    } catch (e) {
      this.hub.get(chatId)?.upsertItem({ id: uid(), kind: "error", text: e instanceof Error ? e.message : String(e), at: Date.now() });
    } finally {
      this.running.delete(chatId);
      this.next();
      this.updateBlocker();
    }
  }

  private next() {
    while (this.running.size < getSettings().maxParallel && this.queue.length) {
      const job = this.queue.shift()!;
      if (this.hub.get(job.chatId)) void this.go(job.chatId, job.text);
    }
  }

  stop(chatId: string) {
    const qi = this.queue.findIndex((q) => q.chatId === chatId);
    if (qi >= 0) {
      this.queue.splice(qi, 1);
      const s = this.hub.get(chatId);
      s?.setRun({ phase: "idle", step: 0, maxSteps: 0 });
      s?.note("Cancelled before it started.");
      return;
    }
    this.agents.get(chatId)?.stop();
  }

  stopAll() {
    this.queue = [];
    for (const a of this.agents.values()) a.stop();
  }

  forget(chatId: string) {
    this.stop(chatId);
    this.agents.delete(chatId);
  }

  /** keep the computer from suspending Mugsy while helpers are working */
  private updateBlocker() {
    const busy = this.running.size > 0;
    if (busy && this.blocker === null) this.blocker = powerSaveBlocker.start("prevent-app-suspension");
    if (!busy && this.blocker !== null) {
      powerSaveBlocker.stop(this.blocker);
      this.blocker = null;
    }
  }
}
