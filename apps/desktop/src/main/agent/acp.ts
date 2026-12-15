/**
 * A small Agent Client Protocol (ACP v1) client: starts an AI app, hands it a task,
 * streams its progress into the chat, and answers its permission questions.
 * Spec: agentclientprotocol.com/protocol/v1
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { app, shell } from "electron";
import { launchSpec, openTerminal, setAppStatus, type LaunchSpec } from "./apps";

type Json = Record<string, unknown>;

export class AcpError extends Error {
  constructor(
    public kind: "auth" | "limit" | "crash" | "missing" | "other",
    message: string,
  ) {
    super(message);
  }
}

interface RpcError {
  code: number;
  message: string;
  data?: unknown;
}

/** One running AI app, speaking JSON-RPC over its stdin/stdout. */
export class AcpClient {
  private proc: ChildProcess;
  private buf = "";
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: Json) => void; reject: (e: Error) => void }>();
  private stderrTail = "";
  exited = false;
  authMethods: Json[] = [];
  agentName = "";
  onNotification: (method: string, params: Json) => void = () => {};
  /** what the app last said about its sign-in ("auth/status_update"), if it says anything */
  authState: "signed-in" | "signed-out" | null = null;
  private authWaiters: (() => void)[] = [];

  private noteAuth(method: string, params: Json) {
    if (!/auth\/status_update$/.test(method)) return;
    const st = String((params.state as string | undefined) ?? ((params.authStatus as Json | undefined)?.kind as string | undefined) ?? "");
    if (/^(unauthenticated|none|signed.?out|logged.?out)$/i.test(st)) this.authState = "signed-out";
    else if (st) this.authState = "signed-in";
    for (const w of this.authWaiters.splice(0)) w();
  }

  /** wait a moment for the app to say whether it's signed in (apps that don't say anything: null) */
  async authSettled(ms: number) {
    if (this.authState) return this.authState;
    await new Promise<void>((r) => {
      const t = setTimeout(r, ms);
      this.authWaiters.push(() => {
        clearTimeout(t);
        r();
      });
    });
    return this.authState;
  }
  onRequest: (method: string, params: Json) => Promise<Json> = async (m) => {
    throw Object.assign(new Error(`Method not found: ${m}`), { code: -32601 });
  };

  constructor(spec: LaunchSpec, cwd: string) {
    this.proc = spawn(spec.command, spec.args, {
      cwd,
      env: { ...process.env, ...spec.env },
      shell: spec.shell,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.proc.stdout!.setEncoding("utf8");
    this.proc.stdout!.on("data", (chunk: string) => this.read(chunk));
    this.proc.stderr!.setEncoding("utf8");
    this.proc.stderr!.on("data", (chunk: string) => (this.stderrTail = (this.stderrTail + chunk).slice(-4000)));
    const die = (why: string) => {
      if (this.exited) return;
      this.exited = true;
      const tail = this.stderrTail.trim().split("\n").slice(-3).join(" ").slice(0, 300);
      for (const p of this.pending.values()) p.reject(new AcpError("crash", `${why}${tail ? `: ${tail}` : ""}`));
      this.pending.clear();
    };
    this.proc.on("error", (e) => die(`Couldn't start the app (${e.message})`));
    this.proc.on("exit", (code) => die(`The app closed unexpectedly (exit ${code ?? "?"})`));
  }

  private read(chunk: string) {
    this.buf += chunk;
    let i: number;
    while ((i = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, i).trim();
      this.buf = this.buf.slice(i + 1);
      if (!line.startsWith("{")) continue; // some apps print banners
      let msg: { id?: number | string; method?: string; params?: Json; result?: Json; error?: RpcError };
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.method && msg.id !== undefined) void this.answer(msg.id, msg.method, msg.params ?? {});
      else if (msg.method) {
        this.noteAuth(msg.method, msg.params ?? {});
        this.onNotification(msg.method, msg.params ?? {});
      }
      else if (typeof msg.id === "number" && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(Object.assign(new Error(msg.error.message || "Error"), { code: msg.error.code, data: msg.error.data }));
        else p.resolve(msg.result ?? {});
      }
    }
  }

  private async answer(id: number | string, method: string, params: Json) {
    try {
      const result = await this.onRequest(method, params);
      this.write({ jsonrpc: "2.0", id, result });
    } catch (e) {
      this.write({ jsonrpc: "2.0", id, error: { code: (e as { code?: number }).code ?? -32603, message: (e as Error).message } });
    }
  }

  private write(msg: unknown) {
    if (!this.exited) this.proc.stdin!.write(JSON.stringify(msg) + "\n");
  }

  request(method: string, params: Json, timeoutMs = 0): Promise<Json> {
    if (this.exited) return Promise.reject(new AcpError("crash", "The app isn't running."));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const t = timeoutMs ? setTimeout(() => (this.pending.delete(id), reject(new AcpError("other", `${method} took too long.`))), timeoutMs) : null;
      this.pending.set(id, {
        resolve: (v) => (t && clearTimeout(t), resolve(v)),
        reject: (e) => (t && clearTimeout(t), reject(e)),
      });
      this.write({ jsonrpc: "2.0", id, method, params });
    });
  }

  notify(method: string, params: Json) {
    this.write({ jsonrpc: "2.0", method, params });
  }

  async initialize() {
    const r = await this.request(
      "initialize",
      {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false, auth: { terminal: true } },
        clientInfo: { name: "muggo", title: "Muggo", version: app.getVersion() },
      },
      120_000, // npx may download the app the first time
    );
    this.authMethods = (r.authMethods as Json[]) ?? [];
    this.agentName = String((r.agentInfo as Json | undefined)?.title ?? (r.agentInfo as Json | undefined)?.name ?? "");
    return r;
  }

  close() {
    if (this.exited) return;
    this.exited = true;
    try {
      this.proc.stdin?.end();
      this.proc.kill();
    } catch {
      /* already gone */
    }
  }
}

