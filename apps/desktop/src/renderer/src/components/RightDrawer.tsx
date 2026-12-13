import { IconBrowser, IconChevron, IconFolder, IconGlobe } from "@mugsy/brand";
import { useState } from "react";
import { useStore } from "../lib/store";

const OP_LABEL: Record<string, string> = {
  moved: "Moved",
  deleted: "Deleted",
  trashed: "Trashed",
  created: "Created",
  read: "Read",
};

const base = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

export function RightDrawer() {
  const { drawerOpen, toggleDrawer, files, browser, setScreen } = useStore();
  const [tab, setTab] = useState<"files" | "web">("files");

  if (!drawerOpen) {
    return (
      <button
        onClick={toggleDrawer}
        title="Show files & web panel"
        className="no-drag absolute right-3 top-4 z-10 grid h-10 w-10 place-items-center rounded-2xl border-2 border-line bg-card shadow-soft transition hover:border-accent"
      >
        <IconFolder size={22} />
      </button>
    );
  }

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l-2 border-line bg-card">
      <div className="flex items-center gap-2 px-4 pb-3 pt-5">
        <div className="inline-flex flex-1 gap-1 rounded-2xl border-2 border-line bg-sunken p-1">
          {(["files", "web"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-sm font-bold ${
                tab === t ? "bg-card text-ink shadow-soft" : "text-ink-soft"
              }`}
            >
              {t === "files" ? <IconFolder size={18} /> : <IconGlobe size={18} />}
              {t === "files" ? "Files" : "Web"}
            </button>
          ))}
        </div>
        <button onClick={toggleDrawer} title="Hide panel" className="mg-btn-ghost px-2">
          <IconChevron size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {tab === "files" ? (
          files.length ? (
            <ul className="space-y-2">
              {files.map((f, i) => (
                <li key={i} className="rounded-2xl border-2 border-line bg-canvas p-3 animate-pop-in">
                  <div className="mb-1 flex items-center gap-2">
                    <span className={f.op === "read" ? "mg-badge" : "mg-badge-live"}>{OP_LABEL[f.op]}</span>
                    <span className="text-xs text-ink-soft">{new Date(f.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                  <button
                    onClick={() => window.mugsy.os.showItem(f.to ?? f.path)}
                    className="block w-full truncate text-left font-mono text-xs text-ink hover:text-accent"
                    title={f.to ? `${f.path} → ${f.to}` : f.path}
                  >
                    {base(f.path)}
                    {f.to ? <span className="text-ink-soft"> → {f.to.split(/[\\/]/).slice(-2).join("/")}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<IconFolder size={44} />} text="Files Mugsy reads, moves or tidies will show up here." />
          )
        ) : browser.open ? (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border-2 border-outline">
              {browser.screenshot ? <img src={browser.screenshot} alt="Live page" className="block w-full" /> : <div className="h-40 bg-sunken" />}
            </div>
            <div>
              <p className="truncate font-bold">{browser.title || "Untitled page"}</p>
              <p className="truncate font-mono text-xs text-ink-soft">{browser.url}</p>
            </div>
            <button className="mg-btn w-full text-sm" onClick={() => setScreen("activity")}>
              Open live view
            </button>
          </div>
        ) : (
          <Empty icon={<IconBrowser size={44} />} text="When Mugsy browses, a live preview of the page appears here." />
        )}
      </div>
    </aside>
  );
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 px-4 text-center">
      <div className="grid h-20 w-20 place-items-center rounded-3xl border-2 border-dashed border-line bg-sunken">{icon}</div>
      <p className="text-sm text-ink-soft">{text}</p>
    </div>
  );
}
