/**
 * The "AI brain": every free AI service Mugsy can talk to, and the switching logic.
 *
 * All of them speak the OpenAI chat-completions format, so one SDK covers them.
 * Each (service, model) pair has its OWN free allowance, so when one runs out —
 * or asks us to slow down — Mugsy simply moves to the next pair in the user's order:
 *
 *   Groq gpt-oss-120b → Groq gpt-oss-20b → Groq llama-3.3-70b → Mistral → Gemini → Ollama
 *
 * Short per-minute limits are waited out; daily limits put that model on ice until it resets.
 */
import OpenAI, { APIError } from "openai";
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import type { BrainTestResult, ProviderId, SecretName, Settings } from "../../shared/types";
import { getSettings } from "../services/settings";
import { getSecret, hasSecret } from "../services/vault";

interface ProviderDef {
  id: ProviderId;
  name: string;
  baseURL: () => string;
  secret?: SecretName;
  /** models to try, best first, given what the service says it has (if we could ask) */
  models: (available: string[] | null, s: Settings) => string[];
  /** extra request fields; may be dropped automatically if the service rejects them */
  extras: (model: string, s: Settings) => Record<string, unknown>;
}

// Developers can point each service at a local mock, e.g.
//   MUGSY_GROQ_BASE_URL=http://127.0.0.1:8788/v1 GROQ_API_KEY=test   (also MUGSY_MISTRAL_/MUGSY_GEMINI_ + MISTRAL_/GEMINI_API_KEY)
const GROQ_URL = process.env.MUGSY_GROQ_BASE_URL || "https://api.groq.com/openai/v1";

const keep = (wanted: string[], available: string[] | null) => (available ? wanted.filter((m) => available.includes(m)) : wanted);

