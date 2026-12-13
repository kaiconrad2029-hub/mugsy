import { IconBrowser, IconCheck, IconFolder, IconGlobe, IconSparkle, IconX } from "@mugsy/brand";
import { useState } from "react";
import { PageHeader } from "../components/ui";
import { useStore, type ActivityEntry } from "../lib/store";

const ICON: Record<ActivityEntry["icon"], React.ReactNode> = {
  tool: <IconSparkle size={20} />,
  ok: <IconCheck size={20} />,
  fail: <IconX size={16} />,
  file: <IconFolder size={20} />,
  web: <IconGlobe size={20} />,
  info: <IconSparkle size={20} />,
};

export function ActivityScreen() {
  const { browser, activity } = useStore();
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");

  const open = async (u?: string) => {
    setErr("");
    try {
      await window.mugsy.browser.open(u);
    } catch (e) {
      setErr(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(e));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        title="Live Browser & Activity"
        subtitle="Mugsy browses in its own separate browser profile. Watch it here, or jump in any time."
        right={
          browser.open ? (
            <span className="mg-badge-live">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Browser live
            </span>
          ) : null
        }
      />

      <div className="grid grid-cols-[1.6fr_1fr] gap-6">
        <section className="mg-card overflow-hidden">
          <div className="flex items-center gap-2 border-b-2 border-line bg-sunken px-4 py-3">
            <span className="flex gap-1.5">
              <span className="h-3 w-3 rounded-full bg-accent" />
              <span className="h-3 w-3 rounded-full bg-latte-200" />
              <span className="h-3 w-3 rounded-full bg-foam-300" />
            </span>
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (url.trim()) void open(url.trim());
              }}
            >
              <input
                className="mg-input py-1.5 font-mono text-sm"
                placeholder={browser.url ?? "example.com"}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <button className="mg-btn py-1.5 text-sm" type="submit">
                Go
              </button>
            </form>
          </div>
          <div className="bg-canvas p-4">
            {browser.open && browser.screenshot ? (
              <img src={browser.screenshot} alt={`Live view of ${browser.title}`} className="w-full rounded-2xl border-2 border-line" />
            ) : (
              <div className="grid aspect-[16/10] place-items-center rounded-2xl border-2 border-dashed border-line bg-sunken">
                <div className="flex flex-col items-center gap-3 text-center">
                  <IconBrowser size={64} />
                  <p className="max-w-xs text-sm text-ink-soft">No page open yet. Ask a helper to browse, or open a page yourself.</p>
                  <button className="mg-btn-primary" onClick={() => open()}>
                    Open Mugsy's browser
                  </button>
                </div>
              </div>
            )}
            {err ? <p className="mt-3 text-sm font-semibold text-accent">{err}</p> : null}
          </div>
          {browser.open ? (
            <div className="flex items-center gap-2 border-t-2 border-line px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{browser.title}</p>
              <button className="mg-btn py-1.5 text-sm" onClick={() => window.mugsy.browser.refresh()}>
                Refresh preview
              </button>
              <button className="mg-btn py-1.5 text-sm" onClick={() => window.mugsy.browser.close()}>
                Close browser
              </button>
            </div>
          ) : null}
        </section>

        <section className="mg-card flex max-h-[70vh] flex-col p-5">
          <h2 className="text-lg font-extrabold">Activity</h2>
          <p className="mb-4 text-sm text-ink-soft">Every step your helpers take, newest first.</p>
          <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {activity.length ? (
              activity.map((a) => (
                <li key={a.id} className="flex gap-3 rounded-2xl bg-sunken p-3">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-card">{ICON[a.icon]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{a.text}</span>
                    {a.detail ? <span className="block truncate font-mono text-xs text-ink-soft">{a.detail}</span> : null}
                  </span>
                  <time className="shrink-0 text-xs text-ink-soft">{new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                </li>
              ))
            ) : (
              <li className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-sm text-ink-soft">Nothing brewed yet today.</li>
            )}
          </ol>
        </section>
      </div>
    </div>
  );
}
