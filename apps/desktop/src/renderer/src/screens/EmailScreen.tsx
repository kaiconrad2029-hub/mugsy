import { IconBean, IconCheck, IconEnvelope, IconInboxBroom, IconLock, MugHelperAvatar } from "@mugsy/brand";
import type { EmailProviderInfo, EmailSettings, TestResult } from "@shared/types";
import { useState, type ReactNode } from "react";
import { Field, Notice, PageHeader, Panel } from "../components/ui";
import { useStore } from "../lib/store";

const cleanErr = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(e);

/**
 * Three-step email hookup:
 *  1. type your address → we work out the provider (by domain, then by its mail servers)
 *  2. one button opens that provider's exact "app password" page in your normal browser
 *  3. paste the password → we connect and test right away. No server settings to fill in.
 */
export function EmailScreen() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const connected = Boolean(settings?.email.user && settings?.hasEmailPassword);
  const [editing, setEditing] = useState(!connected);

  if (!settings) return null;

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <PageHeader title="Email" subtitle="Let your helpers read, sort and tidy your inbox. Takes about a minute." />
      <div className="space-y-6">
        {connected && !editing ? (
          <Connected
            address={settings.email.user}
            onChange={() => setEditing(true)}
            onDisconnect={async () => {
              setSettings(await window.mugsy.email.disconnect());
              setEditing(true);
            }}
          />
        ) : (
          <Wizard
            initial={settings.email.user}
            onDone={(s) => {
              setSettings(s);
              setEditing(false);
            }}
            onCancel={connected ? () => setEditing(false) : undefined}
          />
        )}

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

function Connected({ address, onChange, onDisconnect }: { address: string; onChange: () => void; onDisconnect: () => void }) {
  const [status, setStatus] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Panel title="Your inbox is connected" icon={<IconEnvelope size={28} />}>
      <div className="flex items-center gap-4">
        <MugHelperAvatar variant="classic-cream" state="happy" size={72} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold">{address}</p>
          <p className="text-sm text-ink-soft">The app password is locked in your computer's vault. The AI never sees it.</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          className="mg-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setStatus(await window.mugsy.email.test());
            setBusy(false);
          }}
        >
          {busy ? "Checking…" : "Check connection"}
        </button>
        <button className="mg-btn" onClick={onChange}>
          Use a different address
        </button>
        <button className="mg-btn-ghost" onClick={onDisconnect}>
          Disconnect
        </button>
      </div>
      {status ? (
        <div className="mt-4">
          <Notice tone={status.ok ? "ok" : "warn"}>{status.message}</Notice>
        </div>
      ) : null}
    </Panel>
  );
}

