/**
 * "Sign in with Microsoft" for email (Outlook.com, Hotmail, and school/work Microsoft 365).
 *
 * Microsoft doesn't let mail apps use passwords or app passwords any more, so Muggo uses the
 * standard OAuth 2.0 sign-in for desktop apps (authorization code + PKCE, loopback redirect):
 *
 *  - The sign-in page opens in the person's normal browser. Muggo never sees their password.
 *  - Muggo asks only for "read and write your mail over IMAP" and "send mail over SMTP",
 *    plus offline_access so it can stay signed in.
 *  - The tokens are encrypted in the vault (`emailOAuth:<account id>`); access tokens last
 *    about an hour and are refreshed with the refresh token.
 *  - Muggo is registered with Microsoft as its own app (MICROSOFT_CLIENT_ID below). A school or
 *    company can require its IT to approve apps first: then Microsoft shows "Need admin
 *    approval", and that is the school's or company's decision.
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { shell } from "electron";
import { getSecret, setSecret } from "./vault";

/**
 * Muggo's "Application (client) ID" from its Microsoft Entra app registration (a public
 * client, so this isn't a secret). Empty until the app is registered.
 */
export const MICROSOFT_CLIENT_ID = "";

const clientId = () => process.env.MUGGO_MS_CLIENT_ID || MICROSOFT_CLIENT_ID;
const AUTHORITY = () => process.env.MUGGO_MS_AUTHORITY || "https://login.microsoftonline.com/common";
const SCOPES = "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access openid email profile";

export const microsoftReady = () => Boolean(clientId());

interface Tokens {
  access: string;
  refresh: string;
  /** ms since epoch */
  expiresAt: number;
}

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** the address Microsoft says you signed in as (read from the ID token; only used to label the account) */
function signedInAddress(idToken?: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8")) as Record<string, unknown>;
    const a = (claims.email ?? claims.preferred_username ?? claims.upn) as string | undefined;
    return a && a.includes("@") ? a : null;
  } catch {
    return null;
  }
}

