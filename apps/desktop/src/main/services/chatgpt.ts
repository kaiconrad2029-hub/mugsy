/**
 * "Continue with ChatGPT": lets people use their ChatGPT Plus/Pro plan in Mugsy,
 * through OpenAI's official Sign in with ChatGPT flow for open-source apps
 * (developers.openai.com/siwc/token-sharing-open-source).
 *
 *  - Sign-in happens in the user's normal browser; Mugsy never sees their password.
 *  - The first sign-in registers Mugsy (client_id=dynamic_agent_client) and OpenAI
 *    issues a client ID for this computer, which we keep for later sign-ins.
 *  - Tokens are encrypted in the OS vault. Access tokens last an hour and are refreshed.
 *  - Requests go to the Responses API with store:false + stream:true, as required.
 */
import { createHash, createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { shell } from "electron";
import type { ChatGptStatus } from "../../shared/types";
import { getSettings, updateSettings } from "./settings";
import { getSecret, hasSecret, setSecret } from "./vault";

const AUTH = "https://auth.openai.com";
const AUTHORIZE_URL = `${AUTH}/api/accounts/authorize`;
const TOKEN_URL = `${AUTH}/api/accounts/oauth/token`;
const JWKS_URL = `${AUTH}/.well-known/jwks.json`;
const RESOURCE = "https://api.openai.com/v1";
const API = process.env.MUGSY_CHATGPT_API_URL || "https://api.openai.com/v1";
const SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const PLAN_SCOPE = "chatgpt.tokens.use.direct";
export const MANAGE_USAGE_URL = "https://chatgpt.com/settings/usage";

interface Creds {
  email?: string;
  issuer: string;
  subject: string;
  client_id: string;
  ext_agent_host_id: string;
  id_token: string;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  scopes: string[];
  saved_at: number;
}

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function readCreds(): Promise<Creds | null> {
  const raw = await getSecret("chatgptAuth");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Creds;
  } catch {
    return null;
  }
}
const writeCreds = (c: Creds | null) => setSecret("chatgptAuth", c ? JSON.stringify(c) : "");

/** one stable host id per computer, sent on every sign-in */
async function hostId(): Promise<string> {
  const s = getSettings();
  if (s.chatgptHostId) return s.chatgptHostId;
  const id = `urn:uuid:${randomUUID()}`;
  await updateSettings({ chatgptHostId: id });
  return id;
}

// developer testing against a local mock: MUGSY_CHATGPT_API_URL=… MUGSY_CHATGPT_TEST_TOKEN=…
const TEST_TOKEN = process.env.MUGSY_CHATGPT_API_URL ? process.env.MUGSY_CHATGPT_TEST_TOKEN : undefined;

export async function chatgptStatus(): Promise<ChatGptStatus> {
  if (TEST_TOKEN) return { connected: true, planUsage: true, email: "test@example.com" };
  if (!hasSecret("chatgptAuth")) return { connected: false, planUsage: false };
  const c = await readCreds();
  if (!c) return { connected: false, planUsage: false };
  return { connected: true, email: c.email, planUsage: c.scopes.includes(PLAN_SCOPE) };
}

/* ------------------------------ sign-in ------------------------------- */

let pending: { server: Server; cancel: () => void } | null = null;

export function cancelSignIn() {
  pending?.cancel();
}

