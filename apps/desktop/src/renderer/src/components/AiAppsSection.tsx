import { IconCheck } from "@mugsy/brand";
import type { AiAppInfo } from "@shared/types";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { Notice } from "./ui";

/** Pick from the official ACP registry: Antigravity, Claude, Codex, Copilot, Kiro, Kimi, Qwen, OpenCode… */
export function AiAppsSection() {
  const setSettings = useStore((s) => s.setSettings);
  const [apps, setApps] = useState<AiAppInfo[] | null>(null);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  const reload = async () => setApps(await window.mugsy.apps.list());
  useEffect(() => {
    void reload();
    return window.mugsy.onEvent((e) => {
      if (e.type === "app-progress") setBusy((b) => ({ ...b, [e.id]: e.text }));
    });
  }, []);

  const shown = useMemo(() => {
    if (!apps) return [];
    const q = query.trim().toLowerCase();
    const list = q ? apps.filter((a) => `${a.name} ${a.description} ${a.id}`.toLowerCase().includes(q)) : apps;
    return q || all ? list : list.slice(0, 9);
  }, [apps, query, all]);

  const run = async (a: AiAppInfo, label: string, fn: () => Promise<void>) => {
    setBusy((b) => ({ ...b, [a.id]: label }));
    setMsg((m) => ({ ...m, [a.id]: undefined as never }));
    try {
      await fn();
    } catch (e) {
      setMsg((m) => ({ ...m, [a.id]: { ok: false, text: (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "") } }));
    }
    setBusy((b) => {
      const n = { ...b };
      delete n[a.id];
      return n;
    });
    await reload();
  };

  const check = (a: AiAppInfo) =>
    run(a, "Checking…", async () => {
      const r = await window.mugsy.apps.check(a.id);
      setMsg((m) => ({ ...m, [a.id]: { ok: r.status === "ready", text: r.message } }));
    });

  const add = (a: AiAppInfo) =>
    run(a, a.via === "download" && !a.installed ? "Downloading…" : "Starting…", async () => {
      if (a.via === "download" && !a.installed) await window.mugsy.apps.install(a.id);
      setSettings(await window.mugsy.apps.enable(a.id, true));
      setBusy((b) => ({ ...b, [a.id]: a.via === "npx" ? "Starting (the first time can take a minute)…" : "Checking…" }));
      const r = await window.mugsy.apps.check(a.id);
      setMsg((m) => ({
        ...m,
        [a.id]: { ok: r.status === "ready", text: r.status === "signin" ? "Added. Now click Sign in to connect your account." : r.message },
      }));
    });

  const signIn = (a: AiAppInfo) =>
    run(a, "Waiting for you to sign in…", async () => {
      const r = await window.mugsy.apps.signIn(a.id);
      setMsg((m) => ({ ...m, [a.id]: { ok: r.ok, text: r.message } }));
    });

  const remove = (a: AiAppInfo) =>
    run(a, "Removing…", async () => {
      setSettings(await window.mugsy.apps.enable(a.id, false));
      if (a.via === "download") await window.mugsy.apps.uninstall(a.id);
    });

  if (!apps) return <p className="text-sm text-ink-soft">Loading the list of AI apps…</p>;

  return (
    <div>
      <input className="mg-input mb-3 text-sm" placeholder={`Search ${apps.length} AI apps — Claude, Antigravity, Copilot, Kimi, Qwen…`} value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="grid gap-2.5 md:grid-cols-1 xl:grid-cols-2">
        {shown.map((a) => {
          const working = busy[a.id];
          const m = msg[a.id];
          return (
            <li key={a.id} className={`rounded-2xl border-[2.5px] p-3 transition ${a.enabled ? "border-outline bg-card" : "border-outline/30 bg-sunken"}`}>
              <div className="flex items-start gap-3">
                <span className="mg-tile h-10 w-10 shrink-0 rounded-xl">
                  {a.icon ? <img src={a.icon} alt="" className="h-5 w-5 dark:invert" /> : <span className="text-sm font-black">{a.name.slice(0, 1)}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-extrabold">{a.name}</span>
                    {a.enabled ? (
                      <span className={a.status === "ready" ? "mg-badge-live" : "mg-badge"}>
                        {a.status === "ready" ? "Ready" : a.status === "signin" ? "Sign in needed" : a.status === "error" ? "Problem" : "Added"}
                      </span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2 block text-xs text-ink-soft">{a.description}</span>
                  {a.note ? <span className="mt-1 block text-xs font-semibold text-ink">{a.note}</span> : null}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {working ? (
                  <span className="flex items-center gap-2 text-xs font-bold text-ink-soft">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-outline/25 border-t-accent" /> {working}
                  </span>
                ) : a.via === null ? (
                  <span className="text-xs text-ink-soft">No version for this computer.</span>
                ) : a.needs ? (
                  <>
                    <span className="text-xs text-ink-soft">Needs {a.needs} installed first.</span>
                    <button
                      className="mg-btn px-3 py-1 text-xs"
                      onClick={() => window.mugsy.os.openExternal(a.needs === "Node.js" ? "https://nodejs.org/en/download" : "https://docs.astral.sh/uv/getting-started/installation/")}
                    >
                      Get {a.needs}
                    </button>
                  </>
                ) : !a.enabled ? (
                  <button className="mg-btn-primary px-3 py-1 text-xs" onClick={() => add(a)}>
                    {a.via === "download" && !a.installed ? "Download & add" : "Add"}
                  </button>
                ) : (
                  <>
                    {a.status !== "ready" ? (
                      <button className="mg-btn-primary px-3 py-1 text-xs" onClick={() => signIn(a)}>
                        Sign in
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-bold text-ink">
                        <IconCheck size={14} /> Connected
                      </span>
                    )}
                    <button className="mg-btn px-3 py-1 text-xs" onClick={() => check(a)}>
                      Check
                    </button>
                    <button className="mg-btn-ghost px-2 py-1 text-xs" onClick={() => remove(a)}>
                      Remove
                    </button>
                  </>
                )}
                {a.website ? (
                  <button className="mg-btn-ghost ml-auto px-2 py-1 text-xs" onClick={() => window.mugsy.os.openExternal(a.website!)}>
                    About
                  </button>
                ) : null}
              </div>
              {m ? (
                <div className="mt-2">
                  <Notice tone={m.ok ? "ok" : "warn"}>{m.text}</Notice>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!query && !all && apps.length > shown.length ? (
        <button className="mg-btn mt-3 w-full text-sm" onClick={() => setAll(true)}>
          Show all {apps.length} AI apps
        </button>
      ) : null}
      <p className="mg-hint mt-2">
        Apps come from the official Agent Client Protocol list (the one Zed and JetBrains use). Mugsy runs each app's own program and gives it Mugsy's tools — it never
        sees your password or copies your sign-in.
      </p>
    </div>
  );
}
