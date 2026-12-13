import { IconBean, IconCheck, IconChevron } from "@mugsy/brand";
import type {
  BrainTestResult,
  ProviderId,
  SecretName,
  Settings,
} from "@shared/types";
import { useState } from "react";
import { useStore } from "../lib/store";
import { Field, Notice, Panel, Toggle } from "./ui";

interface Meta {
  name: string;
  blurb: string;
  steps: string;
  keyUrl: string;
  keyLabel: string;
  secret?: SecretName;
  placeholder?: string;
}

const META: Record<Exclude<ProviderId, "chatgpt">, Meta> = {
  groq: {
    name: "Groq",
    blurb:
      "Very fast. Each model gets its own small daily allowance on the free plan — Mugsy uses Groq's models one after another.",
    steps:
      "Sign in at console.groq.com → API Keys → Create API Key, then paste it here.",
    keyUrl: "https://console.groq.com/keys",
    keyLabel: "Get a free Groq key",
    secret: "groqKey",
    placeholder: "gsk_…",
  },
  mistral: {
    name: "Mistral",
    blurb:
      "The biggest free allowance by far — enough for lots of tasks every day. On the free plan, Mistral may use your requests to improve its models.",
    steps:
      "Sign up at console.mistral.ai, choose the free “Experiment” plan (it may ask to verify a phone number), then API Keys → Create new key.",
    keyUrl: "https://console.mistral.ai/api-keys",
    keyLabel: "Get a free Mistral key",
    secret: "mistralKey",
    placeholder: "Paste your Mistral key",
  },
  gemini: {
    name: "Google Gemini",
    blurb:
      "Free key from Google AI Studio. Smaller daily limits, but a handy backup. School Google accounts often can't use AI Studio — use a personal one.",
    steps:
      "Open Google AI Studio → Get API key → Create API key, then paste it here.",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyLabel: "Get a free Gemini key",
    secret: "geminiKey",
    placeholder: "AIza…",
  },
  ollama: {
    name: "Ollama (on this computer)",
    blurb:
      "Runs the AI on your own computer: no limits and fully private, but it needs a fast computer with plenty of memory (16 GB or more), and small models make more mistakes.",
    steps:
      "Install Ollama, then in a terminal run:  ollama pull qwen3  — and click Test below.",
    keyUrl: "https://ollama.com/download",
    keyLabel: "Download Ollama",
  },
};

/** Settings → AI brain: every free AI service, in the order Mugsy tries them. */
export function BrainPanel() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [open, setOpen] = useState<ProviderId | null>(null);
  if (!settings) return null;

  const patch = async (p: Partial<Settings>) =>
    setSettings(await window.mugsy.settings.update(p));
  const ready = settings.providerOrder.filter((p) => settings.providerKeys[p]);
  const move = (id: ProviderId, dir: -1 | 1) => {
    const order = [...settings.providerOrder];
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    void patch({ providerOrder: order });
  };

  return (
    <Panel
      title="AI brain (free)"
      subtitle="Mugsy runs on free AI services. Connect one or more — when one runs out for the day, Mugsy switches to the next one automatically."
      icon={<IconBean size={30} />}
      actions={
        <span className={ready.length ? "mg-badge-live" : "mg-badge"}>
          {ready.length ? `${ready.length} connected` : "None yet"}
        </span>
      }
    >
      {ready.length === 1 ? (
        <div className="mb-4">
          <Notice>
            Tip: free plans run out fast on long tasks. Connecting a second
            service (Mistral has the biggest free allowance) lets Mugsy keep
            going when the first one is used up.
          </Notice>
        </div>
      ) : null}

      <ol className="space-y-2.5">
        {settings.providerOrder.map((id, i) => {
          const Row = id === "chatgpt" ? ChatGptRow : ProviderRow;
          return (
            <Row
              key={id}
              id={id}
              rank={i + 1}
              first={i === 0}
              last={i === settings.providerOrder.length - 1}
              open={open === id}
              onToggle={() => setOpen(open === id ? null : id)}
              onMove={(d) => move(id, d)}
            />
          );
        })}
      </ol>
      <p className="mg-hint mt-3">
        Mugsy tries them top to bottom. Use the arrows to change the order. Keys
        are encrypted in your computer's vault and never shown to the AI.
      </p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-bold text-ink-soft">
          Why can't I sign in with Claude or Google Antigravity?
        </summary>
        <p className="mt-2 text-ink-soft">
          Anthropic and Google don't allow other apps to use Claude
          subscriptions or Antigravity sign-ins — accounts that do it can get
          suspended. OpenAI officially lets open-source apps like Mugsy use a
          ChatGPT plan, so that one is here. For Claude you'd need a paid
          Anthropic API key, and for Google the free Gemini key above works.
        </p>
      </details>
    </Panel>
  );
}

