import { IconLock, IconX } from "@mugsy/brand";
import type { ApiKeyEntry, KeyServiceGuess } from "@shared/types";
import { useState } from "react";
import { useStore } from "../lib/store";
import { Field, Notice } from "./ui";

const clean = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

/** Paste a key from any AI service; Mugsy works out the service and lists its models. */
export function ApiKeysSection() {
  const settings = useStore((s) => s.settings)!;
  return (
    <div className="space-y-2.5">
      {settings.apiKeys.length ? (
        <ul className="space-y-2">
          {settings.apiKeys.map((k) => (
            <SavedKey key={k.id} entry={k} />
          ))}
        </ul>
      ) : null}
      <AddKey />
    </div>
  );
}

function SavedKey({ entry }: { entry: ApiKeyEntry }) {
  const setSettings = useStore((s) => s.setSettings);
  const [models, setModels] = useState<string[] | null>(null);
  const [err, setErr] = useState("");
  const load = async () => {
    const r = await window.mugsy.keys.models(entry.id);
    if (r.ok) setModels(r.models ?? []);
    else setErr(r.message);
  };
  return (
    <li className="rounded-2xl border-[2.5px] border-outline bg-card p-3">
      <div className="flex items-center gap-3">
        <span className="mg-tile h-9 w-9 shrink-0 rounded-xl">
          <IconLock size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold">{entry.label}</span>
          <span className="block truncate font-mono text-xs text-ink-soft">{entry.baseURL}</span>
        </span>
        <select
          className="mg-input w-56 py-1.5 text-sm"
          value={entry.model}
          onFocus={() => (models ? undefined : void load())}
          onChange={async (e) => setSettings(await window.mugsy.keys.update(entry.id, { model: e.target.value }))}
        >
          <option value="">Automatic model</option>
          {[...new Set([...(entry.model ? [entry.model] : []), ...(models ?? [])])].map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <button
          className="mg-btn-ghost px-2"
          title="Remove this key"
          onClick={async () => {
            if (window.confirm(`Remove the ${entry.label} key from Mugsy?`)) setSettings(await window.mugsy.keys.remove(entry.id));
          }}
        >
          <IconX size={14} />
        </button>
      </div>
      {err ? (
        <div className="mt-2">
          <Notice tone="warn">{err}</Notice>
        </div>
      ) : null}
    </li>
  );
}

type Stage = { step: "paste" } | { step: "which"; options: KeyServiceGuess[] } | { step: "custom" } | { step: "model"; svc: KeyServiceGuess; models: string[]; suggested: string };

function AddKey() {
  const setSettings = useStore((s) => s.setSettings);
  const [key, setKey] = useState("");
  const [stage, setStage] = useState<Stage>({ step: "paste" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [customURL, setCustomURL] = useState("");
  const [customName, setCustomName] = useState("");
  const [model, setModel] = useState("");
  const [label, setLabel] = useState("");

  const reset = () => {
    setKey("");
    setStage({ step: "paste" });
    setNote(null);
    setCustomURL("");
    setCustomName("");
    setModel("");
    setLabel("");
  };

  const tryService = async (svc: KeyServiceGuess) => {
    setBusy(true);
    setNote(null);
    try {
      const r = await window.mugsy.keys.test(key, svc.baseURL, svc.service);
      if (!r.ok) {
        setNote({ ok: false, text: r.message });
        return;
      }
      setNote({ ok: true, text: `${svc.label}: ${r.message}` });
      setModel(r.suggested ?? r.models?.[0] ?? "");
      setLabel(svc.label);
      setStage({ step: "model", svc, models: r.models ?? [], suggested: r.suggested ?? "" });
    } catch (e) {
      setNote({ ok: false, text: clean(e) });
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!key.trim()) return;
    const g = await window.mugsy.keys.guess(key);
    if (g.sure) await tryService(g.sure);
    else setStage({ step: "which", options: g.options });
  };

  const save = async () => {
    if (stage.step !== "model") return;
    setBusy(true);
    try {
      setSettings(await window.mugsy.keys.add({ key, service: stage.svc.service, label: label || stage.svc.label, baseURL: stage.svc.baseURL, model }));
      reset();
      setNote({ ok: true, text: "Saved — it's now in your AI list above." });
    } catch (e) {
      setNote({ ok: false, text: clean(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border-[2.5px] border-dashed border-outline/50 p-4">
      {stage.step === "paste" ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <div className="flex-1">
            <Field label="API key" hint="OpenAI, Claude, Gemini, Grok, DeepSeek, Kimi, Qwen, OpenRouter, Groq… any service.">
              <input className="mg-input font-mono text-sm" type="password" autoComplete="off" placeholder="Paste any API key" value={key} onChange={(e) => setKey(e.target.value)} />
            </Field>
          </div>
          <button className="mg-btn-primary" type="submit" disabled={!key.trim() || busy}>
            {busy ? "Checking…" : "Continue"}
          </button>
        </form>
      ) : null}

      {stage.step === "which" ? (
        <div>
          <p className="text-sm font-bold">Which service is this key from?</p>
          <p className="mg-hint">Several services use keys that look like this one, so Mugsy only sends it to the one you pick.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {stage.options.map((o) => (
              <button key={o.service} className="mg-btn px-3 py-1.5 text-sm" disabled={busy} onClick={() => tryService(o)}>
                {o.label}
              </button>
            ))}
            <button className="mg-btn px-3 py-1.5 text-sm" onClick={() => setStage({ step: "custom" })}>
              Something else…
            </button>
          </div>
          <button className="mg-btn-ghost mt-2 text-sm" onClick={reset}>
            Back
          </button>
        </div>
      ) : null}

      {stage.step === "custom" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void tryService({ service: "custom", label: customName.trim() || "My AI", baseURL: customURL });
          }}
        >
          <p className="text-sm text-ink-soft">
            Any service that works with the OpenAI API format. Its docs usually call this the “base URL” — for example <span className="font-mono">https://api.example.com/v1</span>.
          </p>
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <Field label="Name">
              <input className="mg-input text-sm" placeholder="My AI" value={customName} onChange={(e) => setCustomName(e.target.value)} />
            </Field>
            <Field label="Address (base URL)">
              <input className="mg-input font-mono text-sm" placeholder="https://…/v1" value={customURL} onChange={(e) => setCustomURL(e.target.value)} />
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="mg-btn-primary" type="submit" disabled={!customURL.trim() || busy}>
              {busy ? "Checking…" : "Check key"}
            </button>
            <button type="button" className="mg-btn-ghost" onClick={reset}>
              Back
            </button>
          </div>
        </form>
      ) : null}

      {stage.step === "model" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name in Mugsy">
              <input className="mg-input text-sm" value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
            <Field label="Model" hint={stage.models.length ? "Picked a good one for you — change it if you like." : "This service didn't list its models; type one."}>
              {stage.models.length ? (
                <select className="mg-input text-sm" value={model} onChange={(e) => setModel(e.target.value)}>
                  {stage.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="mg-input font-mono text-sm" value={model} onChange={(e) => setModel(e.target.value)} placeholder="model name" />
              )}
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="mg-btn-primary" onClick={save} disabled={busy || !model.trim()}>
              {busy ? "Saving…" : "Save key"}
            </button>
            <button className="mg-btn-ghost" onClick={reset}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {note ? (
        <div className="mt-3">
          <Notice tone={note.ok ? "ok" : "warn"}>{note.text}</Notice>
        </div>
      ) : null}
      <p className="mg-hint mt-2 flex items-center gap-1.5">
        <IconLock size={14} /> Keys are encrypted in your computer's vault and never shown to the AI.
      </p>
    </div>
  );
}
