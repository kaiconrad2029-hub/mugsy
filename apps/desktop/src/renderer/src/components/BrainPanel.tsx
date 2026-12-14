import { IconBean, IconCheck, IconChevron, IconX } from "@mugsy/brand";
import type { BrainTestResult, SecretName, Settings } from "@shared/types";
import { useState, type ReactNode } from "react";
import { useStore } from "../lib/store";
import { AiAppsSection } from "./AiAppsSection";
import { ApiKeysSection } from "./ApiKeysSection";
import { Field, Notice, Panel, Toggle } from "./ui";

type FreeId = "groq" | "mistral" | "gemini" | "ollama";

interface Meta {
  name: string;
  blurb: string;
  steps: string;
  keyUrl: string;
  keyLabel: string;
  secret?: SecretName;
  placeholder?: string;
}

const FREE: Record<FreeId, Meta> = {
  groq: {
    name: "Groq",
    blurb: "Very fast and free. Each model has its own small daily allowance — Muggo uses Groq's models one after another.",
    steps: "Sign in at console.groq.com → API Keys → Create API Key, then paste it here.",
    keyUrl: "https://console.groq.com/keys",
    keyLabel: "Get a free Groq key",
    secret: "groqKey",
    placeholder: "gsk_…",
  },
  mistral: {
    name: "Mistral",
    blurb: "The biggest free allowance by far. On the free plan, Mistral may use your requests to improve its models.",
    steps: "Sign up at console.mistral.ai, choose the free “Experiment” plan (it may ask to verify a phone number), then API Keys → Create new key.",
    keyUrl: "https://console.mistral.ai/api-keys",
    keyLabel: "Get a free Mistral key",
    secret: "mistralKey",
    placeholder: "Paste your Mistral key",
  },
  gemini: {
    name: "Google Gemini",
    blurb: "Free key from Google AI Studio. Smaller daily limits, but a handy backup. School Google accounts often can't use AI Studio.",
    steps: "Open Google AI Studio → Get API key → Create API key, then paste it here.",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyLabel: "Get a free Gemini key",
    secret: "geminiKey",
    placeholder: "AIza…",
  },
  ollama: {
    name: "Ollama (on this computer)",
    blurb: "Runs the AI on your own computer: no limits and fully private, but it needs a fast computer with plenty of memory, and small models make more mistakes.",
    steps: "Install Ollama, then in a terminal run:  ollama pull qwen3  — and click Test below.",
    keyUrl: "https://ollama.com/download",
    keyLabel: "Download Ollama",
  },
};

/** Settings → AI brain */
export function BrainPanel() {
  const settings = useStore((s) => s.settings);
  if (!settings) return null;
  const connected = settings.providerOrder.filter((p) => settings.providerKeys[p]);

  return (
    <Panel
      title="AI brain"
      subtitle="Connect as many AIs as you like — your ChatGPT plan, AI apps like Claude, Antigravity, Copilot or Kimi, or any API key. When one runs out, Muggo hands the task to the next one."
      icon={<IconBean size={30} />}
      actions={<span className={connected.length ? "mg-badge-live" : "mg-badge"}>{connected.length ? `${connected.length} connected` : "None yet"}</span>}
    >
      <OrderList />

      <Section title="Use your ChatGPT plan" hint="Official “Sign in with ChatGPT” — for ChatGPT Plus and Pro.">
        <ChatGptCard />
      </Section>

      <Section title="AI apps" hint="Run an AI company's own app inside Muggo and sign in with your account — no API key needed.">
        <AiAppsSection />
      </Section>

      <Section title="Paste any API key" hint="From any AI service. Muggo works out which one it is.">
        <ApiKeysSection />
      </Section>

      <Section title="Free AI keys" hint="No account with a paid AI? These are free.">
        <ul className="space-y-2.5">
          {(Object.keys(FREE) as FreeId[]).map((id) => (
            <FreeRow key={id} id={id} />
          ))}
        </ul>
      </Section>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer font-bold text-ink-soft">Why can't I just sign in with Claude or Antigravity like ChatGPT?</summary>
        <p className="mt-2 text-ink-soft">
          Anthropic and Google don't let other apps reuse a Claude or Antigravity sign-in — people who did that had their access suspended. What they do allow is running
          their own official app from another program, so that's how Muggo does it: add “Claude Agent” or “Google Antigravity” under AI apps and sign in there. Anthropic
          counts Claude used this way separately from your Claude plan.
        </p>
      </details>
    </Panel>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">{title}</h3>
      <p className="mb-2.5 mt-0.5 text-sm text-ink-soft">{hint}</p>
      {children}
    </section>
  );
}

