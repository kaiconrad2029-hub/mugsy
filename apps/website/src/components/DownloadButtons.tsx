import { IconDownload } from "@mugsy/brand";
import { useMemo } from "react";
import { DOWNLOADS, RELEASES_URL, detectOs, type OsKey } from "../config";

const ORDER: OsKey[] = ["windows", "mac", "linux"];

export function DownloadButtons({ compact = false }: { compact?: boolean }) {
  const os = useMemo(detectOs, []);
  const others = ORDER.filter((k) => k !== os);
  const main = DOWNLOADS[os];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-stretch justify-center gap-3">
        <a href={main.file} className="mg-btn-primary px-6 py-4 text-lg">
          <IconDownload size={26} />
          <span className="text-left leading-tight">
            Download Muggo Free for {main.label}
            {!compact ? <span className="block text-xs font-semibold opacity-85">{main.note}</span> : null}
          </span>
        </a>
        {others.map((k) => (
          <a key={k} href={DOWNLOADS[k].file} className="mg-btn px-5 py-4">
            <IconDownload size={22} />
            <span className="text-left leading-tight">
              {DOWNLOADS[k].label}
              {!compact ? <span className="block text-xs font-semibold text-ink-soft">{DOWNLOADS[k].note}</span> : null}
            </span>
          </a>
        ))}
      </div>
      {!compact ? (
        <p className="text-sm text-ink-soft">
          Also available:{" "}
          <a className="font-bold text-ink underline decoration-accent decoration-2 underline-offset-2" href={DOWNLOADS.mac.alt.file}>
            Intel Mac
          </a>{" "}
          ·{" "}
          <a className="font-bold text-ink underline decoration-accent decoration-2 underline-offset-2" href={DOWNLOADS.mac.older.file}>
            {DOWNLOADS.mac.older.label}
          </a>{" "}
          ·{" "}
          <a className="font-bold text-ink underline decoration-accent decoration-2 underline-offset-2" href={DOWNLOADS.linux.alt.file}>
            .deb
          </a>{" "}
          ·{" "}
          <a className="font-bold text-ink underline decoration-accent decoration-2 underline-offset-2" href={RELEASES_URL}>
            all releases
          </a>
        </p>
      ) : null}
    </div>
  );
}