/* ------------------------------ helpers -------------------------------- */

const LIMIT_RE = /rate.?limit|usage limit|quota|too many requests|\b429\b|credits? (exhausted|ran out)|limit (reached|exceeded)|out of (credits|usage)/i;
const AUTH_RE = /auth|sign.?in|log.?in|unauthori[sz]ed|\b401\b|credentials|api key/i;

export function classify(e: unknown): AcpError {
  if (e instanceof AcpError) return e;
  const code = (e as { code?: number }).code;
  const msg = (e as Error)?.message ?? String(e);
  if (code === -32000 || (code === undefined && AUTH_RE.test(msg) && !LIMIT_RE.test(msg))) return new AcpError("auth", "needs you to sign in first");
  if (LIMIT_RE.test(msg)) return new AcpError("limit", "reached its usage limit");
  return new AcpError("other", msg.slice(0, 300));
}

/** Pick the sign-in method that opens the browser (not "paste an API key"). */
/**
 * A few apps declare a sign-in command that only works in a real terminal window (a full-screen
 * text UI). Where the same app has a plain sign-in command that just prints a link and asks for
 * a code, use that one so the sign-in works inside Muggo.
 */
const PLAIN_LOGIN: Record<string, Record<string, string[]>> = {
  // Claude Code's own "auth login": opens claude.ai, then finishes by itself or takes a pasted code
  "claude-acp": { "claude-login": ["--cli", "auth", "login", "--claudeai"] },
};
const loginArgs = (appId: string, m: Json) => PLAIN_LOGIN[appId]?.[String(m.id)] ?? (m.args as string[] | undefined);

function bestAuth(methods: Json[]) {
  const agent = methods.filter((m) => !m.type || m.type === "agent");
  const nice = (m: Json) => /login|sign|account|oauth|browser|google|github|chatgpt|subscription/i.test(`${m.id} ${m.name}`);
  const keyish = (m: Json) => /api.?key|env|token/i.test(`${m.id} ${m.name}`);
  return {
    agent: agent.find((m) => nice(m) && !keyish(m)) ?? agent.find((m) => !keyish(m)),
    terminal: methods.find((m) => m.type === "terminal"),
  };
}

/* --------------------------- check & sign in --------------------------- */

const cwdDefault = () => app.getPath("home");