/** Everything connected, in the order Muggo tries it. */
function OrderList() {
  const settings = useStore((s) => s.settings)!;
  const setSettings = useStore((s) => s.setSettings);
  const order = settings.providerOrder.filter((p) => settings.providerKeys[p]);
  if (!order.length)
    return (
      <Notice tone="warn">
        Nothing connected yet. The quickest free start: grab a Groq or Mistral key below. Have ChatGPT Plus, or an app like Claude, Copilot or Kimi? Connect that instead.
      </Notice>
    );

  const move = async (id: string, dir: -1 | 1) => {
    const list = order.slice();
    const i = list.indexOf(id as never);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    // keep not-connected entries after the connected ones
    const rest = settings.providerOrder.filter((p) => !settings.providerKeys[p]);
    setSettings(await window.mugsy.settings.update({ providerOrder: [...list, ...rest] as Settings["providerOrder"] }));
  };
  const remove = async (id: string) => {
    if (id.startsWith("app:")) setSettings(await window.mugsy.apps.enable(id.slice(4), false));
    else if (id.startsWith("key:")) setSettings(await window.mugsy.keys.remove(id.slice(4)));
  };

  return (
    <div>
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">Your AI, in the order Muggo uses it</h3>
      <ol className="mt-2 space-y-1.5">
        {order.map((id, i) => (
          <li key={id} className="flex items-center gap-3 rounded-2xl border-[2.5px] border-outline bg-card px-3 py-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-[2.5px] border-outline bg-accent text-xs font-black text-on-accent">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold">{settings.providerNames[id] ?? id}</span>
              <span className="text-xs text-ink-soft">
                {id === "chatgpt" ? "ChatGPT plan" : id.startsWith("app:") ? "AI app on this computer" : id.startsWith("key:") ? "API key" : "Free key"}
                {i === 0 ? " · used first" : ""}
              </span>
            </span>
            <span className="flex">
              <button className="mg-btn-ghost px-1.5" title="Use earlier" disabled={i === 0} onClick={() => move(id, -1)}>
                <IconChevron size={13} className="-rotate-90" />
              </button>
              <button className="mg-btn-ghost px-1.5" title="Use later" disabled={i === order.length - 1} onClick={() => move(id, 1)}>
                <IconChevron size={13} className="rotate-90" />
              </button>
              {id.startsWith("app:") || id.startsWith("key:") ? (
                <button className="mg-btn-ghost px-1.5" title="Remove" onClick={() => remove(id)}>
                  <IconX size={12} />
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Expandable({
  title,
  sub,
  on,
  open,
  onToggle,
  children,
}: {
  title: string;
  sub: string;
  on: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-2xl border-[2.5px] transition ${on ? "border-outline bg-card" : "border-outline/30 bg-sunken"}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-3 text-left">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-[2.5px] border-outline ${on ? "bg-accent text-on-accent" : "bg-tile"}`}>
          {on ? <IconCheck size={16} /> : <IconBean size={16} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold">{title}</span>
          <span className="block truncate text-xs text-ink-soft">{sub}</span>
        </span>
        <span className={on ? "mg-badge-live" : "mg-badge"}>{on ? "Connected" : "Off"}</span>
        <IconChevron size={16} className={`transition ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? <div className="border-t-2 border-line px-4 pb-4 pt-3">{children}</div> : null}
    </div>
  );
}

/** Use your ChatGPT plan — OpenAI's official Sign in with ChatGPT for open-source apps. */
function ChatGptCard() {
  const settings = useStore((s) => s.settings)!;
  const setSettings = useStore((s) => s.setSettings);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [models, setModels] = useState<string[] | null>(null);
  const st = settings.chatgpt;
  const ready = Boolean(settings.providerKeys.chatgpt);
  const patch = async (p: Partial<Settings>) => setSettings(await window.mugsy.settings.update(p));

  const connect = async (askConsent = false) => {
    setBusy(true);
    setMsg(null);
    const r = await window.mugsy.chatgpt.signIn(askConsent);
    setSettings(r.settings);
    setMsg({ ok: r.ok, message: r.message });
    setBusy(false);
  };
  const loadModels = async () => {
    const t = await window.mugsy.brain.test("chatgpt");
    if (t.ok && t.models) setModels(t.models);
    else setMsg(t);
  };

  return (
    <Expandable
      title="ChatGPT plan"
      sub={ready ? `Signed in as ${st.email ?? "your ChatGPT account"}` : st.connected ? "Signed in — plan usage not allowed yet" : "Not connected"}
      on={ready}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <p className="text-sm text-ink-soft">
        Sign in with your ChatGPT account and Muggo uses your ChatGPT Plus or Pro plan. Usage counts toward your plan, and you can see or limit it in ChatGPT's settings.
        Muggo never sees your password or your ChatGPT chats. (Free ChatGPT accounts can sign in but can't share their plan.)
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!st.connected || !st.planUsage ? (
          <>
            <button className="mg-btn-primary" disabled={busy} onClick={() => connect(st.connected && !st.planUsage)}>
              {busy ? "Waiting for your browser…" : "Continue with ChatGPT"}
            </button>
            {busy ? (
              <button className="mg-btn-ghost text-sm" onClick={() => window.mugsy.chatgpt.cancel()}>
                Cancel
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button className="mg-btn text-sm" onClick={() => window.mugsy.chatgpt.manageUsage()}>
              Manage usage
            </button>
            <button
              className="mg-btn-ghost text-sm"
              onClick={async () => {
                setSettings(await window.mugsy.chatgpt.signOut());
                setMsg({ ok: true, message: "Disconnected. You can also remove Muggo under ChatGPT → Settings → Security." });
              }}
            >
              Disconnect
            </button>
          </>
        )}
      </div>
      {busy ? <p className="mg-hint mt-2">Finish signing in in the browser window that just opened, then come back here.</p> : null}
      {ready ? (
        <div className="mt-4 max-w-sm">
          <Field label="Model" hint="Leave on Automatic unless you have a favourite.">
            <select
              className="mg-input"
              value={settings.chatgptModel}
              onFocus={() => (models ? undefined : void loadModels())}
              onChange={(e) => void patch({ chatgptModel: e.target.value })}
            >
              <option value="">Automatic</option>
              {[...new Set([...(settings.chatgptModel ? [settings.chatgptModel] : []), ...(models ?? [])])].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
        </div>
      ) : null}
      {msg ? (
        <div className="mt-3">
          <Notice tone={msg.ok ? "ok" : "warn"}>{msg.message}</Notice>
        </div>
      ) : null}
    </Expandable>
  );
}

function FreeRow({ id }: { id: FreeId }) {
  const settings = useStore((s) => s.settings)!;
  const setSettings = useStore((s) => s.setSettings);
  const meta = FREE[id];
  const connected = Boolean(settings.providerKeys[id]);
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BrainTestResult | null>(null);
  const patch = async (p: Partial<Settings>) => setSettings(await window.mugsy.settings.update(p));

  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const candidate = key.trim();
      const res = await window.mugsy.brain.test(id, candidate || undefined);
      setResult(res);
      if (res.ok && candidate && meta.secret) {
        setSettings(await window.mugsy.secrets.set(meta.secret, candidate));
        setKey("");
      }
      if (res.ok && id === "ollama") {
        const model = settings.ollamaModel && res.models?.includes(settings.ollamaModel) ? settings.ollamaModel : (res.models?.[0] ?? "");
        await patch({ useOllama: true, ollamaModel: model });
      }
    } catch (e) {
      setResult({ ok: false, message: e instanceof Error ? e.message : String(e) });
    }
    setBusy(false);
  };

  const remove = async () => {
    if (meta.secret) setSettings(await window.mugsy.secrets.set(meta.secret, ""));
    else await patch({ useOllama: false });
    setResult(null);
  };

  return (
    <li>
      <Expandable
        title={meta.name}
        sub={connected ? (id === "ollama" ? `Using ${settings.ollamaModel || "your first model"}` : "Connected") : "Not set up"}
        on={connected}
        open={open}
        onToggle={() => setOpen(!open)}
      >
        <p className="text-sm text-ink-soft">{meta.blurb}</p>
        <p className="mt-2 text-sm">{meta.steps}</p>
        <button className="mg-btn mt-3 text-sm" onClick={() => window.mugsy.os.openExternal(meta.keyUrl)}>
          {meta.keyLabel}
        </button>

        {meta.secret ? (
          <form
            className="mt-4 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void test();
            }}
          >
            <div className="flex-1">
              <Field label={connected ? "Replace key (optional)" : `${meta.name} API key`}>
                <input
                  className="mg-input font-mono text-sm"
                  type="password"
                  autoComplete="off"
                  placeholder={connected ? "••••••••••••  (saved)" : meta.placeholder}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
              </Field>
            </div>
            <button className="mg-btn-primary" type="submit" disabled={busy || (!key.trim() && !connected)}>
              {busy ? "Testing…" : key.trim() ? "Save & test" : "Test"}
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Field label="Ollama address">
                  <input
                    className="mg-input font-mono text-sm"
                    value={settings.ollamaUrl}
                    onChange={(e) => void patch({ ollamaUrl: e.target.value })}
                    placeholder="http://localhost:11434/v1"
                  />
                </Field>
              </div>
              <button className="mg-btn-primary" onClick={test} disabled={busy}>
                {busy ? "Testing…" : "Test & turn on"}
              </button>
            </div>
            {connected ? <Toggle label="Use Ollama" hint="Turn off to stop Muggo from using it." checked={settings.useOllama} onChange={(v) => void patch({ useOllama: v })} /> : null}
          </div>
        )}

        {id === "groq" && connected ? (
          <div className="mt-4 max-w-sm">
            <Field label="Start with this Groq model" hint="When it runs out, Muggo moves on to Groq's other models, then your next AI.">
              <select className="mg-input" value={settings.model} onChange={(e) => void patch({ model: e.target.value })}>
                {[...new Set([settings.model, "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile", ...(result?.models ?? [])])].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}

        {id === "ollama" && connected && result?.models?.length ? (
          <div className="mt-3 max-w-sm">
            <Field label="Model">
              <select className="mg-input" value={settings.ollamaModel} onChange={(e) => void patch({ ollamaModel: e.target.value })}>
                {result.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}

        {result ? (
          <div className="mt-3">
            <Notice tone={result.ok ? "ok" : "warn"}>{result.message}</Notice>
          </div>
        ) : null}

        {connected ? (
          <button className="mg-btn-ghost mt-3 text-sm" onClick={remove}>
            {meta.secret ? "Remove key" : "Turn off"}
          </button>
        ) : null}
      </Expandable>
    </li>
  );
}
