/**
 * AI apps on this computer: coding agents that speak the Agent Client Protocol (ACP),
 * listed in the official ACP registry (github.com/agentclientprotocol/registry) —
 * the same list Zed and JetBrains use. That includes Google Antigravity, Codex
 * (ChatGPT), Claude, Gemini CLI, GitHub Copilot, Kiro, Kimi Code, Qwen Code,
 * OpenCode, Cursor, Cline, Grok Build, Mistral Vibe, Factory Droid, Qoder and more.
 *
 * Mugsy runs each app's own, unmodified program and talks to it over ACP — the
 * supported way to use these apps from another interface. It never copies their
 * sign-in tokens. The user signs in through the app itself.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, delimiter, join } from "node:path";
import { app } from "electron";
import type { AiAppInfo, Settings } from "../../shared/types";
import { getSettings, updateSettings } from "../services/settings";
import bundled from "./acp-registry.json";

interface BinaryTarget {
  archive: string;
  sha256?: string;
  cmd: string;
  args?: string[];
  env?: Record<string, string>;
}
interface PkgTarget {
  package: string;
  args?: string[];
  env?: Record<string, string>;
}
export interface RegistryAgent {
  id: string;
  name: string;
  version: string;
  description: string;
  website?: string;
  repository?: string;
  icon?: string;
  iconData?: string;
  distribution: { binary?: Record<string, BinaryTarget>; npx?: PkgTarget; uvx?: PkgTarget; local?: { command: string; args?: string[] } };
}

export interface LaunchSpec {
  command: string;
  args: string[];
  env: Record<string, string>;
  /** Windows .cmd shims (npx) must go through the shell */
  shell: boolean;
}

const REGISTRY_URL = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";

/** short notes shown next to some apps */
const NOTES: Record<string, string> = {
  "claude-acp":
    "Anthropic counts Claude used from other apps separately from your Claude plan (it may use paid “extra usage”). An Anthropic API key also works.",
  "codex-acp": "Sign in with your ChatGPT account (Plus/Pro) or an OpenAI API key.",
  "antigravity-acp": "Google's own Antigravity agent. Sign in with your Google account.",
  gemini: "Sign in with Google — the free tier works.",
  "github-copilot-cli": "Sign in with GitHub — Copilot Free works.",
  kiro: "Sign in with your Kiro account.",
  "kimi-code": "Sign in with your Kimi account.",
};

/* -------------------------------- paths --------------------------------- */

const agentsDir = () => join(app.getPath("userData"), "ai-apps");

export function platformKey(): string {
  const os = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "windows" : "linux";
  const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
  return `${os}-${arch}`;
}

let pathCache: string | null = null;
/** GUI apps on macOS/Linux don't get the user's shell PATH; rebuild it so npx, uvx etc. are found */
export function userPath(): string {
  if (pathCache) return pathCache;
  const parts = new Set((process.env.PATH ?? "").split(delimiter).filter(Boolean));
  const home = homedir();
  if (process.platform === "win32") {
    for (const p of [join(process.env.APPDATA ?? "", "npm"), join(process.env.ProgramFiles ?? "C:\\Program Files", "nodejs"), join(home, ".local", "bin")]) parts.add(p);
  } else {
    try {
      const shell = process.env.SHELL || "/bin/bash";
      const r = spawnSync(shell, ["-ilc", 'printf "%s" "$PATH"'], { encoding: "utf8", timeout: 4000 });
      for (const p of String(r.stdout || "").split(":")) if (p) parts.add(p);
    } catch {
      /* use what we have */
    }
    for (const p of ["/opt/homebrew/bin", "/usr/local/bin", join(home, ".local/bin"), join(home, ".npm-global/bin"), join(home, ".volta/bin"), join(home, ".bun/bin"), join(home, ".cargo/bin")])
      parts.add(p);
  }
  pathCache = [...parts].join(delimiter);
  return pathCache;
}

