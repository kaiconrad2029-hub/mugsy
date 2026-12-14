/**
 * "Paste any API key": works out which service a key belongs to, finds its
 * OpenAI-compatible address, lists its models and saves it.
 *
 * A key is only ever sent to the service it belongs to. When the key's shape
 * doesn't say which service it's from (plain "sk-…" keys are used by several),
 * the user picks from a short list — we never "try it everywhere".
 */
import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import type { ApiKeyEntry, BrainTestResult, KeyServiceGuess, Settings } from "../../shared/types";
import { getSettings, updateSettings } from "../services/settings";
import { setSecret } from "../services/vault";

export interface KnownService extends KeyServiceGuess {
  /** key shapes that belong only to this service */
  prefix?: RegExp;
  /** models to prefer when picking automatically (first match wins) */
  prefer?: RegExp[];
}

export const SERVICES: KnownService[] = [
  { service: "anthropic", label: "Anthropic (Claude)", baseURL: "https://api.anthropic.com/v1/", prefix: /^sk-ant-/, prefer: [/sonnet/, /haiku/, /opus/] },
  { service: "openrouter", label: "OpenRouter", baseURL: "https://openrouter.ai/api/v1", prefix: /^sk-or-/, prefer: [/:free$/] },
  { service: "openai", label: "OpenAI", baseURL: "https://api.openai.com/v1", prefix: /^sk-(proj|svcacct|admin)-/, prefer: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/, /^o\d-mini/] },
  { service: "groq", label: "Groq", baseURL: "https://api.groq.com/openai/v1", prefix: /^gsk_/, prefer: [/gpt-oss-120b/, /gpt-oss-20b/, /llama-3\.3-70b/] },
  { service: "gemini", label: "Google Gemini", baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", prefix: /^AIza/, prefer: [/flash-lite-latest/, /flash-latest/, /flash/] },
  { service: "xai", label: "xAI (Grok)", baseURL: "https://api.x.ai/v1", prefix: /^xai-/, prefer: [/grok-.*fast/, /grok/] },
  { service: "perplexity", label: "Perplexity", baseURL: "https://api.perplexity.ai", prefix: /^pplx-/, prefer: [/sonar/] },
  { service: "huggingface", label: "Hugging Face", baseURL: "https://router.huggingface.co/v1", prefix: /^hf_/ },
  { service: "github", label: "GitHub Models", baseURL: "https://models.github.ai/inference", prefix: /^(ghp_|gho_|github_pat_)/, prefer: [/gpt-[\d.]+-mini/] },
  { service: "nvidia", label: "NVIDIA", baseURL: "https://integrate.api.nvidia.com/v1", prefix: /^nvapi-/ },
  { service: "cerebras", label: "Cerebras", baseURL: "https://api.cerebras.ai/v1", prefix: /^csk-/, prefer: [/gpt-oss-120b/] },
  { service: "fireworks", label: "Fireworks", baseURL: "https://api.fireworks.ai/inference/v1", prefix: /^fw_/ },
  { service: "together", label: "Together AI", baseURL: "https://api.together.xyz/v1", prefix: /^tgp_/ },
  // these use plain "sk-…" keys (or no prefix), so the user has to say which one it is
  { service: "deepseek", label: "DeepSeek", baseURL: "https://api.deepseek.com/v1", prefer: [/deepseek-chat/] },
  { service: "moonshot", label: "Moonshot (Kimi)", baseURL: "https://api.moonshot.ai/v1", prefer: [/kimi-k\d/, /kimi/] },
  { service: "dashscope", label: "Alibaba (Qwen)", baseURL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", prefer: [/qwen.*plus/, /qwen.*max/] },
  { service: "mistral", label: "Mistral", baseURL: "https://api.mistral.ai/v1", prefer: [/mistral-medium-latest/, /mistral-small-latest/] },
  { service: "zai", label: "Z.ai (GLM)", baseURL: "https://api.z.ai/api/paas/v4", prefer: [/glm-[\d.]+$/, /glm/] },
  { service: "minimax", label: "MiniMax", baseURL: "https://api.minimax.io/v1" },
  { service: "siliconflow", label: "SiliconFlow", baseURL: "https://api.siliconflow.com/v1" },
  { service: "sambanova", label: "SambaNova", baseURL: "https://api.sambanova.ai/v1" },
  { service: "cohere", label: "Cohere", baseURL: "https://api.cohere.ai/compatibility/v1", prefer: [/command-a/] },
  { service: "venice", label: "Venice", baseURL: "https://api.venice.ai/api/v1" },
];

/** Which services could this key be from? One answer = we're sure. */
export function guessService(key: string): { sure: KeyServiceGuess | null; options: KeyServiceGuess[] } {
  const k = key.trim();
  const strip = ({ service, label, baseURL }: KnownService): KeyServiceGuess => ({ service, label, baseURL });
  const exact = SERVICES.filter((s) => s.prefix?.test(k));
  if (exact.length === 1) return { sure: strip(exact[0]), options: [] };
  // plain "sk-" keys: OpenAI's older keys and many others
  const ambiguous = SERVICES.filter((s) => !s.prefix || s.service === "openai");
  // put the likeliest first
  const likely = /^sk-/.test(k)
    ? ["openai", "deepseek", "moonshot", "dashscope", "siliconflow", "minimax", "venice"]
    : /^[A-Za-z0-9]{32}$/.test(k)
      ? ["mistral", "cohere", "sambanova"]
      : /\.[A-Za-z0-9]{10,}$/.test(k)
        ? ["zai"]
        : [];
  ambiguous.sort((a, b) => rank(a.service) - rank(b.service));
  function rank(s: string) {
    const i = likely.indexOf(s);
    return i < 0 ? 99 : i;
  }
  return { sure: null, options: ambiguous.map(strip) };
}

const cleanURL = (u: string) => {
  const url = u.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) throw new Error("The address must start with https:// (or http:// for something on your own computer).");
  if (/^http:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url))
    throw new Error("Use https:// for services on the internet — http:// only for something running on this computer.");
  return url;
};