/** Starts the app and asks for a session: tells whether it's ready, needs sign-in, or is broken. */
export async function checkApp(appId: string): Promise<{ status: "ready" | "signin" | "error"; message: string }> {
  let c: AcpClient | null = null;
  try {
    c = new AcpClient(await launchSpec(appId), cwdDefault());
    await c.initialize();
    await c.request("session/new", { cwd: cwdDefault(), mcpServers: [] }, 90_000);
    // some apps (Claude) open a session fine while signed out and only fail on the first task,
    // but they do announce their sign-in state right away
    if ((await c.authSettled(2500)) === "signed-out") {
      setAppStatus(appId, "signin");
      return { status: "signin", message: "Not signed in yet — click Sign in." };
    }
    setAppStatus(appId, "ready");
    return { status: "ready", message: "Ready to work." };
  } catch (e) {
    const err = classify(e);
    if (err.kind === "auth") {
      setAppStatus(appId, "signin");
      return { status: "signin", message: "Signed out — click Sign in." };
    }
    setAppStatus(appId, "error");
    return { status: "error", message: err.message };
  } finally {
    c?.close();
  }
}

/* ----------------- sign-in that the app runs as a command ----------------- */

const logins = new Map<string, ChildProcess>();
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007|\r/g;

export const loginInput = (appId: string, text: string) => logins.get(appId)?.stdin?.write(text + "\n");
export const cancelLogin = (appId: string) => logins.get(appId)?.kill();

/**
 * Some apps sign in with a small command (e.g. "kimi --login": a device code + a web page).
 * Instead of opening a terminal window (often blocked on school/work computers), Muggo runs it
 * itself, shows what it prints, opens the sign-in page in the browser and lets the user type replies.
 */
