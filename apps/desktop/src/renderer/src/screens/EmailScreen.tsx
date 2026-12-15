import { IconBean, IconCheck, IconEnvelope, IconInboxBroom, IconLock, MugHelperAvatar } from "@mugsy/brand";
import type { EmailProviderInfo, EmailSettings, TestResult } from "@shared/types";
import { useEffect, useState, type ReactNode } from "react";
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
  const accounts = settings?.emailAccounts ?? [];
  /** null = not adding; "" = a new address; an address = re-enter that account's app password */
  const [adding, setAdding] = useState<string | null>(accounts.length === 0 ? "" : null);

  if (!settings) return null;

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <PageHeader title="Email" subtitle="Let your helpers read, sort and tidy your inboxes. Connect as many addresses as you like." />
      <div className="space-y-6">
        {accounts.length ? (
          <Panel
            title={accounts.length === 1 ? "Your connected inbox" : `Your ${accounts.length} connected inboxes`}
            icon={<IconEnvelope size={28} />}
            actions={
              adding === null ? (
                <button className="mg-btn-primary text-sm" onClick={() => setAdding("")}>
                  + Add another email
                </button>
              ) : undefined
            }
          >
            <div className="space-y-3">
              {accounts.map((a) => (
                <AccountRow
                  key={a.id}
                  id={a.id}
                  address={a.user}
                  ready={settings.emailReady[a.id] ?? false}
                  microsoft={a.auth === "microsoft"}
                  onFix={() => setAdding(a.user)}
                  onRemove={async () => {
                    const next = await window.mugsy.email.disconnect(a.id);
                    setSettings(next);
                    if (!next.emailAccounts.length) setAdding("");
                  }}
                />
              ))}
            </div>
            <p className="mg-hint mt-4 flex items-center gap-1.5">
              <IconLock size={16} /> App passwords stay locked in your computer's vault. The AI never sees them. Tell a helper which address to use, like
              "tidy my school inbox".
            </p>
          </Panel>
        ) : null}

        {adding !== null ? (
          <Wizard
            key={`${accounts.length}:${adding}`}
            initial={adding}
            first={!accounts.length}
            onDone={(s) => {
              setSettings(s);
              setAdding(null);
            }}
            onCancel={accounts.length ? () => setAdding(null) : undefined}
          />
        ) : null}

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

function AccountRow({
  id,
  address,
  ready,
  microsoft,
  onFix,
  onRemove,
}: {
  id: string;
  address: string;
  ready: boolean;
  microsoft: boolean;
  onFix: () => void;
  onRemove: () => void;
}) {
  const [status, setStatus] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mg-row p-4">
      <div className="flex items-center gap-4">
        <MugHelperAvatar variant="classic-cream" state={ready ? "happy" : "idle"} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-extrabold">{address}</p>
          <p className="text-xs text-ink-soft">{ready ? (microsoft ? "Connected with Microsoft sign-in" : "Connected") : microsoft ? "Needs signing in again" : "Needs its app password again"}</p>
        </div>
        {!ready ? (
          <button className="mg-btn-primary text-sm" onClick={onFix}>
            {microsoft ? "Sign in again" : "Re-enter password"}
          </button>
        ) : null}
        <button
          className="mg-btn text-sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setStatus(await window.mugsy.email.test(id));
            setBusy(false);
          }}
        >
          {busy ? "Checking…" : "Check"}
        </button>
        {confirm ? (
          <>
            <button className="mg-btn text-sm" onClick={onRemove}>
              Yes, remove
            </button>
            <button className="mg-btn-ghost text-sm" onClick={() => setConfirm(false)}>
              Keep
            </button>
          </>
        ) : (
          <button className="mg-btn-ghost text-sm" onClick={() => setConfirm(true)}>
            Remove
          </button>
        )}
      </div>
      {status ? (
        <div className="mt-3">
          <Notice tone={status.ok ? "ok" : "warn"}>{status.message}</Notice>
        </div>
      ) : null}
    </div>
  );
}

function Wizard({
  initial,
  first,
  onDone,
  onCancel,
}: {
  initial: string;
  first: boolean;
  onDone: (s: Awaited<ReturnType<typeof window.mugsy.email.disconnect>>) => void;
  onCancel?: () => void;
}) {
  const [address, setAddress] = useState(initial);
  const [provider, setProvider] = useState<EmailProviderInfo | null>(null);
  const [password, setPassword] = useState("");
  const [servers, setServers] = useState<Omit<EmailSettings, "user" | "preset"> | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState<"" | "detect" | "connect" | "microsoft">("");
  const microsoftOn = useStore((s) => s.settings?.microsoftSignIn ?? false);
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

  const signInMicrosoft = async () => {
    setBusy("microsoft");
    setError("");
    try {
      const r = await window.mugsy.email.connectMicrosoft(address.trim());
      if (r.ok) onDone(r.settings);
      else setError(r.message);
    } catch (e) {
      setError(cleanErr(e));
    }
    setBusy("");
  };

  // reconnecting an account: skip straight to its app-password step
  useEffect(() => {
    if (initial) void detect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = (url?: string) => {
    if (!url) return;
    void window.mugsy.os.openExternal(url);
    setOpened(true);
  };

  return (
    <Panel
      title={first ? "Connect your email" : initial ? `Reconnect ${initial}` : "Add another email"}
      subtitle="No server settings, no sign-up. Muggo talks to your mailbox directly from this computer."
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
        provider.signIn === "microsoft" ? (
          <Step n={2} title="Sign in with Microsoft" last>
            {microsoftOn ? (
              <>
                <ol className="mb-4 space-y-1.5 text-sm">
                  {provider.steps.map((s, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-outline bg-tile text-[11px] font-black">{i + 1}</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap items-center gap-2">
                  <button className="mg-btn-primary" disabled={busy === "microsoft"} onClick={() => void signInMicrosoft()}>
                    {busy === "microsoft" ? "Waiting for you in the browser…" : "Sign in with Microsoft"}
                  </button>
                  {busy === "microsoft" ? (
                    <button className="mg-btn-ghost text-sm" onClick={() => void window.mugsy.email.cancelSignIn()}>
                      Cancel
                    </button>
                  ) : null}
                </div>
                <p className="mg-hint mt-2 flex items-center gap-1.5">
                  <IconLock size={16} /> You sign in on Microsoft's own page. Muggo never sees your password; it keeps a sign-in token in your computer's vault.
                </p>
                {provider.note ? (
                  <div className="mt-3">
                    <Notice>
                      <span className="flex items-start gap-2.5">
                        <IconBean size={20} className="shrink-0" /> {provider.note}
                      </span>
                    </Notice>
                  </div>
                ) : null}
              </>
            ) : (
              <Notice tone="warn">
                Sign in with Microsoft isn&apos;t switched on in this copy of Muggo yet. A Gmail, Yahoo or iCloud address works today.
              </Notice>
            )}
          </Step>
        ) : provider.supported ? (
          <>
            {/* Step 2 */}
            <Step n={2} title={`Get a ${provider.name} app password`} done={opened}>
              <p className="mb-3 text-sm text-ink-soft">
                An app password is a separate password just for Muggo. Your real password stays private, and you can cancel it any time from your{" "}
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