export function pickModel(service: string, ids: string[]): string {
  const prefer = SERVICES.find((s) => s.service === service)?.prefer ?? [];
  const chat = ids.filter((m) => !/embed|whisper|tts|audio|image|vision-only|moderation|rerank|transcribe|dall-e|ocr|guard/i.test(m));
  for (const re of prefer) {
    const hit = chat.find((m) => re.test(m));
    if (hit) return hit;
  }
  return chat[0] ?? "";
}

/** Check a key against one service and list its models (nothing is saved). */
export async function testKey(key: string, baseURL: string, service = "custom"): Promise<BrainTestResult & { suggested?: string }> {
  try {
    const client = new OpenAI({ apiKey: key.trim(), baseURL: cleanURL(baseURL), maxRetries: 0, timeout: 20_000 });
    const list = await client.models.list();
    const ids = list.data.map((m) => m.id.replace(/^models\//, "")).sort();
    return { ok: true, message: `Key works — ${ids.length} model${ids.length === 1 ? "" : "s"} available.`, models: ids, suggested: pickModel(service, ids) };
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 403) return { ok: false, message: "That service didn't accept the key. Check you copied all of it, or pick a different service." };
    if (status === 404) return { ok: true, message: "The key looks fine, but this service doesn't list its models — type the model name below.", models: [] };
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: /fetch failed|ENOTFOUND|ECONN/i.test(msg) ? "Couldn't reach that address. Check it and your internet connection." : msg };
  }
}

export async function addKey(input: { key: string; service: string; label: string; baseURL: string; model: string }): Promise<Settings> {
  const s = getSettings();
  const id = randomUUID().slice(0, 8);
  const entry: ApiKeyEntry = {
    id,
    label: input.label.trim().slice(0, 40) || "My AI",
    service: input.service || "custom",
    baseURL: cleanURL(input.baseURL),
    model: input.model.trim(),
  };
  await setSecret(`apiKey:${id}`, input.key.trim());
  return updateSettings({ apiKeys: [...s.apiKeys, entry], providerOrder: [...s.providerOrder, `key:${id}`] });
}

export async function updateKey(id: string, patch: Partial<Pick<ApiKeyEntry, "label" | "model">>): Promise<Settings> {
  const s = getSettings();
  return updateSettings({ apiKeys: s.apiKeys.map((k) => (k.id === id ? { ...k, ...patch } : k)) });
}

export async function removeKey(id: string): Promise<Settings> {
  const s = getSettings();
  await setSecret(`apiKey:${id}`, "");
  return updateSettings({ apiKeys: s.apiKeys.filter((k) => k.id !== id), providerOrder: s.providerOrder.filter((p) => p !== `key:${id}`) });
}
