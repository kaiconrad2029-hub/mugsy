import { IconGlobe, IconKeyring, IconLock, IconPlus, IconTrash } from "@mugsy/brand";
import type { SavedSite, SavedSiteInput } from "@shared/types";
import { useEffect, useState } from "react";
import { Field, Notice, PageHeader } from "../components/ui";
import { useStore } from "../lib/store";

const empty: SavedSiteInput = { name: "", url: "", loginUrl: "", username: "", password: "" };

export function SavedSitesScreen() {
  const settings = useStore((s) => s.settings);
  const [sites, setSites] = useState<SavedSite[]>([]);
  const [form, setForm] = useState<SavedSiteInput | null>(null);
  const [error, setError] = useState("");

  const reload = async () => setSites(await window.mugsy.sites.list());
  useEffect(() => {
    void reload();
  }, []);

  const submit = async () => {
    if (!form) return;
    setError("");
    try {
      await window.mugsy.sites.save({ ...form, password: form.password || undefined });
      setForm(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(e));
    }
  };

  const vault = settings?.vault;

  return (
    <div className="mx-auto max-w-5xl px-8 py-8">
      <PageHeader
        title="Saved Sites"
        subtitle="Let helpers sign in for you — without ever showing your password to the AI."
        right={
          <button className="mg-btn-primary" onClick={() => setForm({ ...empty })}>
            <IconPlus size={18} /> Add site
          </button>
        }
      />

      <div className="mb-6 flex items-start gap-4 rounded-3xl border-2 border-line bg-card p-5 shadow-soft">
        <IconLock size={40} />
        <div className="text-sm">
          <p className="font-extrabold">How your logins stay safe</p>
          <p className="mt-1 text-ink-soft">
            Passwords are encrypted with your operating system's secure vault (Keychain on macOS, DPAPI on Windows, libsecret/KWallet on Linux) using
            Electron's built-in <code className="font-mono">safeStorage</code>. The AI only ever sees a site's name and id — when it calls{" "}
            <code className="font-mono">login_to_saved_site</code>, Mugsy fills the form locally. If a site asks for 2FA or a CAPTCHA, Mugsy pauses and
            hands the browser to you.
          </p>
          {vault && !vault.available ? (
            <div className="mt-3">
              <Notice tone="warn">Secure storage isn't available on this system, so passwords can't be saved. On Linux, install and unlock GNOME Keyring or KWallet.</Notice>
            </div>
          ) : vault?.weak ? (
            <div className="mt-3">
              <Notice tone="warn">Your Linux session has no keyring, so Electron is using weak "basic_text" encryption. Install GNOME Keyring or KWallet for real protection.</Notice>
            </div>
          ) : null}
        </div>
      </div>

      {form ? (
        <section className="mg-card-strong mb-6 animate-pop-in p-6">
          <h2 className="mb-4 text-xl font-extrabold">{form.id ? "Edit site" : "Add a site"}</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name">
              <input className="mg-input" placeholder="My library" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Website URL">
              <input className="mg-input font-mono text-sm" placeholder="https://example.com" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
            </Field>
            <Field label="Login page URL (optional)" hint="If the sign-in form lives on a different page.">
              <input
                className="mg-input font-mono text-sm"
                placeholder="https://example.com/login"
                value={form.loginUrl}
                onChange={(e) => setForm({ ...form, loginUrl: e.target.value })}
              />
            </Field>
            <Field label="Email or username">
              <input className="mg-input" autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </Field>
            <Field label="Password" hint={form.id ? "Leave blank to keep the saved password." : "Stored encrypted in your OS vault."}>
              <input
                type="password"
                className="mg-input"
                autoComplete="new-password"
                placeholder={form.id ? "••••••••  (unchanged)" : ""}
                value={form.password ?? ""}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
          </div>
          {error ? <p className="mt-3 text-sm font-semibold text-accent">{error}</p> : null}
          <div className="mt-5 flex gap-2">
            <button className="mg-btn-primary" onClick={submit} disabled={!form.url || !form.username || (!form.id && !form.password)}>
              Save site
            </button>
            <button className="mg-btn" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      {sites.length ? (
        <div className="grid grid-cols-2 gap-4">
          {sites.map((s) => (
            <article key={s.id} className="mg-card flex items-center gap-4 p-5">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-line bg-sunken">
                <IconGlobe size={32} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-extrabold">{s.name}</h3>
                <p className="truncate font-mono text-xs text-ink-soft">{s.url}</p>
                <p className="mt-1 flex items-center gap-2 text-sm">
                  <span className="truncate">{s.username}</span>
                  {s.hasPassword ? (
                    <span className="mg-badge">
                      <IconLock size={12} /> encrypted
                    </span>
                  ) : (
                    <span className="mg-badge">no password</span>
                  )}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button className="mg-btn px-3 py-1.5 text-sm" onClick={() => setForm({ id: s.id, name: s.name, url: s.url, loginUrl: s.loginUrl, username: s.username, password: "" })}>
                  Edit
                </button>
                <button
                  className="mg-btn px-3 py-1.5 text-sm"
                  title="Delete"
                  onClick={async () => {
                    await window.mugsy.sites.remove(s.id);
                    await reload();
                  }}
                >
                  <IconTrash size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : !form ? (
        <div className="flex flex-col items-center gap-3 rounded-4xl border-2 border-dashed border-line p-12 text-center">
          <IconKeyring size={64} />
          <p className="text-lg font-extrabold">No saved sites yet</p>
          <p className="max-w-sm text-sm text-ink-soft">Add a site, then try: “Log in to my library account and renew my books.”</p>
        </div>
      ) : null}
    </div>
  );
}
