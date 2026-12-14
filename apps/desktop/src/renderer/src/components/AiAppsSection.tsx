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
  const [login, setLogin] = useState<Record<string, string>>({});
  const [reply, setReply] = useState("");
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>(
    {},
  );

  const reload = async () => setApps(await window.mugsy.apps.list());
  useEffect(() => {
    void reload();
    return window.mugsy.onEvent((e) => {
      if (e.type === "app-progress") setBusy((b) => ({ ...b, [e.id]: e.text }));
      if (e.type === "app-login")
        setLogin((l) => ({
          ...l,
          [e.id]: ((l[e.id] ?? "") + e.text).slice(-4000),
        }));
    });
  }, []);

  const shown = useMemo(() => {
    if (!apps) return [];
    const q = query.trim().toLowerCase();
    const list = q
      ? apps.filter((a) =>
          `${a.name} ${a.description} ${a.id}`.toLowerCase().includes(q),
        )
      : apps;
    return q || all ? list : list.slice(0, 9);
  }, [apps, query, all]);

  const run = async (a: AiAppInfo, label: string, fn: () => Promise<void>) => {
    setBusy((b) => ({ ...b, [a.id]: label }));
    setMsg((m) => ({ ...m, [a.id]: undefined as never }));
    try {
      await fn();
    } catch (e) {
      setMsg((m) => ({
        ...m,
        [a.id]: {
          ok: false,
          text: (e instanceof Error ? e.message : String(e)).replace(
            /^Error invoking remote method '[^']+': (Error: )?/,
            "",
          ),
        },
      }));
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
      setMsg((m) => ({
        ...m,
        [a.id]: { ok: r.status === "ready", text: r.message },
      }));
    });

  /** One click, like signing in anywhere: download if needed, add, then open the app's own sign-in. */
  const connect = (a: AiAppInfo) =>
    run(
      a,
      a.installed ? "Starting…" : "Downloading (first time only)…",
      async () => {
        if (!a.installed) await window.mugsy.apps.install(a.id);
        setSettings(await window.mugsy.apps.enable(a.id, true));
        setBusy((b) => ({ ...b, [a.id]: "Starting…" }));
        let r = await window.mugsy.apps.check(a.id);
        if (r.status === "signin") {
          setBusy((b) => ({
            ...b,
            [a.id]: "Finish signing in on the page that opened…",
          }));
          const s = await window.mugsy.apps.signIn(a.id);
          if (!s.ok) {
            setMsg((m) => ({ ...m, [a.id]: { ok: false, text: s.message } }));
            return;
          }
          r = await window.mugsy.apps.check(a.id);
        }
        setMsg((m) => ({
          ...m,
          [a.id]: {
            ok: r.status === "ready",
            text:
              r.status === "ready"
                ? `Connected — ${a.name} is ready to work.`
                : r.message,
          },
        }));
      },
    );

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

  if (!apps)
    return (
      <p className="text-sm text-ink-soft">Loading the list of AI apps…</p>
    );

  return (
    <div>
      <input
        className="mg-input mb-3 text-sm"
        placeholder={`Search ${apps.length} AI apps — Claude, Antigravity, Copilot, Kimi, Qwen…`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="grid gap-2.5 md:grid-cols-1 xl:grid-cols-2">
        {shown.map((a) => {
          const working = busy[a.id];
          const m = msg[a.id];
          return (
            <li
              key={a.id}
              className={`rounded-2xl border-[2.5px] p-3 transition ${a.enabled ? "border-outline bg-card" : "border-outline/30 bg-sunken"}`}
            >
              <div className="flex items-start gap-3">
                <span className="mg-tile h-10 w-10 shrink-0 rounded-xl">
                  {a.icon ? (
                    <img src={a.icon} alt="" className="h-5 w-5 dark:invert" />
                  ) : (
                    <span className="text-sm font-black">
                      {a.name.slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-extrabold">{a.name}</span>
                    {a.enabled ? (
                      <span
                        className={
                          a.status === "ready" ? "mg-badge-live" : "mg-badge"
                        }
                      >
                        {a.status === "ready"
                          ? "Ready"
                          : a.status === "signin"
                            ? "Sign in needed"
                            : a.status === "error"
                              ? "Problem"
                              : "Added"}
                      </span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2 block text-xs text-ink-soft">
                    {a.description}
                  </span>
                  {a.note ? (
                    <span className="mt-1 block text-xs font-semibold text-ink">
                      {a.note}
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {working ? (
                  <span className="flex items-center gap-2 text-xs font-bold text-ink-soft">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-outline/25 border-t-accent" />{" "}
                    {working}
                  </span>
                ) : a.via === null ? (
                  <span className="text-xs text-ink-soft">
                    No version for this computer.
                  </span>
                ) : a.needs ? (
                  <>
                    <span className="text-xs text-ink-soft">
                      Needs {a.needs} installed first.
                    </span>
                    <button
                      className="mg-btn px-3 py-1 text-xs"
                      onClick={() =>
                        window.mugsy.os.openExternal(
                          "https://docs.astral.sh/uv/getting-started/installation/",
                        )
                      }
                    >
                      Get {a.needs}
                    </button>
                  </>
                ) : !a.enabled ? (
                  <button
                    className="mg-btn-primary px-3 py-1 text-xs"
                    onClick={() => connect(a)}
                  >
                    Connect
                  </button>
                ) : (
                  <>
                    {a.status !== "ready" ? (
                      <button
                        className="mg-btn-primary px-3 py-1 text-xs"
                        onClick={() => (a.installed ? signIn(a) : connect(a))}
                      >
                        {a.installed ? "Sign in" : "Connect"}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-bold text-ink">
                        <IconCheck size={14} /> Connected
                      </span>
                    )}
                    <button
                      className="mg-btn px-3 py-1 text-xs"
                      onClick={() => check(a)}
                    >
                      Check
                    </button>
                    <button
                      className="mg-btn-ghost px-2 py-1 text-xs"
                      onClick={() => remove(a)}
                    >
                      Remove
                    </button>
                  </>
                )}
                {a.website ? (
                  <button
                    className="mg-btn-ghost ml-auto px-2 py-1 text-xs"
                    onClick={() => window.mugsy.os.openExternal(a.website!)}
                  >
                    About
                  </button>
                ) : null}
              </div>
              {working && login[a.id] ? (
                <LoginBox
                  output={login[a.id]}
                  reply={reply}
                  setReply={setReply}
                  onSend={() => {
                    void window.mugsy.apps.loginInput(a.id, reply);
                    setReply("");
                  }}
                  onCancel={() => window.mugsy.apps.loginCancel(a.id)}
                  onTerminal={() => {
                    void window.mugsy.apps.loginCancel(a.id);
                    void window.mugsy.apps.loginTerminal(a.id);
                  }}
                />
              ) : null}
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
        <button
          className="mg-btn mt-3 w-full text-sm"
          onClick={() => setAll(true)}
        >
          Show all {apps.length} AI apps
        </button>
      ) : null}
      <p className="mg-hint mt-2">
        Click Connect, sign in on the AI's own page, done — nothing else to
        install. Apps come from the official Agent Client Protocol list (the one
        Zed and JetBrains use). Mugsy runs each app's own program inside its own
        folder and never sees your password or copies your sign-in.
      </p>
    </div>
  );
}

/** What the app's sign-in prints (usually a code and a link), with a box to type replies. */
function LoginBox({
  output,
  reply,
  setReply,
  onSend,
  onCancel,
  onTerminal,
}: {
  output: string;
  reply: string;
  setReply: (v: string) => void;
  onSend: () => void;
  onCancel: () => void;
  onTerminal: () => void;
}) {
  const links = [
    ...new Set(output.match(/https:\/\/[^\s"'<>)\]]+/g) ?? []),
  ].slice(0, 2);
  return (
    <div className="mt-2 rounded-xl border-2 border-outline bg-sunken p-2.5">
      <p className="mb-1.5 text-xs font-bold">
        Sign-in steps from the app — a sign-in page opens in your browser. If it
        shows a code, it's below.
      </p>
      <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-card p-2 font-mono text-[11px] leading-snug">
        {output.trim()}
      </pre>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {links.map((u) => (
          <button
            key={u}
            className="mg-btn px-2.5 py-1 text-xs"
            onClick={() => window.mugsy.os.openExternal(u)}
          >
            Open sign-in page
          </button>
        ))}
        <form
          className="flex min-w-[180px] flex-1 gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            onSend();
          }}
        >
          <input
            className="mg-input flex-1 py-1 text-xs"
            placeholder="Type a reply if it asks (then Enter)"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
        </form>
        <button className="mg-btn-ghost px-2 py-1 text-xs" onClick={onCancel}>
          Cancel
        </button>
        <button
          className="mg-btn-ghost px-2 py-1 text-xs"
          onClick={onTerminal}
          title="Open the same sign-in in a terminal window"
        >
          Use a terminal
        </button>
      </div>
    </div>
  );
}