async function runLogin(appId: string, spec: LaunchSpec, onOutput: (text: string) => void): Promise<{ ok: boolean; message: string }> {
  cancelLogin(appId);
  const p = spawn(spec.command, spec.args, {
    cwd: cwdDefault(),
    env: { ...process.env, ...spec.env, NO_COLOR: "1", FORCE_COLOR: "0", TERM: "dumb" },
    shell: spec.shell,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  logins.set(appId, p);
  const opened = new Set<string>();
  let appOpensBrowser = false;
  const onData = (d: Buffer) => {
    const text = d.toString("utf8").replace(ANSI, "");
    onOutput(text);
    // the app opens the page itself: just show the link (the "Open sign-in page" button) in case it didn't
    if (/opening (the |your )?browser/i.test(text)) appOpensBrowser = true;
    if (appOpensBrowser) return;
    for (const url of text.match(/https:\/\/[^\s"'<>)\]]+/g) ?? []) {
      if (opened.size < 2 && !opened.has(url)) {
        opened.add(url);
        void shell.openExternal(url);
      }
    }
  };
  p.stdout!.on("data", onData);
  p.stderr!.on("data", onData);
  return new Promise((resolve) => {
    const timer = setTimeout(() => p.kill(), 15 * 60_000);
    p.on("error", (e) => {
      clearTimeout(timer);
      logins.delete(appId);
      resolve({ ok: false, message: `Couldn't start the sign-in: ${e.message}` });
    });
    p.on("exit", (code) => {
      clearTimeout(timer);
      logins.delete(appId);
      resolve(code === 0 ? { ok: true, message: "Signed in." } : { ok: false, message: "The sign-in didn't finish. Try again." });
    });
  });
}

/** Opens the app's command sign-in in a real terminal window (fallback). */
export async function signInInTerminal(appId: string, title: string) {
  const c = new AcpClient(await launchSpec(appId), cwdDefault());
  try {
    await c.initialize();
    const t = c.authMethods.find((m) => m.type === "terminal");
    if (!t) throw new Error("This app doesn't have a terminal sign-in.");
    openTerminal(await launchSpec(appId, { appendArgs: t.args as string[] | undefined, env: t.env as Record<string, string> | undefined }), `Sign in to ${title}`);
  } finally {
    c.close();
  }
}

/** Runs the app's own sign-in: its browser sign-in, or its sign-in command shown inside Muggo. */
export async function signInApp(appId: string, title: string, onOutput: (text: string) => void = () => {}): Promise<{ ok: boolean; message: string }> {
  const c = new AcpClient(await launchSpec(appId), cwdDefault());
  try {
    await c.initialize();
    const { agent, terminal } = bestAuth(c.authMethods);
    if (agent) {
      await c.request("authenticate", { methodId: agent.id }, 10 * 60_000);
      setAppStatus(appId, "ready");
      return { ok: true, message: "Signed in." };
    }
    if (terminal) {
      c.close();
      let last = "";
      const r = await runLogin(appId, await launchSpec(appId, { appendArgs: loginArgs(appId, terminal), env: terminal.env as Record<string, string> | undefined }), (t) => {
        last = (last + t).slice(-600);
        onOutput(t);
      });
      if (!r.ok) return r;
      // some sign-in commands exit normally even when they failed: make sure it really worked
      const chk = await checkApp(appId);
      if (chk.status === "ready") return r;
      const why = last.trim().split("\n").filter(Boolean).pop() ?? "";
      return { ok: false, message: `The sign-in didn't finish.${why ? ` The app said: ${why.slice(0, 200)}` : ""}` };
    }
    if (!c.authMethods.length) return { ok: true, message: "This app didn't ask for a sign-in." };
    return { ok: false, message: `${title} only works with an API key, not an account sign-in. Pick another app, or paste a key under “Paste any API key”.` };
  } catch (e) {
    return { ok: false, message: classify(e).message };
  } finally {
    c.close();
  }
}

/* ------------------------------ sessions ------------------------------- */

/** Git Bash, which Claude Code uses on Windows to run "hooks" from its settings */
function hasGitBash() {
  if (process.platform !== "win32") return true;
  if (process.env.CLAUDE_CODE_GIT_BASH_PATH && existsSync(process.env.CLAUDE_CODE_GIT_BASH_PATH)) return true;
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs")];
  return roots.some((r) => r && existsSync(join(r, "Git", "bin", "bash.exe")));
}

/**
 * Extra session options for particular apps.
 * Claude: on Windows without Git Bash, hooks from Claude's own settings (written for bash) run in
 * PowerShell, usually fail, and Claude posts a warning about it into every chat. Turn them off there.
 */
function sessionExtras(appId: string): Json {
  if (appId === "claude-acp" && !hasGitBash()) return { _meta: { claudeCode: { options: { settings: { disableAllHooks: true } } } } };
  return {};
}

/** Notices an app prints for its own setup rather than for you (they're about its settings, not your task). */
export function hideAppNoise(text: string): string {
  return text.replace(/(^|\n)>?\s*\*\*Warning:\*\*\s*Git Bash wasn[’']t found[\s\S]*?(?=\n\s*\n|$)\n*/g, "$1").trimStart();
}

interface LiveSession {
  appId: string;
  client: AcpClient;
  sessionId: string;
  timer: NodeJS.Timeout;
}

const live = new Map<string, LiveSession>();
const IDLE_MS = 15 * 60_000;

export function closeAppSession(chatId: string) {
  const l = live.get(chatId);
  if (!l) return;
  clearTimeout(l.timer);
  l.client.close();
  live.delete(chatId);
}

export function closeAllAppSessions() {
  for (const id of [...live.keys()]) closeAppSession(id);
}

/** Reuse the chat's running app session, or start one. `fresh` = the app hasn't seen this conversation yet. */
export async function sessionFor(
  chatId: string,
  appId: string,
  cwd: string,
  mcpServer: Json,
  wire: (c: AcpClient) => void,
): Promise<{ s: LiveSession; fresh: boolean }> {
  const existing = live.get(chatId);
  if (existing && existing.appId === appId && !existing.client.exited) {
    clearTimeout(existing.timer);
    existing.timer = setTimeout(() => closeAppSession(chatId), IDLE_MS);
    wire(existing.client);
    return { s: existing, fresh: false };
  }
  closeAppSession(chatId);
  const client = new AcpClient(await launchSpec(appId), cwd);
  wire(client);
  try {
    await client.initialize();
    const r = await client.request("session/new", { cwd, mcpServers: [mcpServer], ...sessionExtras(appId) }, 120_000);
    const s: LiveSession = { appId, client, sessionId: String(r.sessionId), timer: setTimeout(() => closeAppSession(chatId), IDLE_MS) };
    live.set(chatId, s);
    setAppStatus(appId, "ready");
    return { s, fresh: true };
  } catch (e) {
    client.close();
    const err = classify(e);
    if (err.kind === "auth") setAppStatus(appId, "signin");
    throw err;
  }
}
