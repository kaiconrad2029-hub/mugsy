/**
 * Credential vault built on Electron's free, built-in `safeStorage` API.
 *
 *  - macOS:   encrypted with a key held in the Keychain
 *  - Windows: encrypted with DPAPI (tied to your Windows user)
 *  - Linux:   encrypted with a key from libsecret / KWallet
 *
 * Only ciphertext is written to disk (userData/vault.json). Plain-text secrets
 * never leave the main process: the renderer only learns *whether* a secret
 * exists, and the LLM never sees passwords at all — `login_to_saved_site`
 * fills them into the page locally.
 */
import { app, safeStorage } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { SavedSite, SavedSiteInput, SecretName, VaultStatus } from "../../shared/types";

interface StoredSite extends Omit<SavedSite, "hasPassword"> {
  passwordEnc?: string;
}

interface VaultFile {
  version: 1;
  sites: StoredSite[];
  secrets: Partial<Record<SecretName, string>>;
}

const file = () => join(app.getPath("userData"), "vault.json");
let cache: VaultFile | null = null;

function load(): VaultFile {
  if (cache) return cache;
  try {
    cache = existsSync(file())
      ? (JSON.parse(readFileSync(file(), "utf8")) as VaultFile)
      : { version: 1, sites: [], secrets: {} };
  } catch {
    cache = { version: 1, sites: [], secrets: {} };
  }
  return cache;
}

async function persist() {
  const tmp = file() + ".tmp";
  await writeFile(tmp, JSON.stringify(load(), null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(tmp, file());
}

export async function vaultStatus(): Promise<VaultStatus> {
  const available = await safeStorage.isAsyncEncryptionAvailable();
  let backend: string | undefined;
  if (process.platform === "linux") {
    try {
      backend = safeStorage.getSelectedStorageBackend();
    } catch {
      /* not available before app ready on some versions */
    }
  }
  return { available, backend, weak: backend === "basic_text" };
}

async function encrypt(plain: string): Promise<string> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error(
      "Your operating system's secure storage isn't available, so Muggo won't save this secret. " +
        "On Linux, install/unlock a keyring (GNOME Keyring or KWallet) and restart Muggo.",
    );
  }
  return (await safeStorage.encryptStringAsync(plain)).toString("base64");
}

async function decrypt(enc: string): Promise<string> {
  const { result } = await safeStorage.decryptStringAsync(Buffer.from(enc, "base64"));
  return result;
}

/*
 * Secrets this computer can't unlock any more. The usual reason: they were copied from the old
 * "Mugsy" app, and Windows locks each app's saved secrets to that app's own data folder. They are
 * treated as missing (so nothing pretends a key is set up) and listed in Settings to enter again.
 */
const unreadable = new Set<string>();

/** Try to unlock every saved secret once at start-up; returns the ones that can't be unlocked. */
export async function checkVault(): Promise<string[]> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return []; // e.g. a locked Linux keyring: don't judge now
  const v = load();
  for (const [name, enc] of Object.entries(v.secrets)) {
    if (!enc) continue;
    try {
      await decrypt(enc);
    } catch {
      unreadable.add(name);
    }
  }
  for (const s of v.sites) {
    if (!s.passwordEnc) continue;
    try {
      await decrypt(s.passwordEnc);
    } catch {
      unreadable.add(`site:${s.id}`);
    }
  }
  return [...unreadable];
}

export const unreadableSecrets = () => [...unreadable];

/* ---------------- secrets (Groq key, email app password) ---------------- */

export async function setSecret(name: SecretName, value: string) {
  const v = load();
  if (!value) delete v.secrets[name];
  else v.secrets[name] = await encrypt(value.trim());
  unreadable.delete(name);
  await persist();
}

export const hasSecret = (name: SecretName) => Boolean(load().secrets[name]) && !unreadable.has(name);

/** MAIN PROCESS ONLY. Never send the return value over IPC. */
export async function getSecret(name: SecretName): Promise<string | null> {
  const enc = load().secrets[name];
  if (!enc) return null;
  try {
    return await decrypt(enc);
  } catch {
    unreadable.add(name);
    return null;
  }
}

/* ---------------- saved sites ---------------- */

const toPublic = ({ passwordEnc, ...s }: StoredSite): SavedSite => ({ ...s, hasPassword: Boolean(passwordEnc) && !unreadable.has(`site:${s.id}`) });

export const listSites = (): SavedSite[] => load().sites.map(toPublic);

export const findSite = (idOrName: string): SavedSite | undefined => {
  const q = idOrName.trim().toLowerCase();
  const s = load().sites.find(
    (x) => x.id === idOrName || x.name.toLowerCase() === q || new URL(x.url).hostname.replace(/^www\./, "") === q,
  );
  return s ? toPublic(s) : undefined;
};

function normalizeUrl(u: string): string {
  const withProto = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  return new URL(withProto).toString();
}

export async function saveSite(input: SavedSiteInput): Promise<SavedSite> {
  const v = load();
  const url = normalizeUrl(input.url);
  const loginUrl = input.loginUrl?.trim() ? normalizeUrl(input.loginUrl) : url;
  // encrypt first so a vault failure never leaves a half-saved site behind
  const passwordEnc = input.password ? await encrypt(input.password) : undefined;
  let site = input.id ? v.sites.find((s) => s.id === input.id) : undefined;
  if (!site) {
    site = { id: randomUUID(), name: "", url, loginUrl, username: "" };
    v.sites.push(site);
  }
  site.name = input.name.trim() || new URL(url).hostname;
  site.url = url;
  site.loginUrl = loginUrl;
  site.username = input.username.trim();
  if (passwordEnc) {
    site.passwordEnc = passwordEnc;
    unreadable.delete(`site:${site.id}`);
  }
  await persist();
  return toPublic(site);
}

export async function deleteSite(id: string) {
  const v = load();
  v.sites = v.sites.filter((s) => s.id !== id);
  unreadable.delete(`site:${id}`);
  await persist();
}

/** MAIN PROCESS ONLY — used by the browser controller to fill a login form. */
export async function getSitePassword(id: string): Promise<string | null> {
  const s = load().sites.find((x) => x.id === id);
  if (!s?.passwordEnc) return null;
  try {
    return await decrypt(s.passwordEnc);
  } catch {
    return null;
  }
}