function Wizard({
  initial,
  onDone,
  onCancel,
}: {
  initial: string;
  onDone: (s: Awaited<ReturnType<typeof window.mugsy.email.disconnect>>) => void;
  onCancel?: () => void;
}) {
  const [address, setAddress] = useState(initial);
  const [provider, setProvider] = useState<EmailProviderInfo | null>(null);
  const [password, setPassword] = useState("");
  const [servers, setServers] = useState<Omit<EmailSettings, "user" | "preset"> | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState<"" | "detect" | "connect">("");
  const [error, setError] = useState("");

  const validAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim());

  const detect = async () => {
    if (!validAddress) return;
    setBusy("detect");
    setError("");
    try {
      const p = await window.mugsy.email.detect(address.trim());
      setProvider(p);
      setServers(p.servers);
      setOpened(false);
    } catch (e) {
      setError(cleanErr(e));
    }
    setBusy("");
  };

  const connect = async () => {
    if (!provider || !password.trim()) return;
    setBusy("connect");
    setError("");
    try {
      const r = await window.mugsy.email.connect(address.trim(), password, provider.detectedBy === "guess" || servers !== provider.servers ? servers ?? undefined : undefined);
      if (r.ok) {
        setPassword("");
        onDone(r.settings);
      } else setError(r.message);
    } catch (e) {
      setError(cleanErr(e));
    }
    setBusy("");
  };

  const open = (url?: string) => {
    if (!url) return;
    void window.mugsy.os.openExternal(url);
    setOpened(true);
  };

  return (
    <Panel
      title="Connect your email"
      subtitle="No server settings, no sign-up. Mugsy talks to your mailbox directly from this computer."
      icon={<IconEnvelope size={28} />}
      actions={
        onCancel ? (
          <button className="mg-btn-ghost text-sm" onClick={onCancel}>
            Cancel
          </button>
        ) : undefined
      }
    >
      {/* Step 1 */}
      <Step n={1} title="What's your email address?" done={Boolean(provider)}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void detect();
          }}
        >
          <input
            className="mg-input flex-1"
            type="email"
            autoFocus
            value={address}
            placeholder="you@gmail.com"
            onChange={(e) => {
              setAddress(e.target.value);
              if (provider) setProvider(null);
            }}
          />
          <button className="mg-btn-primary" type="submit" disabled={!validAddress || busy === "detect"}>
            {busy === "detect" ? "Looking it up…" : "Next"}
          </button>
        </form>
      </Step>

      {provider ? (
        provider.supported ? (
          <>
            {/* Step 2 */}
            <Step n={2} title={`Get a ${provider.name} app password`} done={opened}>
              <p className="mb-3 text-sm text-ink-soft">
                An app password is a separate password just for Mugsy. Your real password stays private, and you can cancel it any time from your{" "}
                {provider.name} account.
              </p>
              <ol className="mb-4 space-y-1.5 text-sm">
                {provider.steps.map((s, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-outline bg-tile text-[11px] font-black">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2">
                {provider.appPasswordUrl ? (
                  <button className="mg-btn-primary" onClick={() => open(provider.appPasswordUrl)}>
                    Open the app password page
                  </button>
                ) : null}
                {provider.twoStepUrl ? (
                  <button className="mg-btn" onClick={() => open(provider.twoStepUrl)}>
                    Turn on 2-Step Verification first
                  </button>
                ) : null}
              </div>
              {provider.note ? (
                <div className="mt-3">
                  <Notice>
                    <span className="flex items-start gap-2.5">
                      <IconBean size={20} className="shrink-0" /> {provider.note}
                    </span>
                  </Notice>
                </div>
              ) : null}
            </Step>

            {/* Step 3 */}
            <Step n={3} title="Paste it here" last>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void connect();
                }}
              >
                <input
                  className="mg-input flex-1 font-mono"
                  type="password"
                  autoComplete="new-password"
                  placeholder="xxxx xxxx xxxx xxxx"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button className="mg-btn-primary" type="submit" disabled={!password.trim() || busy === "connect"}>
                  {busy === "connect" ? "Connecting…" : "Connect"}
                </button>
              </form>
              <p className="mg-hint mt-1.5 flex items-center gap-1.5">
                <IconLock size={16} /> Saved in your computer's encrypted vault. Spaces are fine — we remove them.
              </p>

              {servers ? (
                <details className="mg-row mt-4 p-4" open={provider.detectedBy === "guess"}>
                  <summary className="cursor-pointer text-sm font-bold">
                    {provider.detectedBy === "guess" ? "Check your mail server settings" : "Advanced: server settings"}
                  </summary>
                  <ServerFields value={servers} onChange={setServers} />
                </details>
              ) : null}
            </Step>
          </>
        ) : (
          <div className="mt-2">
            <Notice tone="warn">
              <p className="font-extrabold">{provider.name} doesn't allow this kind of connection</p>
              <p className="mt-1">{provider.note}</p>
            </Notice>
          </div>
        )
      ) : null}

      {error ? (
        <div className="mt-4">
          <Notice tone="warn">{error}</Notice>
        </div>
      ) : null}
    </Panel>
  );
}

function Step({ n, title, done, last, children }: { n: number; title: string; done?: boolean; last?: boolean; children: ReactNode }) {
  return (
    <div className="relative flex gap-4 pb-6">
      {!last ? <span className="absolute bottom-0 left-[17px] top-10 w-[3px] rounded bg-outline/20" /> : null}
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-[3px] border-outline font-black ${
          done ? "bg-accent text-on-accent" : "bg-tile"
        }`}
      >
        {done ? <IconCheck size={18} /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p className="mb-2.5 font-extrabold">{title}</p>
        {children}
      </div>
    </div>
  );
}

function ServerFields({
  value: cfg,
  onChange,
}: {
  value: Omit<EmailSettings, "user" | "preset">;
  onChange: (v: Omit<EmailSettings, "user" | "preset">) => void;
}) {
  return (
    <>
      <div className="mt-4 grid grid-cols-[1fr_110px_auto] items-end gap-3">
        <Field label="Incoming (IMAP) server">
          <input className="mg-input font-mono text-sm" value={cfg.imapHost} onChange={(e) => onChange({ ...cfg, imapHost: e.target.value })} />
        </Field>
        <Field label="Port">
          <input className="mg-input font-mono text-sm" type="number" value={cfg.imapPort} onChange={(e) => onChange({ ...cfg, imapPort: Number(e.target.value) })} />
        </Field>
        <label className="mb-3 flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={cfg.imapSecure} onChange={(e) => onChange({ ...cfg, imapSecure: e.target.checked })} className="accent-[#D96B27]" /> TLS
        </label>
        <Field label="Outgoing (SMTP) server">
          <input className="mg-input font-mono text-sm" value={cfg.smtpHost} onChange={(e) => onChange({ ...cfg, smtpHost: e.target.value })} />
        </Field>
        <Field label="Port">
          <input className="mg-input font-mono text-sm" type="number" value={cfg.smtpPort} onChange={(e) => onChange({ ...cfg, smtpPort: Number(e.target.value) })} />
        </Field>
        <label className="mb-3 flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={cfg.smtpSecure} onChange={(e) => onChange({ ...cfg, smtpSecure: e.target.checked })} className="accent-[#D96B27]" /> TLS
        </label>
      </div>
      <p className="mg-hint mt-2">Port 465 uses TLS directly; port 587 upgrades with STARTTLS (leave TLS unchecked).</p>
    </>
  );
}
