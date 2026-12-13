import { MUG_STATES, MUG_VARIANTS, MugHelperAvatar, IconPlus, IconTrash, type MugState } from "@mugsy/brand";
import type { Helper, Specialty } from "@shared/types";
import { useState } from "react";
import { Field, PageHeader } from "../components/ui";
import { useMugState, useStore } from "../lib/store";

const SPECIALTIES: { id: Specialty; label: string; blurb: string }[] = [
  { id: "general", label: "All-rounder", blurb: "Files, email and web" },
  { id: "inbox", label: "Inbox Cleanup", blurb: "Triage, label, trash spam" },
  { id: "files", label: "File Organizing", blurb: "Summaries & tidy folders" },
  { id: "web", label: "Web Browsing", blurb: "Navigate, fill forms, research" },
];

const blank = (): Helper => ({ id: "", name: "", variant: "classic-cream", specialty: "general", instructions: "" });

export function HelpersScreen() {
  const { settings, setSettings, run } = useStore();
  const [draft, setDraft] = useState<Helper | null>(null);
  const [preview, setPreview] = useState<MugState>("idle");
  const liveMood = useMugState();
  if (!settings) return null;

  const save = async (helpers: Helper[], activeHelperId = settings.activeHelperId) =>
    setSettings(await window.mugsy.settings.update({ helpers, activeHelperId }));

  const commit = async () => {
    if (!draft || !draft.name.trim()) return;
    const isNew = !draft.id;
    const h = { ...draft, name: draft.name.trim(), id: draft.id || `helper-${Date.now().toString(36)}` };
    const helpers = isNew ? [...settings.helpers, h] : settings.helpers.map((x) => (x.id === h.id ? h : x));
    await save(helpers, isNew ? h.id : settings.activeHelperId);
    setDraft(null);
  };

  return (
    <div className="mx-auto max-w-5xl px-8 py-8">
      <PageHeader
        title="Mug Helpers"
        subtitle="Give each job its own mug. Pick a shape, a specialty, and switch any time."
        right={
          <button className="mg-btn-primary" onClick={() => setDraft(blank())}>
            <IconPlus size={18} /> New helper
          </button>
        }
      />

      {draft ? (
        <section className="mg-card-strong mb-8 animate-pop-in p-6">
          <h2 className="text-xl font-extrabold">{draft.id ? `Edit ${draft.name}` : "Brew a new helper"}</h2>
          <div className="mt-5 grid grid-cols-[220px_1fr] gap-8">
            <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-line bg-sunken p-6">
              <MugHelperAvatar variant={draft.variant} state={preview} size={160} />
              <p className="text-center font-extrabold">{draft.name || "Unnamed helper"}</p>
              <span className="mg-badge">{SPECIALTIES.find((s) => s.id === draft.specialty)?.label}</span>
              <div className="mt-2 flex flex-wrap justify-center gap-1">
                {MUG_STATES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setPreview(st.id)}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition ${
                      preview === st.id ? "bg-accent text-on-accent" : "bg-card text-ink-soft hover:text-ink"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-5">
              <Field label="Name">
                <input className="mg-input" value={draft.name} maxLength={32} placeholder="e.g. Inbox Barista" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </Field>
              <div>
                <span className="mg-label">Choose a mug</span>
                <div className="grid grid-cols-6 gap-2">
                  {MUG_VARIANTS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setDraft({ ...draft, variant: m.id })}
                      title={`${m.name} — ${m.tagline}`}
                      className={`flex flex-col items-center rounded-2xl border-2 p-2 transition ${
                        draft.variant === m.id ? "border-espresso-900 bg-accent-soft shadow-pop-sm" : "border-line bg-card hover:border-accent"
                      }`}
                    >
                      <MugHelperAvatar variant={m.id} size={64} state={draft.variant === m.id ? "happy" : "idle"} />
                      <span className="mt-1 text-center text-[11px] font-bold leading-tight">{m.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="mg-label">Specialty</span>
                <div className="grid grid-cols-4 gap-2">
                  {SPECIALTIES.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setDraft({ ...draft, specialty: s.id })}
                      className={`rounded-2xl border-2 p-3 text-left transition ${
                        draft.specialty === s.id ? "border-espresso-900 bg-accent text-on-accent" : "border-line bg-card hover:border-accent"
                      }`}
                    >
                      <span className="block text-sm font-extrabold">{s.label}</span>
                      <span className={`block text-xs ${draft.specialty === s.id ? "text-on-accent/85" : "text-ink-soft"}`}>{s.blurb}</span>
                    </button>
                  ))}
                </div>
              </div>
              <Field label="Extra instructions (optional)" hint="Tone, rules or preferences just for this helper.">
                <textarea
                  className="mg-input min-h-24"
                  value={draft.instructions}
                  placeholder="e.g. Always file receipts into ~/Documents/Receipts/<year>. Keep summaries under 5 bullets."
                  onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                />
              </Field>
              <div className="flex gap-2">
                <button className="mg-btn-primary" onClick={commit} disabled={!draft.name.trim()}>
                  {draft.id ? "Save changes" : "Create helper"}
                </button>
                <button className="mg-btn" onClick={() => setDraft(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-5 xl:grid-cols-3">
        {settings.helpers.map((h) => {
          const active = h.id === settings.activeHelperId;
          return (
            <article key={h.id} className={`relative rounded-3xl border-2 bg-card p-5 transition ${active ? "border-outline shadow-pop" : "border-line shadow-soft"}`}>
              {active ? <span className="mg-badge-live absolute right-4 top-4">Active</span> : null}
              <div className="flex items-center gap-4">
                <div className="rounded-3xl bg-sunken p-2">
                  <MugHelperAvatar variant={h.variant} state={active ? liveMood : "idle"} size={84} />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-xl font-extrabold">{h.name}</h3>
                  <p className="text-sm text-ink-soft">{MUG_VARIANTS.find((m) => m.id === h.variant)?.name}</p>
                  <span className="mg-badge mt-2">{SPECIALTIES.find((s) => s.id === h.specialty)?.label}</span>
                </div>
              </div>
              <div className="mt-5 flex gap-2">
                <button
                  className={active ? "mg-btn flex-1" : "mg-btn-primary flex-1"}
                  disabled={active || run.state !== "idle"}
                  onClick={() => save(settings.helpers, h.id)}
                >
                  {active ? "Brewing for you" : "Switch to"}
                </button>
                <button className="mg-btn" onClick={() => setDraft(h)}>
                  Edit
                </button>
                <button
                  className="mg-btn px-3"
                  title="Remove helper"
                  disabled={settings.helpers.length <= 1}
                  onClick={() => save(settings.helpers.filter((x) => x.id !== h.id))}
                >
                  <IconTrash size={18} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