/** Opens the user's browser, waits for the loopback callback, exchanges the code, validates, stores. */
export async function signIn(opts: { askConsent?: boolean } = {}): Promise<ChatGptStatus & { message: string }> {
  cancelSignIn();
  const previous = await readCreds();
  const host = await hostId();
  const s = getSettings();
  const savedClient = previous?.client_id ?? s.chatgptClientId ?? null;

  const state = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());

  // the listener must be up before the browser opens
  const { server, port } = await new Promise<{ server: Server; port: number }>((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => resolve({ server: srv, port: (srv.address() as AddressInfo).port }));
  });
  const redirectUri = `http://127.0.0.1:${port}/auth/callback`;

  const params = new URLSearchParams({
    response_type: "code",
    client_id: savedClient ?? "dynamic_agent_client",
    redirect_uri: redirectUri,
    scope: SCOPES,
    resource: RESOURCE,
    ext_agent_host_id: host,
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  if (!savedClient) params.set("agent_name_hint", "Mugsy");
  if (savedClient && previous?.id_token) params.set("id_token_hint", previous.id_token);
  if (savedClient && previous?.email) params.set("login_hint", previous.email);
  if (opts.askConsent) params.set("prompt", "consent");

  const callback = new Promise<URLSearchParams>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Sign-in timed out. Try again.")), 10 * 60_000);
    pending = {
      server,
      cancel: () => {
        clearTimeout(timer);
        reject(new Error("Sign-in cancelled."));
      },
    };
    server.on("request", (req, res) => {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
      if (url.pathname !== "/auth/callback") {
        res.writeHead(404).end();
        return;
      }
      const ok = !url.searchParams.get("error");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(
        `<!doctype html><meta charset="utf-8"><title>Mugsy</title><body style="font-family:system-ui;background:#f6efe9;color:#2b1d17;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>${
          ok ? "You're connected ☕" : "Not connected"
        }</h1><p>You can close this tab and go back to Mugsy.</p></div>`,
      );
      clearTimeout(timer);
      resolve(url.searchParams);
    });
  });

  try {
    await shell.openExternal(`${AUTHORIZE_URL}?${params}`);
    const q = await callback;
    if (q.get("state") !== state) throw new Error("Sign-in response didn't match. Please try again.");
    if (q.get("error")) {
      if (q.get("error") === "access_denied") return { ...(await chatgptStatus()), message: "Sign-in was cancelled in the browser. Nothing changed." };
      throw new Error(q.get("error_description") || q.get("error") || "Sign-in failed.");
    }
    const code = q.get("code");
    if (!code) throw new Error("Sign-in didn't return a code. Please try again.");

    let clientId = savedClient;
    const issued = q.get("client_id");
    if (!clientId) {
      if (!issued || issued === "dynamic_agent_client") throw new Error("OpenAI didn't finish registering Mugsy. Please try again.");
      clientId = issued;
      await updateSettings({ chatgptClientId: clientId }); // keep it even if the next step fails
    } else if (issued && issued !== clientId) {
      throw new Error("Sign-in returned an unexpected app ID. Please try again.");
    }

    const tok = await tokenRequest({
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      resource: RESOURCE,
    });
    const claims = await validateIdToken(tok.id_token, clientId, nonce);
    const scopes = String(tok.scope ?? q.get("scope") ?? "").split(/\s+/).filter(Boolean);
    await writeCreds({
      email: typeof claims.email === "string" ? claims.email : undefined,
      issuer: AUTH,
      subject: String(claims.sub),
      client_id: clientId,
      ext_agent_host_id: host,
      id_token: tok.id_token,
      access_token: tok.access_token,
      refresh_token: tok.refresh_token,
      token_type: tok.token_type ?? "Bearer",
      expires_in: Number(tok.expires_in ?? 3600),
      scopes,
      saved_at: Date.now(),
    });
    const status = await chatgptStatus();
    return {
      ...status,
      message: status.planUsage
        ? `Connected as ${status.email ?? "your ChatGPT account"}.`
        : "Signed in, but plan usage wasn't allowed. Mugsy can only use a ChatGPT Plus or Pro plan, and you need to allow it on the sign-in page.",
    };
  } finally {
    pending = null;
    server.close();
  }
}

export async function signOut() {
  cancelSignIn();
  await writeCreds(null);
  modelCache = null;
}

/* ------------------------------ tokens -------------------------------- */

async function tokenRequest(form: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(form),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(body.error ?? res.status);
    throw Object.assign(new Error(String(body.error_description ?? code)), { code });
  }
  return body as { id_token: string; access_token: string; refresh_token: string; expires_in?: number; token_type?: string; scope?: string };
}

let jwks: { at: number; keys: Array<Record<string, unknown>> } | null = null;