export const PROVIDERS: Record<ProviderId, ProviderDef> = {
  groq: {
    id: "groq",
    name: "Groq",
    baseURL: () => GROQ_URL,
    secret: "groqKey",
    models: (available, s) => {
      const wanted = [s.model, "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"];
      // newer Qwen models on Groq also handle tools well and have their own allowance
      const qwen = (available ?? []).filter((m) => /qwen/i.test(m)).sort().reverse();
      const list = [...new Set([...keep(wanted, available), ...qwen])];
      return list.length ? list : wanted;
    },
    extras: (model, s) => (/gpt-oss/.test(model) ? { reasoning_effort: s.tokenSaver ? "low" : "medium" } : {}),
  },
  mistral: {
    id: "mistral",
    name: "Mistral",
    baseURL: () => process.env.MUGSY_MISTRAL_BASE_URL || "https://api.mistral.ai/v1",
    secret: "mistralKey",
    models: (available) => {
      const wanted = ["mistral-medium-latest", "mistral-small-latest", "mistral-large-latest"];
      const list = keep(wanted, available);
      return list.length ? list : wanted;
    },
    extras: () => ({}),
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseURL: () => process.env.MUGSY_GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/",
    secret: "geminiKey",
    models: (available) => {
      const fallback = ["gemini-flash-lite-latest", "gemini-flash-latest"];
      if (!available) return fallback;
      const usable = available
        .map((m) => m.replace(/^models\//, ""))
        .filter((m) => /^gemini-[\d.]+-flash/.test(m) && !/image|tts|live|audio|embed|exp|thinking|preview/.test(m));
      const version = (m: string) => Number(m.match(/gemini-([\d.]+)/)?.[1] ?? 0);
      // Flash-Lite first: on the free plan it gets far more requests per day than Flash
      usable.sort((a, b) => Number(/lite/.test(b)) - Number(/lite/.test(a)) || version(b) - version(a));
      return usable.length ? usable.slice(0, 4) : fallback;
    },
    extras: () => ({ reasoning_effort: "low" }),
  },
  ollama: {
    id: "ollama",
    name: "Ollama (this computer)",
    baseURL: () => getSettings().ollamaUrl || "http://localhost:11434/v1",
    models: (available, s) => (s.ollamaModel ? [s.ollamaModel] : (available ?? []).slice(0, 1)),
    extras: () => ({}),
  },
};

const devKey = (id: ProviderId) => process.env[`${id.toUpperCase()}_API_KEY`] || null;

export const providerReady = (id: ProviderId, s: Settings = getSettings()) =>
  id === "ollama" ? s.useOllama : Boolean(hasSecret(PROVIDERS[id].secret!) || devKey(id));

async function keyFor(id: ProviderId): Promise<string | null> {
  if (id === "ollama") return "ollama";
  return (await getSecret(PROVIDERS[id].secret!)) ?? devKey(id);
}

const clientOf = (id: ProviderId, key: string) =>
  // no SDK retries: we handle rate limits and hiccups ourselves (switch, or wait briefly)
  new OpenAI({ apiKey: key, baseURL: PROVIDERS[id].baseURL(), maxRetries: 0, timeout: 120_000 });

/* ----------------------------- model lists ----------------------------- */

const modelCache = new Map<ProviderId, { at: number; ids: string[] | null }>();

async function availableModels(id: ProviderId, client: OpenAI): Promise<string[] | null> {
  const hit = modelCache.get(id);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.ids;
  let ids: string[] | null = null;
  try {
    const list = await client.models.list();
    ids = list.data.map((m) => m.id);
  } catch {
    ids = null; // couldn't ask — fall back to our defaults
  }
  modelCache.set(id, { at: Date.now(), ids });
  return ids;
}

/* ------------------------------ testing -------------------------------- */

export async function testProvider(id: ProviderId, candidateKey?: string): Promise<BrainTestResult> {
  const def = PROVIDERS[id];
  const key = candidateKey?.trim() || (await keyFor(id));
  if (!key) return { ok: false, message: `Paste a ${def.name} API key first.` };
  try {
    const client = clientOf(id, key);
    const list = await client.models.list();
    const ids = list.data.map((m) => m.id.replace(/^models\//, ""));
    modelCache.set(id, { at: Date.now(), ids: list.data.map((m) => m.id) });
    const chat = ids.filter((m) => !/whisper|tts|guard|playai|embed|moderation|ocr|image|audio|transcribe/i.test(m)).sort();
    if (id === "ollama" && !chat.length) return { ok: false, message: "Ollama is running but has no models yet. In a terminal run: ollama pull qwen3" };
    return { ok: true, message: `Connected to ${def.name} — ${chat.length} model${chat.length === 1 ? "" : "s"} available.`, models: chat };
  } catch (e) {
    return { ok: false, message: explain(e, def.name) };
  }
}

/* --------------------------- cool-downs -------------------------------- */

/** "provider:model" (or "provider:*") → epoch ms when it can be tried again */
const coolUntil = new Map<string, { until: number; why: string }>();
const slot = (p: ProviderId, m: string) => `${p}:${m}`;

function coolingFor(p: ProviderId, m: string) {
  const now = Date.now();
  for (const k of [slot(p, m), slot(p, "*")]) {
    const c = coolUntil.get(k);
    if (c && c.until > now) return c;
  }
  return null;
}

const cool = (key: string, ms: number, why: string) => coolUntil.set(key, { until: Date.now() + ms, why });

/** "Please try again in 7m12.5s" / "in 1h2m" / retry-after header → ms */
function retryAfterMs(e: APIError): number | null {
  const h = Number(e.headers?.get?.("retry-after"));
  if (Number.isFinite(h) && h > 0) return h * 1000;
  const m = String(e.message).match(/try again in\s+((?:\d+h)?(?:\d+m(?!s))?(?:[\d.]+s)?(?:[\d.]+ms)?)/i);
  if (!m) return null;
  const t = m[1];
  const n = (re: RegExp) => Number(t.match(re)?.[1] ?? 0);
  const ms = n(/(\d+)h/) * 3600e3 + n(/(\d+)m(?!s)/) * 60e3 + n(/([\d.]+)s/) * 1e3 + n(/([\d.]+)ms/);
  return ms > 0 ? ms : null;
}

const isDaily = (e: APIError) =>
  /per day|\(TPD\)|\(RPD\)|daily|quota|exceeded your current|RESOURCE_EXHAUSTED|billing|credits/i.test(String(e.message));

export const humanTime = (ms: number) => {
  const min = Math.ceil(ms / 60000);
  if (min < 2) return `${Math.max(1, Math.ceil(ms / 1000))} seconds`;
  if (min < 90) return `${min} minutes`;
  return `about ${Math.round(min / 60)} hours`;
};

/* -------------------------- the switching call ------------------------- */

export class NoBrainError extends Error {}

/** per-minute pauses up to this long are waited out instead of switching to a weaker model */
const SHORT_WAIT = 15_000;

export interface BrainHooks {
  signal: AbortSignal;
  /** waiting out a short per-minute limit */
  onWait: (label: string) => void;
  /** moved to another service/model */
  onSwitch: (text: string) => void;
  /** remembers the last service/model used by this chat, so switches can be announced */
  state: { last: string | null };
}

export interface BrainResult {
  completion: ChatCompletion;
  provider: ProviderId;
  model: string;
}

/** Mistral only accepts 9-character letters/digits tool-call ids; normalise for everyone. */
function normaliseIds(messages: ChatCompletionMessageParam[]): ChatCompletionMessageParam[] {
  const map = new Map<string, string>();
  const fix = (id: string) => {
    let v = map.get(id);
    if (!v) {
      const alnum = id.replace(/[^a-zA-Z0-9]/g, "");
      v = (alnum.slice(-9) || "call").padStart(9, "0");
      while ([...map.values()].includes(v)) v = Math.random().toString(36).slice(2, 11).padEnd(9, "0");
      map.set(id, v);
    }
    return v;
  };
  return messages.map((m) => {
    if (m.role === "assistant" && m.tool_calls?.length) {
      const { content, ...rest } = m;
      return {
        ...rest,
        ...(typeof content === "string" && content.trim() ? { content } : {}),
        tool_calls: m.tool_calls.map((c) => ({ ...c, id: fix(c.id) })),
      };
    }
    if (m.role === "tool") return { ...m, tool_call_id: fix(m.tool_call_id) };
    return m;
  });
}

export async function think(
  req: { messages: ChatCompletionMessageParam[]; tools: ChatCompletionTool[]; maxTokens: number },
  hooks: BrainHooks,
): Promise<BrainResult> {
  const s = getSettings();
  const order = s.providerOrder.filter((p) => providerReady(p, s));
  if (!order.length) throw new NoBrainError("Connect a free AI in Settings first (Groq, Mistral, Gemini or Ollama).");

  // build the full list of (service, model) slots, best first
  const slots: { p: ProviderId; m: string; client: OpenAI }[] = [];
  for (const p of order) {
    const key = await keyFor(p);
    if (!key) continue;
    const client = clientOf(p, key);
    const models = PROVIDERS[p].models(await availableModels(p, client), s);
    for (const m of models) slots.push({ p, m, client });
  }
  if (!slots.length) throw new NoBrainError("None of your AI services has a model available. Check Settings → AI brain.");

  const dropped = new Set<string>(); // slots whose optional extras were rejected
  const messages = normaliseIds(req.messages);

  for (let attempt = 0; attempt < 40; attempt++) {
    if (hooks.signal.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError" });
    // the best slot that's free — but if a better one is only briefly paused (per-minute limit), wait for it
    const pick = slots.find((x) => {
      const c = coolingFor(x.p, x.m);
      return !c || c.until - Date.now() <= SHORT_WAIT;
    });
    const pause = pick ? (coolingFor(pick.p, pick.m)?.until ?? 0) - Date.now() : 0;
    if (pick && pause > 0) {
      hooks.onWait(`${PROVIDERS[pick.p].name} asked for a short breather — continuing in ${Math.ceil(pause / 1000)}s`);
      await sleep(pause + 150, hooks.signal);
      continue;
    }

    if (!pick) {
      // everything is cooling down: wait if it's short, otherwise explain when it comes back
      const soonest = Math.min(...slots.map((x) => coolingFor(x.p, x.m)?.until ?? Date.now()));
      const wait = soonest - Date.now();
      if (wait <= 75_000) {
        hooks.onWait(`Free AI limit reached for this minute — continuing in ${Math.ceil(wait / 1000)}s`);
        await sleep(wait + 250, hooks.signal);
        continue;
      }
      const others = (["groq", "mistral", "gemini"] as ProviderId[]).filter((p) => !providerReady(p, s)).map((p) => PROVIDERS[p].name);
      throw new NoBrainError(
        `Your free AI allowance is used up for now — it comes back in ${humanTime(wait)}.` +
          (others.length ? ` Add another free AI (${others.join(" or ")}) in Settings → AI brain and Mugsy will switch to it automatically.` : ""),
      );
    }

    const id = slot(pick.p, pick.m);
    if (hooks.state.last && hooks.state.last !== id) {
      const why = coolingFor(...(hooks.state.last.split(/:(.*)/s).slice(0, 2) as [ProviderId, string]))?.why;
      if (why) hooks.onSwitch(`${why} — switched to ${PROVIDERS[pick.p].name} ${pick.m.replace(/^.*\//, "")}.`);
    }

    const params: ChatCompletionCreateParamsNonStreaming = {
      model: pick.m,
      messages,
      tools: req.tools,
      tool_choice: "auto",
      temperature: 0.3,
      max_tokens: req.maxTokens,
      ...(dropped.has(id) ? {} : PROVIDERS[pick.p].extras(pick.m, s)),
    };

    try {
      const completion = await pick.client.chat.completions.create(params, { signal: hooks.signal });
      hooks.state.last = id;
      return { completion, provider: pick.p, model: pick.m };
    } catch (e) {
      if (hooks.signal.aborted) throw e;
      if (!(e instanceof APIError)) {
        // network trouble: try the next service, come back to this one shortly
        cool(id, 30_000, `Couldn't reach ${PROVIDERS[pick.p].name}`);
        hooks.state.last = id;
        continue;
      }
      const name = PROVIDERS[pick.p].name;
      const short = pick.m.replace(/^.*\//, "");
      const msg = String(e.message);

      if (e.status === 429) {
        const after = retryAfterMs(e);
        if (isDaily(e) || (after ?? 0) > 5 * 60_000) cool(id, Math.max(after ?? 0, 60 * 60_000), `${name} ${short} used up its free allowance for today`);
        else cool(id, Math.min(Math.max(after ?? 20_000, 2_000), 75_000), `${name} ${short} hit its per-minute limit`);
      } else if (e.status === 413 || /too large|context length|maximum context|reduce the length/i.test(msg)) {
        cool(id, 10 * 60_000, `This step was too big for ${name} ${short}'s free limit`);
      } else if (e.status === 400 && !dropped.has(id) && /reasoning|unrecognized|unsupported|unknown (field|parameter)|extra (inputs|fields)|not permitted|invalid.*param/i.test(msg)) {
        dropped.add(id); // retry the same model without the optional extras
        attempt--;
        continue;
      } else if (e.status === 400 && /tool_use_failed|failed to call a function|tool call/i.test(msg)) {
        throw e; // the agent loop nudges the model and tries again
      } else if (e.status === 401 || e.status === 403) {
        cool(slot(pick.p, "*"), 60 * 60_000, `${name} rejected the API key`);
      } else if (e.status === 404 || /model.*(not found|does not exist|decommissioned|deprecated)/i.test(msg)) {
        cool(id, 24 * 3600_000, `${name} doesn't offer ${short} any more`);
      } else if ((e.status ?? 0) >= 500) {
        cool(id, 30_000, `${name} is having trouble`);
      } else {
        throw e;
      }
      hooks.state.last = id;
    }
  }
  throw new NoBrainError("Couldn't get an answer from any of your AI services. Check Settings → AI brain.");
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(Object.assign(new Error("Stopped"), { name: "AbortError" }));
      },
      { once: true },
    );
  });
}

export function explain(e: unknown, name = "the AI service"): string {
  if (e instanceof NoBrainError) return e.message;
  if (e instanceof APIError) {
    if (e.status === 401 || e.status === 403) return `${name} rejected the API key. Double-check it in Settings → AI brain.`;
    if (e.status === 429) return `${name}'s free limit was reached. Mugsy will switch to another AI if you add one in Settings → AI brain.`;
    return `${name} error ${e.status ?? ""}: ${e.message}`;
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network|fetch failed|Connection error/i.test(msg)) return `Couldn't reach ${name} — check your internet connection${name.startsWith("Ollama") ? " and that Ollama is running" : ""}.`;
  return msg;
}