/** Turn Microsoft's error codes into something a person can act on. */
export function explainMicrosoftError(code: string, description = ""): string {
  const d = `${code} ${description}`;
  if (/AADSTS65004|access_denied|consent_required|declined/i.test(d) && !/AADSTS90094|admin/i.test(d))
    return "The sign-in was cancelled in the browser, so nothing changed. If Microsoft said “Need admin approval”, your school's or company's IT has to allow Muggo first.";
  if (/AADSTS90094|AADSTS65001|admin.?(approval|consent)/i.test(d))
    return "Your school or company needs its IT team to approve Muggo before you can sign in. That's their decision. You can ask them, or use a personal email address.";
  if (/AADSTS700016|AADSTS50011|invalid_client|unauthorized_client|AADSTS7000218/i.test(d))
    return "Muggo's Microsoft sign-in isn't set up correctly yet (app registration problem). Please report this.";
  if (/AADSTS50020|AADSTS50034|AADSTS500200/i.test(d)) return "Microsoft didn't recognise that account here. Check the address, or sign in with a different account.";
  if (/AADSTS53003|AADSTS53000|conditional access|compliant device/i.test(d))
    return "Your school's or company's security rules don't allow this sign-in from this app or device.";
  return `Microsoft said: ${description || code}`.slice(0, 300);
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens & { idToken?: string }> {
  const r = await fetch(`${AUTHORITY()}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId(), scope: SCOPES, ...body }),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, string | number | undefined>;
  if (!r.ok || !j.access_token) {
    const err = new Error(explainMicrosoftError(String(j.error ?? r.status), String(j.error_description ?? "")));
    (err as Error & { code?: string }).code = String(j.error ?? "");
    throw err;
  }
  return {
    access: String(j.access_token),
    refresh: String(j.refresh_token ?? body.refresh_token ?? ""),
    expiresAt: Date.now() + Number(j.expires_in ?? 3600) * 1000,
    idToken: j.id_token ? String(j.id_token) : undefined,
  };
}

/* ------------------------------ sign-in ------------------------------- */

let pending: { server: Server; extra?: Server; cancel: () => void } | null = null;

export function cancelMicrosoftSignIn() {
  if (!pending) return;
  pending.cancel();
  pending.server.close();
  pending.extra?.close();
  pending = null;
}

/** listen on 127.0.0.1 (and ::1 on the same port, since browsers may resolve "localhost" to either) */
async function loopback(): Promise<{ server: Server; extra?: Server; port: number }> {
  const server = await new Promise<Server>((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const extra = await new Promise<Server | undefined>((resolve) => {
    const s = createServer();
    s.once("error", () => resolve(undefined));
    s.listen(port, "::1", () => resolve(s));
  });
  return { server, extra, port };
}

const PAGE = (title: string, text: string) =>
  `<!doctype html><meta charset="utf-8"><title>Muggo</title><body style="font-family:system-ui;background:#f6efe9;color:#2b1d17;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:32rem"><h1>${title}</h1><p>${text}</p></div>`;

/**
 * Opens Microsoft's sign-in in the browser and waits for it to come back.
 * Returns the tokens and the address that actually signed in.
 */
export async function signInWithMicrosoft(address: string): Promise<{ tokens: Tokens; address: string }> {
  if (!microsoftReady()) throw new Error("Sign in with Microsoft isn't set up in this copy of Muggo yet.");
  cancelMicrosoftSignIn();
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const { server, extra, port } = await loopback();
  // registered as "http://localhost" (Mobile and desktop apps); Microsoft accepts any port for it
  const redirectUri = `http://localhost:${port}`;

  const callback = new Promise<URLSearchParams>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The sign-in timed out. Try again.")), 10 * 60_000);
    pending = {
      server,
      extra,
      cancel: () => {
        clearTimeout(timer);
        reject(new Error("Sign-in cancelled."));
      },
    };
    const onRequest = (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => {
      const url = new URL(req.url ?? "/", redirectUri);
      if (url.pathname !== "/" || (!url.searchParams.has("code") && !url.searchParams.has("error"))) {
        res.writeHead(404).end();
        return;
      }
      const ok = url.searchParams.has("code");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(ok ? PAGE("Signed in ☕", "You can close this tab and go back to Muggo.") : PAGE("Not signed in", "You can close this tab. Muggo will tell you what happened."));
      clearTimeout(timer);
      resolve(url.searchParams);
    };
    server.on("request", onRequest);
    extra?.on("request", onRequest);
  });

  const params = new URLSearchParams({
    client_id: clientId(),
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: SCOPES,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    login_hint: address,
    prompt: "select_account",
  });

  try {
    await shell.openExternal(`${AUTHORITY()}/oauth2/v2.0/authorize?${params}`);
    const q = await callback;
    if (q.get("state") !== state) throw new Error("The sign-in reply didn't match. Please try again.");
    if (q.get("error")) throw new Error(explainMicrosoftError(q.get("error") ?? "", q.get("error_description") ?? ""));
    const code = q.get("code");
    if (!code) throw new Error("Microsoft didn't send a sign-in code. Please try again.");
    const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier });
    return { tokens: { access: t.access, refresh: t.refresh, expiresAt: t.expiresAt }, address: signedInAddress(t.idToken) ?? address };
  } finally {
    server.close();
    extra?.close();
    pending = null;
  }
}

/* ------------------------- tokens for an account ------------------------ */

const secretName = (id: string) => `emailOAuth:${id}` as const;
const refreshing = new Map<string, Promise<string>>();

export async function saveMicrosoftTokens(accountId: string, tokens: Tokens | null) {
  await setSecret(secretName(accountId), tokens ? JSON.stringify(tokens) : "");
}

/** A fresh access token for this account's mailbox, refreshing it when it's about to expire. */
export async function microsoftAccessToken(accountId: string, user: string): Promise<string> {
  const raw = await getSecret(secretName(accountId));
  if (!raw) throw new Error(`${user} needs signing in again. Ask the user to reconnect it in Email.`);
  const t = JSON.parse(raw) as Tokens;
  if (t.expiresAt - Date.now() > 2 * 60_000) return t.access;
  const running = refreshing.get(accountId);
  if (running) return running;
  const p = (async () => {
    try {
      const n = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh });
      await saveMicrosoftTokens(accountId, { access: n.access, refresh: n.refresh || t.refresh, expiresAt: n.expiresAt });
      return n.access;
    } catch (e) {
      const code = (e as Error & { code?: string }).code ?? "";
      if (/invalid_grant|interaction_required/.test(code))
        throw new Error(`${user}'s Microsoft sign-in has expired or was revoked. Ask the user to reconnect it in Email.`);
      throw e;
    } finally {
      refreshing.delete(accountId);
    }
  })();
  refreshing.set(accountId, p);
  return p;
}