interface RowProps {
  id: ProviderId;
  rank: number;
  first: boolean;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  onMove: (d: -1 | 1) => void;
}

function RowHeader({
  title,
  sub,
  connected,
  rank,
  first,
  last,
  open,
  onToggle,
  onMove,
}: Omit<RowProps, "id"> & { title: string; sub: string; connected: boolean }) {
  return (
    <div className="flex items-center gap-3 p-3">
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-[2.5px] border-outline text-sm font-black ${
          connected ? "bg-accent text-on-accent" : "bg-tile"
        }`}
      >
        {connected ? <IconCheck size={16} /> : rank}
      </span>
      <button onClick={onToggle} className="min-w-0 flex-1 text-left">
        <span className="block font-extrabold">{title}</span>
        <span className="block truncate text-xs text-ink-soft">{sub}</span>
      </button>
      <span className={connected ? "mg-badge-live" : "mg-badge"}>
        {connected ? `#${rank} in line` : "Off"}
      </span>
      <div className="flex flex-col">
        <button
          className="mg-btn-ghost px-1.5 py-0"
          title="Try this one earlier"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <IconChevron size={12} className="-rotate-90" />
        </button>
        <button
          className="mg-btn-ghost px-1.5 py-0"
          title="Try this one later"
          disabled={last}
          onClick={() => onMove(1)}
        >
          <IconChevron size={12} className="rotate-90" />
        </button>
      </div>
      <button
        onClick={onToggle}
        className="mg-btn-ghost px-2"
        title={open ? "Close" : "Set up"}
      >
        <IconChevron
          size={16}
          className={`transition ${open ? "rotate-90" : ""}`}
        />
      </button>
    </div>
  );
}

