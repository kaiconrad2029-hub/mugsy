import { IconBean, IconCheck, IconEnvelope, IconInboxBroom, MugHelperAvatar } from "@mugsy/brand";
import type { EmailSettings } from "@shared/types";
import { useEffect, useState } from "react";
import { Field, Notice, PageHeader, Panel } from "../components/ui";
import { useStore } from "../lib/store";

const PRESET_LABEL: Record<string, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  yahoo: "Yahoo",
  icloud: "iCloud",
  fastmail: "Fastmail",
  custom: "Other (IMAP)",
};

const HELP: Record<string, string> = {
  gmail: "Turn on 2-Step Verification, then visit myaccount.google.com/apppasswords and create an app password named “Mugsy”.",
  yahoo: "Yahoo Account Security → Generate app password.",
  icloud: "appleid.apple.com → Sign-In and Security → App-Specific Passwords.",
  fastmail: "Settings → Privacy & Security → Integrations → New app password (IMAP + SMTP).",
  outlook: "Some Microsoft accounts no longer allow app passwords for IMAP. If the test fails, your account may need OAuth, which this free build doesn't use.",
  custom: "Use the IMAP/SMTP settings and app password your provider gives you.",
};

type Presets = Record<string, Omit<EmailSettings, "user" | "preset">>;

export function EmailScreen() {
  const { settings, setSettings } = useStore();
  const [presets, setPresets] = useState<Presets>({});
  const [cfg, setCfg] = useState<EmailSettings | null>(null);
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void window.mugsy.settings.emailPresets().then(setPresets);
  }, []);
  useEffect(() => {
    if (settings && !cfg) setCfg(settings.email);
  }, [settings, cfg]);

  if (!settings || !cfg) return null;

  const pick = (preset: string) => setCfg({ ...cfg, preset, ...(presets[preset] ?? {}) });

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      let next = await window.mugsy.settings.update({ email: cfg });
      if (password) next = await window.mugsy.secrets.set("emailPassword", password);
      setSettings(next);
      setPassword("");
      setStatus(await window.mugsy.email.test());
    } catch (e) {
      setStatus({ ok: false, message: e instanceof Error ? e.message : String(e) });
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <PageHeader title="Email Setup" subtitle="Free IMAP + SMTP with an app password. No cloud service, no OAuth app, no fees." />

      <div className="space-y-6">
        <Panel title="Your mail provider" icon={<IconEnvelope size={28} />}>
          <div className="flex flex-wrap gap-2">
            {[...Object.keys(presets), "custom"].map((p) => (
              <button
                key={p}
                onClick={() => (p === "custom" ? setCfg({ ...cfg, preset: "custom" }) : pick(p))}
                className={`rounded-2xl border-2 px-4 py-2 font-bold transition ${
                  cfg.preset === p ? "border-outline bg-accent text-on-accent shadow-pop-sm" : "border-line bg-card hover:border-accent"
                }`}
              >
                {PRESET_LABEL[p] ?? p}
              </button>
            ))}
          </div>
          <div className="mt-4">
            <Notice>
              <span className="flex items-start gap-2.5">
                <IconBean size={22} className="shrink-0" />
                <span>{HELP[cfg.preset] ?? HELP.custom}</span>
              </span>
            </Notice>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <Field label="Email address">
              <input className="mg-input" type="email" value={cfg.user} placeholder="you@gmail.com" onChange={(e) => setCfg({ ...cfg, user: e.target.value })} />
            </Field>
            <Field label="App password" hint={settings.hasEmailPassword ? "Saved in your OS vault. Type a new one to replace it." : "Stored encrypted in your OS vault — never shown to the AI."}>
              <input
                className="mg-input"
                type="password"
                autoComplete="new-password"
                placeholder={settings.hasEmailPassword ? "••••••••••••  (saved)" : "xxxx xxxx xxxx xxxx"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          </div>

          <details className="mt-5 mg-row p-4" open={cfg.preset === "custom"}>
            <summary className="cursor-pointer font-bold">Server settings</summary>
            <div className="mt-4 grid grid-cols-[1fr_110px_auto] items-end gap-3">
              <Field label="IMAP host">
                <input className="mg-input font-mono text-sm" value={cfg.imapHost} onChange={(e) => setCfg({ ...cfg, imapHost: e.target.value })} />
              </Field>
              <Field label="Port">
                <input className="mg-input font-mono text-sm" type="number" value={cfg.imapPort} onChange={(e) => setCfg({ ...cfg, imapPort: Number(e.target.value) })} />
              </Field>
              <label className="mb-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={cfg.imapSecure} onChange={(e) => setCfg({ ...cfg, imapSecure: e.target.checked })} className="accent-[#D96B27]" /> TLS
              </label>
              <Field label="SMTP host">
                <input className="mg-input font-mono text-sm" value={cfg.smtpHost} onChange={(e) => setCfg({ ...cfg, smtpHost: e.target.value })} />
              </Field>
              <Field label="Port">
                <input className="mg-input font-mono text-sm" type="number" value={cfg.smtpPort} onChange={(e) => setCfg({ ...cfg, smtpPort: Number(e.target.value) })} />
              </Field>
              <label className="mb-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={cfg.smtpSecure} onChange={(e) => setCfg({ ...cfg, smtpSecure: e.target.checked })} className="accent-[#D96B27]" /> TLS
              </label>
            </div>
            <p className="mg-hint mt-2">Port 465 uses TLS directly; port 587 upgrades with STARTTLS (leave TLS unchecked).</p>
          </details>

          <div className="mt-5 flex items-center gap-3">
            <button className="mg-btn-primary" onClick={save} disabled={busy || !cfg.user || (!password && !settings.hasEmailPassword)}>
              {busy ? "Connecting…" : "Save & test connection"}
            </button>
            {status ? <Notice tone={status.ok ? "ok" : "warn"}>{status.message}</Notice> : null}
          </div>
        </Panel>

        <Panel title="What your inbox helper can do" icon={<IconInboxBroom size={28} />}>
          <div className="flex items-center gap-6">
            <MugHelperAvatar variant="classic-cream" size={96} />
            <ul className="grid flex-1 grid-cols-2 gap-2 text-sm">
              {[
                "Summarize unread mail & threads",
                "Move obvious spam to Trash",
                "Label / archive by sender or topic",
                "Mark newsletters as read",
                "Draft replies (sending asks first)",
                "Never auto-clicks links in emails",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2 rounded-xl border-2 border-outline bg-sunken px-3 py-2 font-semibold">
                  <IconCheck size={20} className="shrink-0" /> {t}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
    </div>
  );
}
