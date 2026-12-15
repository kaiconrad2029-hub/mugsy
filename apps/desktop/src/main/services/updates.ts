/**
 * Automatic updates.
 *
 * Muggo checks the latest GitHub release a little after it starts and then every few
 * hours, using the same download links as the website (no GitHub API, no account).
 *
 *  - Windows and the Linux AppImage: the new version downloads in the background; the app
 *    shows "Restart to update", and it is also installed whenever you next quit.
 *    The Windows installer is per-user, so this needs no admin rights.
 *  - macOS and the Linux .deb can't replace themselves without a paid Apple certificate /
 *    admin rights, so there the app just says a new version is out with a download button.
 */
import { app, shell } from "electron";
import updaterPkg from "electron-updater";
import type { UpdateStatus } from "../../shared/types";

const { autoUpdater } = updaterPkg;

const FEED = "https://github.com/kaiconrad2029-hub/mugsy/releases/latest/download";
/**
 * The "older Macs" build (macOS 12 Monterey) runs on Electron 43; Electron 44+ needs macOS 13.
 * Its download button goes straight to its own installer, never the normal Mac one.
 */
const OLDER_MAC = process.platform === "darwin" && Number(process.versions.electron.split(".")[0]) < 44;
export const DOWNLOAD_PAGE = OLDER_MAC ? `${FEED}/Muggo-mac-monterey-universal.dmg` : "https://muggo.wasmer.app/#download";
const EVERY = 4 * 60 * 60 * 1000;

/** Windows (per-user NSIS) and AppImage can install updates themselves */
const canInstall = () => process.platform === "win32" || (process.platform === "linux" && Boolean(process.env.APPIMAGE));

let status: UpdateStatus = { state: "idle", current: app.getVersion(), canInstall: false };
let notify: (s: UpdateStatus) => void = () => {};
let started = false;
let manual = false;

const set = (patch: Partial<UpdateStatus>) => {
  status = { ...status, ...patch };
  notify(status);
};

const friendly = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|net::ERR_|getaddrinfo|network/i.test(m)) return "Couldn't reach the update server. Check your internet, or download the new version from the website.";
  if (/404|Cannot find .*latest/i.test(m)) return "The newest version is still being built. Try again in a few minutes.";
  return "Couldn't check for updates right now. You can always get the newest version from the website.";
};

export const updateStatus = () => status;

export function startUpdates(onChange: (s: UpdateStatus) => void) {
  notify = onChange;
  if (started) return;
  started = true;
  const testFeed = process.env.MUGGO_UPDATE_FEED; // for testing against a local server
  if (!app.isPackaged && !testFeed) {
    set({ state: "unsupported", message: "Updates are checked in the installed app." });
    return;
  }
  set({ canInstall: canInstall() });
  if (testFeed) autoUpdater.forceDevUpdateConfig = true;
  autoUpdater.setFeedURL({ provider: "generic", url: testFeed || FEED });
  autoUpdater.autoDownload = canInstall();
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  // every version uses the same file names, so "the old file's blockmap" isn't reachable: always fetch the whole update
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.logger = null;

  autoUpdater.on("checking-for-update", () => set({ state: "checking", message: undefined }));
  autoUpdater.on("update-not-available", () => set({ state: "none", message: undefined, checkedAt: Date.now() }));
  autoUpdater.on("update-available", (info) =>
    set({ state: canInstall() ? "downloading" : "available", version: info.version, percent: 0, checkedAt: Date.now() }),
  );
  autoUpdater.on("download-progress", (p) => set({ state: "downloading", percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (info) => set({ state: "ready", version: info.version, percent: 100 }));
  autoUpdater.on("error", (e) => {
    if (testFeed) console.error("[update]", e);
    // a background check that fails stays quiet; only say something if you pressed the button
    // or an update was already on its way
    if (manual || status.state === "downloading") set({ state: "error", message: friendly(e) });
    else set({ state: status.version && status.state === "ready" ? "ready" : "idle" });
  });

  setTimeout(() => void checkForUpdates(false), 10_000);
  setInterval(() => void checkForUpdates(false), EVERY);
}

export async function checkForUpdates(byUser = true) {
  if (status.state === "unsupported" || status.state === "downloading" || status.state === "ready") return status;
  manual = byUser;
  try {
    const r = await autoUpdater.checkForUpdates();
    r?.downloadPromise?.catch(() => {}); // reported through the "error" event
    if (!r && byUser) set({ state: "error", message: "This copy of Muggo can't check for updates by itself. Get new versions from the website." });
  } catch (e) {
    if (byUser) set({ state: "error", message: friendly(e) });
  } finally {
    manual = false;
  }
  return status;
}

/** Restart into the downloaded version (Windows/AppImage), or open the download page */
export function installUpdate() {
  if (status.state === "ready") {
    // silent per-user install, then reopen Muggo
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return true;
  }
  void shell.openExternal(DOWNLOAD_PAGE);
  return false;
}