async function validateIdToken(idToken: string, clientId: string, nonce: string) {
  const [h, p, sig] = idToken.split(".");
  if (!h || !p || !sig) throw new Error("ChatGPT sign-in returned an invalid ID token.");
  const header = JSON.parse(Buffer.from(h, "base64url").toString("utf8")) as { kid?: string; alg?: string };
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as Record<string, unknown>;
  if (!jwks || Date.now() - jwks.at > 3600_000) {
    const r = await fetch(JWKS_URL);
    jwks = { at: Date.now(), keys: ((await r.json()) as { keys: Array<Record<string, unknown>> }).keys };
  }
  const jwk = jwks.keys.find((k) => k.kid === header.kid) ?? jwks.keys[0];
  if (!jwk || header.alg !== "RS256") throw new Error("Couldn't verify the ChatGPT sign-in (unknown signing key).");
  const key = createPublicKey({ key: jwk as never, format: "jwk" });
  const valid = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), key, Buffer.from(sig, "base64url"));
  if (!valid) throw new Error("Couldn't verify the ChatGPT sign-in (bad signature).");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== AUTH) throw new Error("ChatGPT sign-in came from an unexpected issuer.");
  if (!aud.includes(clientId)) throw new Error("ChatGPT sign-in was for a different app.");
  if (typeof claims.exp === "number" && claims.exp * 1000 < Date.now() - 60_000) throw new Error("ChatGPT sign-in expired. Try again.");
  if (claims.nonce !== nonce) throw new Error("ChatGPT sign-in response didn't match. Try again.");
  return claims;
}

const REFRESH_DEAD = /invalid_grant|invalid_refresh_token|token_expired|refresh_token_expired|refresh_token_invalidated|refresh_token_reused/;
let refreshing: Promise<Creds> | null = null;

/** a valid access token, refreshed when close to expiry (refreshes are serialized: the token rotates) */
export async function accessToken(force = false): Promise<string> {
  if (TEST_TOKEN) return TEST_TOKEN;
  const c = await readCreds();
  if (!c) throw new ChatGptError("auth", "Sign in with ChatGPT in Settings → AI brain.");
  if (!c.scopes.includes(PLAN_SCOPE)) throw new ChatGptError("auth", "Your ChatGPT sign-in doesn't allow plan usage. Reconnect in Settings → AI brain.");
  const expiresAt = c.saved_at + c.expires_in * 1000;
  if (!force && expiresAt - Date.now() > 120_000) return c.access_token;
  refreshing ??= (async () => {
    try {
      const tok = await tokenRequest({ grant_type: "refresh_token", client_id: c.client_id, refresh_token: c.refresh_token, resource: RESOURCE });
      const next: Creds = {
        ...c,
        access_token: tok.access_token,
        refresh_token: tok.refresh_token ?? c.refresh_token,
        expires_in: Number(tok.expires_in ?? 3600),
        scopes: tok.scope ? tok.scope.split(/\s+/) : c.scopes,
        id_token: tok.id_token ?? c.id_token,
        saved_at: Date.now(),
      };
      await writeCreds(next);
      return next;
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (REFRESH_DEAD.test(code)) {
        // keep the client id + id token so reconnecting is one click
        await writeCreds({ ...c, access_token: "", refresh_token: "", scopes: [] });
        throw new ChatGptError("auth", "Your ChatGPT sign-in expired. Click Continue with ChatGPT in Settings → AI brain to reconnect.");
      }
      throw new ChatGptError("retry", "Couldn't refresh the ChatGPT sign-in right now.");
    } finally {
      refreshing = null;
    }
  })();
  return (await refreshing).access_token;
}

/* ------------------------------ models -------------------------------- */

let modelCache: { at: number; ids: string[] } | null = null;