/** Use your ChatGPT plan — OpenAI's official Sign in with ChatGPT for open-source apps. */
function ChatGptRow(props: RowProps) {
  const settings = useStore((s) => s.settings)!;
  const setSettings = useStore((s) => s.setSettings);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [models, setModels] = useState<string[] | null>(null);
  const st = settings.chatgpt;
  const ready = settings.providerKeys.chatgpt;
  const patch = async (p: Partial<Settings>) =>
    setSettings(await window.mugsy.settings.update(p));

  const connect = async (askConsent = false) => {
    setBusy(true);
    setMsg(null);
    const r = await window.mugsy.chatgpt.signIn(askConsent);
    setSettings(r.settings);
    setMsg({ ok: r.ok, message: r.message });
    setBusy(false);
    if (r.ok) {
      const t = await window.mugsy.brain.test("chatgpt");
      if (t.models) setModels(t.models);
    }
  };

  const loadModels = async () => {
    const t = await window.mugsy.brain.test("chatgpt");
    if (t.ok && t.models) setModels(t.models);
    else setMsg(t);
  };

  return (
    <li
      className={`rounded-2xl border-[2.5px] transition ${ready ? "border-outline bg-card" : "border-outline/30 bg-sunken"}`}
    >
      <RowHeader
        {...props}
        title="Use your ChatGPT plan"
        sub={
          ready
            ? `Signed in as ${st.email ?? "your ChatGPT account"}`
            : st.connected
              ? "Signed in — plan usage not allowed yet"
              : "Not connected — click to set up"
        }
        connected={ready}
      />
      {props.open ? (
        <div className="border-t-2 border-line px-4 pb-4 pt-3">
          <p className="text-sm text-ink-soft">
            Sign in with your ChatGPT account and Mugsy uses your ChatGPT Plus
            or Pro plan instead of an API key. Usage counts toward your plan,
            and you can see or limit it in ChatGPT's settings. Mugsy never sees
            your password or your ChatGPT chats. (Free ChatGPT accounts can sign
            in but can't share their plan.)
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!st.connected || !st.planUsage ? (
              <>
                <button
                  className="mg-btn-primary"
                  disabled={busy}
                  onClick={() => connect(st.connected && !st.planUsage)}
                >
                  {busy ? "Waiting for your browser…" : "Continue with ChatGPT"}
                </button>
                {busy ? (
                  <button
                    className="mg-btn-ghost text-sm"
                    onClick={() => window.mugsy.chatgpt.cancel()}
                  >
                    Cancel
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <button
                  className="mg-btn text-sm"
                  onClick={() => window.mugsy.chatgpt.manageUsage()}
                >
                  Manage usage
                </button>
                <button
                  className="mg-btn-ghost text-sm"
                  onClick={async () => {
                    setSettings(await window.mugsy.chatgpt.signOut());
                    setMsg({
                      ok: true,
                      message:
                        "Disconnected. You can also remove Mugsy under ChatGPT → Settings → Security.",
                    });
                  }}
                >
                  Disconnect
                </button>
              </>
            )}
          </div>
          {busy ? (
            <p className="mg-hint mt-2">
              Finish signing in in the browser window that just opened, then
              come back here.
            </p>
          ) : null}

          {ready ? (
            <div className="mt-4 max-w-sm">
              <Field
                label="Model"
                hint="Leave on Automatic unless you have a favourite."
              >
                <select
                  className="mg-input"
                  value={settings.chatgptModel}
                  onFocus={() => (models ? undefined : void loadModels())}
                  onChange={(e) => void patch({ chatgptModel: e.target.value })}
                >
                  <option value="">Automatic</option>
                  {[
                    ...new Set([
                      ...(settings.chatgptModel ? [settings.chatgptModel] : []),
                      ...(models ?? []),
                    ]),
                  ].map((m) => (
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
        </div>
      ) : null}
    </li>
  );
}

function ProviderRow({
  id,
  rank,
  first,
  last,
  open,
  onToggle,
  onMove,
}: RowProps) {
  const settings = useStore((s) => s.settings)!;
  const setSettings = useStore((s) => s.setSettings);
  const meta = META[id as Exclude<ProviderId, "chatgpt">];
  const connected = settings.providerKeys[id];
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BrainTestResult | null>(null);
  const patch = async (p: Partial<Settings>) =>
    setSettings(await window.mugsy.settings.update(p));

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
        const model =
          settings.ollamaModel && res.models?.includes(settings.ollamaModel)
            ? settings.ollamaModel
            : (res.models?.[0] ?? "");
        await patch({ useOllama: true, ollamaModel: model });
      }
    } catch (e) {
      setResult({
        ok: false,
        message: e instanceof Error ? e.message : String(e),
      });
    }
    setBusy(false);
  };

  const remove = async () => {
    if (meta.secret)
      setSettings(await window.mugsy.secrets.set(meta.secret, ""));
    else await patch({ useOllama: false });
    setResult(null);
  };

  return (
    <li
      className={`rounded-2xl border-[2.5px] transition ${connected ? "border-outline bg-card" : "border-outline/30 bg-sunken"}`}
    >
      <RowHeader
        title={meta.name}
        sub={
          connected
            ? id === "ollama"
              ? `Using ${settings.ollamaModel || "your first model"}`
              : "Connected"
            : "Not set up — click to connect"
        }
        connected={connected}
        rank={rank}
        first={first}
        last={last}
        open={open}
        onToggle={onToggle}
        onMove={onMove}
      />

      {open ? (
        <div className="border-t-2 border-line px-4 pb-4 pt-3">
          <p className="text-sm text-ink-soft">{meta.blurb}</p>
          <p className="mt-2 text-sm">{meta.steps}</p>
          <button
            className="mg-btn mt-3 text-sm"
            onClick={() => window.mugsy.os.openExternal(meta.keyUrl)}
          >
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
                <Field
                  label={
                    connected
                      ? "Replace key (optional)"
                      : `${meta.name} API key`
                  }
                >
                  <input
                    className="mg-input font-mono text-sm"
                    type="password"
                    autoComplete="off"
                    placeholder={
                      connected ? "••••••••••••  (saved)" : meta.placeholder
                    }
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                </Field>
              </div>
              <button
                className="mg-btn-primary"
                type="submit"
                disabled={busy || (!key.trim() && !connected)}
              >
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
                      onChange={(e) =>
                        void patch({ ollamaUrl: e.target.value })
                      }
                      placeholder="http://localhost:11434/v1"
                    />
                  </Field>
                </div>
                <button
                  className="mg-btn-primary"
                  onClick={test}
                  disabled={busy}
                >
                  {busy ? "Testing…" : "Test & turn on"}
                </button>
              </div>
              {connected ? (
                <Toggle
                  label="Use Ollama"
                  hint="Turn off to stop Mugsy from using it."
                  checked={settings.useOllama}
                  onChange={(v) => void patch({ useOllama: v })}
                />
              ) : null}
            </div>
          )}

          {id === "groq" && connected ? (
            <div className="mt-4 max-w-sm">
              <Field
                label="Start with this Groq model"
                hint="When it runs out, Mugsy moves on to Groq's other models, then your next service."
              >
                <select
                  className="mg-input"
                  value={settings.model}
                  onChange={(e) => void patch({ model: e.target.value })}
                >
                  {[
                    ...new Set([
                      settings.model,
                      "openai/gpt-oss-120b",
                      "openai/gpt-oss-20b",
                      "llama-3.3-70b-versatile",
                      ...(result?.models ?? []),
                    ]),
                  ].map((m) => (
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
                <select
                  className="mg-input"
                  value={settings.ollamaModel}
                  onChange={(e) => void patch({ ollamaModel: e.target.value })}
                >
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
        </div>
      ) : null}
    </li>
  );
}