export function findCommand(name: string): string | null {
  const exts = process.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  for (const dir of userPath().split(delimiter)) {
    for (const ext of exts) {
      const p = join(dir, name + ext);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

/* ------------------------------- registry -------------------------------- */

let live: { at: number; agents: RegistryAgent[] } | null = null;

// developers: MUGSY_ACP_TEST_REGISTRY=/path/registry.json (agents may use distribution.local = { command, args })
const TEST_REGISTRY = process.env.MUGSY_ACP_TEST_REGISTRY;

export async function registry(): Promise<RegistryAgent[]> {
  if (TEST_REGISTRY) {
    live = { at: Date.now(), agents: (JSON.parse(await readFile(TEST_REGISTRY, "utf8")) as { agents: RegistryAgent[] }).agents };
    return live.agents;
  }
  if (live && Date.now() - live.at < 6 * 3600_000) return live.agents;
  const cacheFile = join(agentsDir(), "registry.json");
  const icons = new Map((bundled.agents as RegistryAgent[]).map((a) => [a.id, a.iconData]));
  let agents: RegistryAgent[] | null = null;
  try {
    const r = await fetch(REGISTRY_URL, { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      agents = ((await r.json()) as { agents: RegistryAgent[] }).agents;
      await mkdir(agentsDir(), { recursive: true });
      await writeFile(cacheFile, JSON.stringify({ agents }), "utf8");
    }
  } catch {
    /* offline: use the cached copy or the one shipped with Mugsy */
  }
  if (!agents) {
    try {
      agents = (JSON.parse(await readFile(cacheFile, "utf8")) as { agents: RegistryAgent[] }).agents;
    } catch {
      agents = bundled.agents as RegistryAgent[];
    }
  }
  agents = agents.map((a) => ({ ...a, iconData: a.iconData ?? icons.get(a.id) }));
  live = { at: Date.now(), agents };
  return agents;
}

export function appName(id: string): string {
  const all = live?.agents ?? (bundled.agents as RegistryAgent[]);
  return all.find((a) => a.id === id)?.name ?? id;
}

function howToRun(a: RegistryAgent): { via: AiAppInfo["via"]; target?: BinaryTarget | PkgTarget } {
  if (TEST_REGISTRY && a.distribution.local) return { via: "download", target: { archive: "", cmd: a.distribution.local.command, args: a.distribution.local.args } };
  const bin = a.distribution.binary?.[platformKey()];
  if (bin) return { via: "download", target: bin };
  if (a.distribution.npx) return { via: "npx", target: a.distribution.npx };
  if (a.distribution.uvx) return { via: "uvx", target: a.distribution.uvx };
  return { via: null };
}

const installDir = (a: RegistryAgent) => join(agentsDir(), a.id, a.version.replace(/[^\w.-]/g, "_"));

/* ---------------------------- status for the UI --------------------------- */

const statusCache = new Map<string, AiAppInfo["status"]>();
export const setAppStatus = (id: string, st: AiAppInfo["status"]) => statusCache.set(id, st);

export async function listApps(s: Settings = getSettings()): Promise<AiAppInfo[]> {
  const agents = await registry();
  const hasNpx = Boolean(findCommand("npx"));
  const hasUvx = Boolean(findCommand("uvx"));
  return agents
    .map((a) => {
      const { via, target } = howToRun(a);
      const installed =
        via === "download" ? existsSync(TEST_REGISTRY && a.distribution.local ? a.distribution.local.command : join(installDir(a), (target as BinaryTarget).cmd)) : via === "npx" ? hasNpx : via === "uvx" ? hasUvx : false;
      return {
        id: a.id,
        name: a.name,
        description: a.description,
        version: a.version,
        icon: a.iconData,
        website: a.website ?? a.repository,
        via,
        installed,
        needs: via === "npx" && !hasNpx ? "Node.js" : via === "uvx" && !hasUvx ? "uv (Python)" : undefined,
        enabled: s.providerOrder.includes(`app:${a.id}`),
        status: statusCache.get(a.id),
        note: NOTES[a.id],
      } satisfies AiAppInfo;
    })
    .sort((x, y) => Number(y.enabled) - Number(x.enabled) || Number(Boolean(NOTES[y.id])) - Number(Boolean(NOTES[x.id])) || x.name.localeCompare(y.name));
}

/* ------------------------------- install --------------------------------- */

/** Download (and check) an app's official build into Mugsy's folder. npx/uvx apps download themselves on first run. */
export async function installApp(id: string, onProgress: (text: string) => void = () => {}): Promise<void> {
  const a = (await registry()).find((x) => x.id === id);
  if (!a) throw new Error("That AI app isn't in the registry any more.");
  const { via, target } = howToRun(a);
  if (via === null) throw new Error(`${a.name} doesn't have a version for this computer.`);
  if (via !== "download" || (TEST_REGISTRY && a.distribution.local)) return; // npx / uvx fetch the app on first launch
  const t = target as BinaryTarget;
  const dir = installDir(a);
  if (existsSync(join(dir, t.cmd))) return;
  if (!/^https:\/\//.test(t.archive)) throw new Error("Refusing to download over an insecure connection.");

  onProgress(`Downloading ${a.name}…`);
  const res = await fetch(t.archive);
  if (!res.ok) throw new Error(`Download failed (${res.status}).`);
  const data = Buffer.from(await res.arrayBuffer());
  if (t.sha256) {
    const sum = createHash("sha256").update(data).digest("hex");
    if (sum.toLowerCase() !== t.sha256.toLowerCase()) throw new Error("The download didn't match its published checksum, so it wasn't installed.");
  }
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const name = basename(new URL(t.archive).pathname);
  const isArchive = /\.(zip|tar\.gz|tgz|tar\.bz2|tbz2)$/i.test(name);
  onProgress(`Unpacking ${a.name}…`);
  if (isArchive) {
    const file = join(dir, name);
    await writeFile(file, data);
    // tar ships with Windows 10+, macOS and Linux, and also reads .zip on Windows/macOS
    const r =
      /\.zip$/i.test(name) && process.platform === "linux"
        ? spawnSync("unzip", ["-q", "-o", file, "-d", dir], { encoding: "utf8" })
        : spawnSync("tar", ["-xf", file, "-C", dir], { encoding: "utf8" });
    await rm(file, { force: true });
    if (r.status !== 0) throw new Error(`Couldn't unpack ${a.name}: ${(r.stderr || r.error?.message || "unknown error").slice(0, 200)}`);
  } else {
    await writeFile(join(dir, t.cmd.replace(/^\.\//, "")), data);
  }
  const exe = join(dir, t.cmd);
  if (!existsSync(exe)) throw new Error(`${a.name} was downloaded, but its program wasn't where the registry said.`);
  if (process.platform !== "win32") await chmod(exe, 0o755);
}

export async function uninstallApp(id: string): Promise<void> {
  await rm(join(agentsDir(), id), { recursive: true, force: true });
}

/** How to start the app in ACP mode (optionally with different args, e.g. for terminal sign-in). */
export async function launchSpec(id: string, override?: { args?: string[]; env?: Record<string, string> }): Promise<LaunchSpec> {
  const a = (await registry()).find((x) => x.id === id);
  if (!a) throw new Error("That AI app isn't in the registry any more.");
  const { via, target } = howToRun(a);
  const env = { PATH: userPath(), ...(target?.env ?? {}), ...(override?.env ?? {}) };
  if (via === "download") {
    const t = target as BinaryTarget;
    const exe = TEST_REGISTRY && a.distribution.local ? t.cmd : join(installDir(a), t.cmd);
    if (!existsSync(exe)) throw new Error(`${a.name} isn't set up yet — click Set up in Settings → AI brain.`);
    return { command: exe, args: override?.args ?? t.args ?? [], env, shell: false };
  }
  if (via === "npx" || via === "uvx") {
    const t = target as PkgTarget;
    const tool = findCommand(via);
    if (!tool) throw new Error(`${a.name} needs ${via === "npx" ? "Node.js (nodejs.org)" : "uv (docs.astral.sh/uv)"} installed on this computer.`);
    const pre = via === "npx" ? ["-y", t.package] : [t.package];
    return { command: tool, args: [...pre, ...(override?.args ?? t.args ?? [])], env, shell: process.platform === "win32" };
  }
  throw new Error(`${a.name} doesn't have a version for this computer.`);
}

export async function setAppEnabled(id: string, on: boolean): Promise<Settings> {
  const s = getSettings();
  const key = `app:${id}` as const;
  const order = s.providerOrder.filter((p) => p !== key);
  // a newly added app goes first: the user just picked it
  return updateSettings({ providerOrder: on ? [key, ...order] : order });
}

/** Opens a terminal window running the app's own sign-in (ACP "terminal" auth). */
export function openTerminal(spec: LaunchSpec, title: string) {
  const q = (a: string) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  const line = [spec.command, ...spec.args].map(q).join(" ");
  const env = { ...process.env, ...spec.env };
  if (process.platform === "win32") {
    spawn("cmd.exe", ["/c", "start", `"${title}"`, "cmd", "/k", line], { env, detached: true, shell: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    const envs = Object.entries(spec.env)
      .map(([k, v]) => `export ${k}=${q(v)};`)
      .join(" ");
    const script = `tell application "Terminal" to do script ${JSON.stringify(`${envs} ${line}`)}`;
    spawn("osascript", ["-e", script, "-e", 'tell application "Terminal" to activate'], { detached: true, stdio: "ignore" }).unref();
  } else {
    for (const term of ["x-terminal-emulator", "gnome-terminal", "konsole", "xterm"]) {
      if (!findCommand(term)) continue;
      const args = term === "gnome-terminal" ? ["--", "bash", "-lc", `${line}; exec bash`] : ["-e", `bash -lc '${line.replace(/'/g, "'\\''")}; exec bash'`];
      spawn(term, args, { env, detached: true, stdio: "ignore" }).unref();
      return;
    }
    throw new Error(`Open a terminal and run: ${line}`);
  }
}
