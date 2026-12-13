import { IconBrowser, IconChevron, IconFolder, IconGlobe, IconX } from "@mugsy/brand";
import type { ChatSnapshot } from "@shared/types";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "../lib/store";

const OP_LABEL: Record<string, string> = {
  moved: "Moved",
  deleted: "Deleted",
  trashed: "Trashed",
  created: "Created",
  read: "Read",
};

const base = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

/** Right-hand panel: the files this chat touched, and this chat's own built-in browser tab. */
export function RightDrawer({ chat, covered }: { chat: ChatSnapshot; covered: boolean }) {
  const drawer = useStore((s) => s.drawer);
  const setDrawer = useStore((s) => s.setDrawer);
  const tab = drawer.tab;

  if (!drawer.open) {
    return (
      <div className="no-drag absolute right-3 top-4 z-10 flex flex-col gap-2">
        <button onClick={() => setDrawer({ open: true, tab: "files" })} title="Show files" className="mg-tile h-11 w-11 transition hover:-translate-y-0.5">
          <IconFolder size={22} />
        </button>
        <button
          onClick={() => setDrawer({ open: true, tab: "web" })}
          title="Show this chat's browser"
          className="mg-tile relative h-11 w-11 transition hover:-translate-y-0.5"
        >
          <IconGlobe size={22} />
          {chat.browser.open ? <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-outline bg-accent" /> : null}
        </button>
      </div>
    );
  }

  return (
    <aside
      className={`flex shrink-0 flex-col border-l-[3px] border-outline bg-card transition-[width] duration-200 ${
        tab === "web" ? (drawer.wide ? "w-[min(62vw,980px)]" : "w-[clamp(340px,calc(100vw-292px-560px),640px)]") : "w-[320px]"
      }`}
    >
      <div className="flex items-center gap-2 px-4 pb-3 pt-5">
        <div className="inline-flex flex-1 gap-1 rounded-2xl border-[2.5px] border-outline bg-sunken p-1">
          {(["files", "web"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setDrawer({ tab: t })}
              className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-sm font-bold ${
                tab === t ? "bg-accent text-on-accent shadow-pop-sm" : "text-ink-soft"
              }`}
            >
              {t === "files" ? <IconFolder size={18} /> : <IconGlobe size={18} />}
              {t === "files" ? "Files" : "Web"}
              {t === "web" && chat.browser.loading ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" /> : null}
            </button>
          ))}
        </div>
        {tab === "web" ? (
          <button onClick={() => setDrawer({ wide: !drawer.wide })} title={drawer.wide ? "Narrower" : "Wider"} className="mg-btn-ghost px-2">
            <IconChevron size={18} className={drawer.wide ? "" : "rotate-180"} />
          </button>
        ) : null}
        <button onClick={() => setDrawer({ open: false })} title="Hide panel" className="mg-btn-ghost px-2">
          <IconX size={16} />
        </button>
      </div>

      {tab === "files" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {chat.files.length ? (
            <ul className="space-y-2">
              {chat.files.map((f, i) => (
                <li key={i} className="mg-row animate-pop-in bg-canvas p-3">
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
            <Empty icon={<IconFolder size={44} />} text="Files this helper reads, moves or tidies in this chat show up here." />
          )}
        </div>
      ) : (
        <WebPanel chat={chat} covered={covered} />
      )}
    </aside>
  );
}

function WebPanel({ chat, covered }: { chat: ChatSnapshot; covered: boolean }) {
  const id = chat.meta.id;
  const b = chat.browser;
  const [addr, setAddr] = useState(b.url ?? "");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setAddr(b.url ?? "");
  }, [b.url, editing]);

  const go = (action: string) => void window.mugsy.browser.go(id, action);

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
      <form
        className="mb-2 flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const v = addr.trim();
          if (v) go(v);
          setEditing(false);
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <NavBtn title="Back" disabled={!b.open || !b.canGoBack} onClick={() => go("back")}>
          <IconChevron size={14} className="rotate-180" />
        </NavBtn>
        <NavBtn title="Forward" disabled={!b.open} onClick={() => go("forward")}>
          <IconChevron size={14} />
        </NavBtn>
        <NavBtn title="Reload" disabled={!b.open} onClick={() => go("reload")}>
          <span className={`text-base font-black leading-none ${b.loading ? "inline-block animate-spin" : ""}`}>↻</span>
        </NavBtn>
        <input
          className="mg-input min-w-0 flex-1 py-1.5 font-mono text-xs"
          value={addr}
          placeholder="Type a web address…"
          spellCheck={false}
          onFocus={(e) => {
            setEditing(true);
            e.currentTarget.select();
          }}
          onBlur={() => setEditing(false)}
          onChange={(e) => setAddr(e.target.value)}
        />
        {b.open ? (
          <NavBtn title="Close this chat's browser tab" onClick={() => void window.mugsy.browser.close(id)}>
            <IconX size={12} />
          </NavBtn>
        ) : null}
      </form>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-[2.5px] border-outline bg-sunken shadow-pop-sm">
        {b.open ? (
          <BrowserSlot chatId={id} hidden={covered} />
        ) : (
          <Empty
            icon={<IconBrowser size={44} />}
            text="When this helper browses the web, the page opens right here, inside Mugsy. You can click and scroll it yourself, too."
          />
        )}
      </div>
      {b.open ? <p className="mt-1.5 truncate px-1 text-xs font-semibold text-ink-soft">{b.title || "Loading…"}</p> : null}
    </div>
  );
}

/**
 * An empty box whose position is reported to the main process, which lays the chat's
 * real browser tab (a native view) exactly on top of it.
 */
function BrowserSlot({ chatId, hidden }: { chatId: string; hidden: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (hidden) {
      void window.mugsy.browser.hide(chatId);
      return;
    }
    let raf = 0;
    const report = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        void window.mugsy.browser.show(chatId, {
          x: Math.round(r.left),
          y: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
        });
      });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener("resize", report);
    // the drawer animates its width; re-measure once it settles
    const settle = setTimeout(report, 260);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      ro.disconnect();
      window.removeEventListener("resize", report);
      void window.mugsy.browser.hide(chatId);
    };
  }, [chatId, hidden]);

  return (
    <div ref={ref} className="absolute inset-0 grid place-items-center text-sm text-ink-soft">
      {hidden ? "The page is tucked away while a message is open." : null}
    </div>
  );
}

function NavBtn({ children, title, disabled, onClick }: { children: ReactNode; title: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border-2 border-outline bg-card transition hover:bg-accent-soft disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function Empty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 px-6 text-center">
      <div className="mg-tile h-20 w-20 rounded-3xl border-dashed">{icon}</div>
      <p className="text-sm text-ink-soft">{text}</p>
    </div>
  );
}
