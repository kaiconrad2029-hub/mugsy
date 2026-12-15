/**
 * Edit these once you've pushed the repo to GitHub.
 * Installers are uploaded to GitHub Releases by .github/workflows/release.yml
 * with stable file names, so the "latest/download" links always work.
 */
export const GITHUB_REPO = "kaiconrad2029-hub/mugsy";
declare const __APP_VERSION__: string;
/** read from apps/desktop/package.json at build time (see vite.config.ts) */
export const VERSION = __APP_VERSION__;

const latest = (file: string) => `https://github.com/${GITHUB_REPO}/releases/latest/download/${file}`;

export const DOWNLOADS = {
  windows: { label: "Windows", note: "Windows 10/11 · 64-bit installer", file: latest("Muggo-Setup-win-x64.exe") },
  mac: {
    label: "macOS",
    note: "macOS 13+ · Apple Silicon (.dmg)",
    file: latest("Muggo-mac-arm64.dmg"),
    alt: { label: "Intel Mac", file: latest("Muggo-mac-x64.dmg") },
    // macOS 12: built on an older engine; one file for Intel and Apple-chip Macs
    older: { label: "Older Mac (macOS 12 Monterey)", file: latest("Muggo-mac-monterey-universal.dmg") },
  },
  linux: { label: "Linux", note: "AppImage · also .deb", file: latest("Muggo-linux-x64.AppImage"), alt: { label: ".deb package", file: latest("Muggo-linux-x64.deb") } },
} as const;

export type OsKey = keyof typeof DOWNLOADS;

export const REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases/latest`;

export function detectOs(): OsKey {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) return "mac";
  if (ua.includes("linux") || ua.includes("x11")) return "linux";
  return "windows";
}
