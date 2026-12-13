import { homedir } from "node:os";
import { isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import { app } from "electron";
import { getSettings } from "./settings";

const KNOWN: Record<string, () => string> = {
  downloads: () => app.getPath("downloads"),
  desktop: () => app.getPath("desktop"),
  documents: () => app.getPath("documents"),
  pictures: () => app.getPath("pictures"),
  music: () => app.getPath("music"),
  videos: () => app.getPath("videos"),
  home: () => homedir(),
};

/**
 * Resolve user/LLM-supplied paths: "~/x", "Downloads/x", absolute paths.
 * Relative paths are resolved from the home folder.
 */
export function resolveUserPath(p: string): string {
  let s = (p ?? "").trim().replace(/^["']|["']$/g, "");
  if (!s) throw new Error("Path is empty.");
  if (s === "~") return homedir();
  if (s.startsWith("~/") || s.startsWith("~\\")) s = join(homedir(), s.slice(2));
  if (!isAbsolute(s)) {
    const [first, ...rest] = s.split(/[\\/]/);
    const known = KNOWN[first.toLowerCase()];
    s = known ? join(known(), ...rest) : join(homedir(), s);
  }
  return normalize(resolve(s));
}

const inside = (child: string, parent: string) => {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

/** Throws unless the path is inside one of Settings → Allowed folders. */
export function assertAllowed(absPath: string): string {
  const roots = getSettings().allowedFolders.map((r) => resolveUserPath(r));
  const caseInsensitive = process.platform === "win32" || process.platform === "darwin";
  const norm = (x: string) => (caseInsensitive ? x.toLowerCase() : x);
  if (!roots.some((r) => inside(norm(absPath), norm(r)))) {
    throw new Error(
      `"${absPath}" is outside Mugsy's allowed folders (${roots.join(", ")}). ` +
        "Ask the user to add it in Settings → Automation & Permissions.",
    );
  }
  const blocked = [`${sep}.ssh`, `${sep}.gnupg`, `${sep}Library${sep}Keychains`, `${sep}AppData${sep}Roaming${sep}Microsoft${sep}Credentials`];
  if (blocked.some((b) => absPath.includes(b))) throw new Error("That location holds credentials and is off-limits.");
  return absPath;
}

export const safePath = (p: string) => assertAllowed(resolveUserPath(p));