export async function chatgptModels(): Promise<string[]> {
  if (modelCache && Date.now() - modelCache.at < 3600_000) return modelCache.ids;
  const token = await accessToken();
  const r = await fetch(`${API}/models`, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new ChatGptError(r.status === 401 ? "auth" : "retry", `Couldn't list ChatGPT models (${r.status}).`);
  const body = (await r.json()) as { models?: Array<{ slug: string; visibility?: string }>; data?: Array<{ id: string }> };
  const ids = body.models ? body.models.filter((m) => !m.visibility || m.visibility === "list").map((m) => m.slug) : (body.data ?? []).map((m) => m.id);
  modelCache = { at: Date.now(), ids };
  return ids;
}

/* ---------------------------- inference ------------------------------- */

export type ChatGptErrorKind = "limit" | "auth" | "retry" | "unsupported" | "fatal";

export class ChatGptError extends Error {
  constructor(
    public kind: ChatGptErrorKind,
    message: string,
    public param?: string,
  ) {
    super(message);
  }
}

export interface ResponsesCall {
  model: string;
  instructions: string;
  input: unknown[];
  tools: unknown[];
  reasoning?: { effort: string };
  signal: AbortSignal;
}

export interface ResponsesResult {
  text: string;
  calls: { call_id: string; name: string; arguments: string }[];
  usage: { input: number; output: number };
}

function classify(code: string, status: number, message: string, param?: string): ChatGptError {
  if (/usage_limit_exceeded/.test(code) || status === 429)
    return new ChatGptError("limit", "Your ChatGPT plan's usage limit was reached. You can check it in ChatGPT → Settings → Usage.");
  if (/unsupported_capability/.test(code)) return new ChatGptError("unsupported", message || "Unsupported request option.", param);
  if (/user_not_eligible/.test(code)) return new ChatGptError("fatal", "This ChatGPT account can't share its plan with apps (it needs ChatGPT Plus or Pro).");
  if (/usage_unavailable|user_unavailable/.test(code) || status === 503 || status >= 500) return new ChatGptError("retry", "ChatGPT is busy right now.");
  if (/invalid_user/.test(code) || status === 401) return new ChatGptError("auth", "ChatGPT didn't accept the sign-in.");
  if (status === 403) return new ChatGptError("fatal", message || "ChatGPT refused the request (it may not be available in your region).");
  return new ChatGptError("fatal", message || `ChatGPT error ${status}`);
}

/** One streamed Responses call; returns the final text and function calls. */
export async function respond(call: ResponsesCall, retried = false): Promise<ResponsesResult> {
  const token = await accessToken();
  const res = await fetch(`${API}/responses`, {
    method: "POST",
    signal: call.signal,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify({
      model: call.model,
      instructions: call.instructions,
      input: call.input,
      tools: call.tools,
      ...(call.reasoning ? { reasoning: call.reasoning } : {}),
      store: false,
      stream: true,
    }),
  });

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    let code = "";
    let message = "";
    let param: string | undefined;
    try {
      const j = JSON.parse(text) as { error?: { code?: string; message?: string; param?: string }; detail?: string };
      code = j.error?.code ?? "";
      message = j.error?.message ?? j.detail ?? "";
      param = j.error?.param;
    } catch {
      message = text.slice(0, 200);
    }
    if (res.status === 401 && !retried) {
      await accessToken(true); // maybe just expired: refresh once and retry
      return respond(call, true);
    }
    throw classify(code, res.status, message, param);
  }

  // parse server-sent events
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let done: Record<string, unknown> | null = null;
  let text = "";
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += decoder.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = chunk
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      let ev: { type?: string; delta?: string; response?: Record<string, unknown>; error?: { code?: string; message?: string; param?: string }; code?: string; message?: string };
      try {
        ev = JSON.parse(data);
      } catch {
        continue;
      }
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
      else if (ev.type === "response.completed") done = ev.response ?? {};
      else if (ev.type === "response.failed" || ev.type === "response.incomplete" || ev.type === "error") {
        const err = (ev.response?.error as { code?: string; message?: string; param?: string } | undefined) ?? ev.error ?? { code: ev.code, message: ev.message };
        if (ev.type === "response.incomplete") throw new ChatGptError("fatal", "ChatGPT stopped before finishing that step.");
        throw classify(err?.code ?? "", 0, err?.message ?? "", err?.param);
      }
    }
  }
  if (!done) throw new ChatGptError("retry", "ChatGPT's answer was cut off.");

  const output = (done.output as Array<Record<string, unknown>>) ?? [];
  const calls = output
    .filter((o) => o.type === "function_call")
    .map((o) => ({ call_id: String(o.call_id ?? o.id), name: String(o.name), arguments: String(o.arguments ?? "{}") }));
  if (!text) {
    text = output
      .filter((o) => o.type === "message")
      .flatMap((o) => (o.content as Array<{ type: string; text?: string }>) ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .join("");
  }
  const usage = (done.usage as { input_tokens?: number; output_tokens?: number }) ?? {};
  return { text, calls, usage: { input: usage.input_tokens ?? 0, output: usage.output_tokens ?? 0 } };
}
