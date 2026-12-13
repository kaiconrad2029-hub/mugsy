import { IconBrowser, IconShield, MugHelperAvatar } from "@mugsy/brand";
import type { ChatSnapshot } from "@shared/types";
import { helperOf, useStore } from "../lib/store";

/**
 * Floating card for the (rare) moments Mugsy needs the user:
 *  - high-risk actions (permanent delete, sending email, checkout pages)
 *  - every write step when Autonomous Mode is OFF
 *  - human-only steps (2FA / CAPTCHA) in the browser
 */
export function ConfirmDock({ chat }: { chat: ChatSnapshot }) {
  const settings = useStore((s) => s.settings);
  const setDrawer = useStore((s) => s.setDrawer);
  const helper = helperOf(settings, chat.meta.helperId);
  const confirmations = chat.confirmations;
  const c = confirmations[0];
  if (!c) return null;

  const respond = (ok: boolean) => window.mugsy.agent.respond(chat.meta.id, c.id, ok);
  const high = c.kind === "high-risk";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-30 flex justify-center px-6">
      <div
        role="alertdialog"
        aria-labelledby="confirm-title"
        className="pointer-events-auto w-full max-w-xl animate-pop-in mg-card-strong p-5"
      >
        <div className="flex items-start gap-4">
          <div className="shrink-0">
            {c.kind === "human" ? (
              <span className="mg-tile h-14 w-14">
                <IconBrowser size={34} />
              </span>
            ) : high ? (
              <span className="mg-tile h-14 w-14">
                <IconShield size={34} />
              </span>
            ) : (
              <MugHelperAvatar variant={helper?.variant} state="idle" size={56} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-accent">
              {c.kind === "human" ? "Your turn" : high ? "High-risk action" : "Quick check"}
            </p>
            <h3 id="confirm-title" className="mt-0.5 text-lg font-extrabold leading-snug">
              {c.title}
            </h3>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-2xl bg-sunken p-3 font-sans text-sm text-ink-soft">
              {c.detail}
            </pre>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button className="mg-btn-primary" onClick={() => respond(true)} autoFocus>
                {c.approveLabel ?? "Allow"}
              </button>
              <button className="mg-btn" onClick={() => respond(false)}>
                {c.kind === "human" ? "Cancel task" : "No, skip it"}
              </button>
              {c.kind === "human" ? (
                <button className="mg-btn-ghost text-sm" onClick={() => setDrawer({ open: true, tab: "web" })}>
                  Show the page
                </button>
              ) : null}
              {confirmations.length > 1 ? <span className="mg-hint">+{confirmations.length - 1} more waiting</span> : null}
            </div>
            {high ? (
              <p className="mg-hint mt-3">You can turn these checks off in Settings → Automation &amp; Permissions.</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
