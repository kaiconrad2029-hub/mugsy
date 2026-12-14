import { IconDownload } from "@mugsy/brand";
import { useState } from "react";
import { useStore } from "../lib/store";
import { Notice, Panel } from "./ui";

/** Settings → Updates: which version you have, and a button to check / restart / download. */
export function UpdatesPanel() {
  const update = useStore((s) => s.update);
  const [busy, setBusy] = useState(false);
  if (!update) return null;

  const line = (() => {
    switch (update.state) {
      case "checking":
        return "Checking for a new version…";
      case "none":
        return "You have the newest version.";
      case "downloading":
        return `Downloading Muggo ${update.version}… ${update.percent ?? 0}%`;
      case "ready":
        return `Muggo ${update.version} is downloaded. Restart to use it, or it installs next time you quit.`;
      case "available":
        return `Muggo ${update.version} is out. Download it from the website and open it to update.`;
      case "unsupported":
        return update.message ?? "";
      default:
        return update.canInstall
          ? "Muggo checks for new versions by itself and installs them for you."
          : "Muggo checks for new versions by itself and tells you when one is out.";
    }
  })();

  return (
    <Panel title="Updates" subtitle={`You have Muggo ${update.current}.`} icon={<IconDownload size={30} />}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm">{line}</p>
        {update.state === "ready" || update.state === "available" ? (
          <button className="mg-btn-primary text-sm" onClick={() => void window.mugsy.update.install()}>
            {update.state === "ready" ? "Restart and update" : `Download Muggo ${update.version}`}
          </button>
        ) : update.state !== "unsupported" ? (
          <button
            className="mg-btn text-sm"
            disabled={busy || update.state === "checking" || update.state === "downloading"}
            onClick={async () => {
              setBusy(true);
              await window.mugsy.update.check();
              setBusy(false);
            }}
          >
            {update.state === "checking" || busy ? "Checking…" : "Check for updates"}
          </button>
        ) : null}
      </div>
      {update.state === "error" && update.message ? (
        <div className="mt-3">
          <Notice tone="warn">{update.message}</Notice>
        </div>
      ) : null}
    </Panel>
  );
}
