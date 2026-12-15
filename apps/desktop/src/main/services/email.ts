/**
 * Free IMAP + SMTP email access using an app password.
 * (Gmail: Google Account → Security → App passwords. Yahoo/iCloud/Fastmail have the same.)
 */
import { ImapFlow, type ListResponse } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { promises as dns } from "node:dns";
import type { EmailAccount, EmailProviderInfo, TestResult } from "../../shared/types";
import { getSettings } from "./settings";
import { getSecret, hasSecret } from "./vault";

export interface EmailSummary {
  uid: number;
  from: string;
  subject: string;
  date: string;
  snippet: string;
}

type Servers = EmailProviderInfo["servers"];
type Provider = Omit<EmailProviderInfo, "detectedBy">;

const ssl = (imap: string, smtp: string, smtpPort = 465): Servers => ({
  imapHost: imap,
  imapPort: 993,
  imapSecure: true,
  smtpHost: smtp,
  smtpPort,
  smtpSecure: smtpPort === 465,
});

/** Providers Muggo knows, with the exact page where you make an app password. */
export const PROVIDERS: Record<string, Provider> = {
  gmail: {
    id: "gmail",
    name: "Gmail",
    supported: true,
    twoStepUrl: "https://myaccount.google.com/signinoptions/twosv",
    appPasswordUrl: "https://myaccount.google.com/apppasswords",
    steps: [
      "Turn on 2-Step Verification for your Google Account (Google only offers app passwords after that).",
      "Open the App passwords page, type “Muggo” as the name and click Create.",
      "Copy the 16-letter password Google shows and paste it below.",
    ],
    note: "School and work Google accounts usually can't make app passwords — use a personal Gmail.",
    servers: ssl("imap.gmail.com", "smtp.gmail.com"),
  },
  yahoo: {
    id: "yahoo",
    name: "Yahoo Mail",
    supported: true,
    appPasswordUrl: "https://login.yahoo.com/account/security/app-passwords/list",
    steps: ["Open Yahoo's app passwords page.", "Click Generate app password, name it “Muggo”.", "Copy the password and paste it below."],
    servers: ssl("imap.mail.yahoo.com", "smtp.mail.yahoo.com"),
  },
  aol: {
    id: "aol",
    name: "AOL Mail",
    supported: true,
    appPasswordUrl: "https://login.aol.com/account/security",
    steps: ["Open AOL Account Security.", "Choose Generate app password, name it “Muggo”.", "Copy the password and paste it below."],
    servers: ssl("imap.aol.com", "smtp.aol.com"),
  },
  icloud: {
    id: "icloud",
    name: "iCloud Mail",
    supported: true,
    appPasswordUrl: "https://account.apple.com/account/manage",
    steps: [
      "Sign in to your Apple Account page.",
      "Under Sign-In and Security choose App-Specific Passwords, then +, and name it “Muggo”.",
      "Copy the password and paste it below.",
    ],
    servers: ssl("imap.mail.me.com", "smtp.mail.me.com", 587),
  },
  fastmail: {
    id: "fastmail",
    name: "Fastmail",
    supported: true,
    appPasswordUrl: "https://app.fastmail.com/settings/security/apps",
    steps: ["Open Settings → Privacy & Security → Manage app passwords.", "Create a new one for “Muggo” with IMAP + SMTP access.", "Copy it and paste it below."],
    servers: ssl("imap.fastmail.com", "smtp.fastmail.com"),
  },
  zoho: {
    id: "zoho",
    name: "Zoho Mail",
    supported: true,
    appPasswordUrl: "https://accounts.zoho.com/home#security/app_password",
    steps: ["Open Zoho Accounts → Security → App Passwords.", "Generate a new password named “Muggo”.", "Copy it and paste it below."],
    servers: ssl("imap.zoho.com", "smtp.zoho.com"),
  },
  outlook: {
    id: "outlook",
    name: "Outlook / Hotmail",
    supported: false,
    steps: [],
    note:
      "Microsoft doesn't let mail apps like Muggo connect to Outlook, Hotmail, Live or school/work Microsoft accounts with a password or app password, so Muggo can't use this address. A Gmail, Yahoo or iCloud address works.",
    servers: { imapHost: "outlook.office365.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.office365.com", smtpPort: 587, smtpSecure: false },
  },
  proton: {
    id: "proton",
    name: "Proton Mail",
    supported: false,
    steps: [],
    note: "Proton Mail only works with mail apps through the Proton Mail Bridge app (paid plans). If you run Bridge, choose “Other provider” and use its settings.",
    servers: { imapHost: "127.0.0.1", imapPort: 1143, imapSecure: false, smtpHost: "127.0.0.1", smtpPort: 1025, smtpSecure: false },
  },
};

const DOMAIN_MAP: Record<string, string> = {
  "gmail.com": "gmail",
  "googlemail.com": "gmail",
  "yahoo.com": "yahoo",
  "ymail.com": "yahoo",
  "rocketmail.com": "yahoo",
  "aol.com": "aol",
  "icloud.com": "icloud",
  "me.com": "icloud",
  "mac.com": "icloud",
  "fastmail.com": "fastmail",
  "fastmail.fm": "fastmail",
  "zohomail.com": "zoho",
  "zoho.com": "zoho",
  "outlook.com": "outlook",
  "hotmail.com": "outlook",
  "live.com": "outlook",
  "msn.com": "outlook",
  "proton.me": "proton",
  "protonmail.com": "proton",
  "pm.me": "proton",
};

const MX_MAP: [RegExp, string][] = [
  [/google\.com$|googlemail\.com$/i, "gmail"],
  [/yahoodns\.net$/i, "yahoo"],
  [/icloud\.com$|me\.com$/i, "icloud"],
  [/messagingengine\.com$/i, "fastmail"],
  [/zoho\.(com|eu|in)$/i, "zoho"],
  [/outlook\.com$|protection\.outlook\.com$/i, "outlook"],
  [/protonmail\.ch$/i, "proton"],
];

/** Work out the provider from an email address: known domains first, then the domain's mail servers. */
export async function detectProvider(address: string): Promise<EmailProviderInfo> {
  const domain = address.split("@")[1]?.trim().toLowerCase() ?? "";
  if (!domain) throw new Error("That doesn't look like an email address.");
  const known = DOMAIN_MAP[domain] ?? (domain.startsWith("yahoo.") ? "yahoo" : domain.startsWith("hotmail.") || domain.startsWith("outlook.") ? "outlook" : undefined);
  if (known) return { ...PROVIDERS[known], detectedBy: "domain" };
  try {
    const mx = await dns.resolveMx(domain);
    for (const rec of mx.sort((a, b) => a.priority - b.priority)) {
      const hit = MX_MAP.find(([re]) => re.test(rec.exchange));
      if (hit) {
        const p = PROVIDERS[hit[1]];
        // Google Workspace / Microsoft 365 on a custom domain
        return { ...p, name: `${p.name} (${domain})`, detectedBy: "mx" };
      }
    }
  } catch {
    /* no MX records / offline */
  }
  return {
    id: "custom",
    name: domain,
    supported: true,
    steps: [
      "Ask your email provider (or check its help pages) for an “app password” or your IMAP password.",
      "Check the server settings below — they're our best guess.",
    ],
    servers: ssl(`imap.${domain}`, `smtp.${domain}`),
    detectedBy: "guess",
  };
}

/** The account to use: by address (or id). With one account, it's that one. */
export function resolveAccount(account?: string): EmailAccount {
  const all = getSettings().emailAccounts;
  if (!all.length) throw new Error("Email isn't set up yet. Ask the user to open Email in Muggo and connect an account.");
  if (!account) {
    if (all.length === 1) return all[0];
    // only one of them can actually sign in (e.g. the other needs its password again): use that one
    const usable = all.filter((a) => hasSecret(`emailPassword:${a.id}`));
    if (usable.length === 1) return usable[0];
    throw new Error(`Several email accounts are connected (${all.map((a) => a.user).join(", ")}). Say which one with "account".`);
  }
  const want = account.trim().toLowerCase();
  const hit = all.find((a) => a.user.toLowerCase() === want || a.id === account) ?? all.find((a) => a.user.toLowerCase().startsWith(want.split("@")[0] + "@"));
  if (!hit) throw new Error(`No connected email account "${account}". Connected: ${all.map((a) => a.user).join(", ")}.`);
  return hit;
}

export const accountAddresses = () => getSettings().emailAccounts.map((a) => a.user);

async function creds(account?: string) {
  const cfg = resolveAccount(account);
  const pass = await getSecret(`emailPassword:${cfg.id}`);
  if (!pass) throw new Error(`The password for ${cfg.user} is missing. Ask the user to reconnect it in Email.`);
  return { cfg, pass };
}

async function withImap<T>(account: string | undefined, fn: (c: ImapFlow) => Promise<T>): Promise<T> {
  const { cfg, pass } = await creds(account);
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapSecure,
    auth: { user: cfg.user, pass },
    logger: false,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout().catch(() => {});
  }
}

const addr = (a?: { name?: string; address?: string }[]) =>
  (a ?? []).map((x) => (x.name ? `${x.name} <${x.address}>` : x.address ?? "")).join(", ");

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

async function findSpecial(c: ImapFlow, use: "\\Trash" | "\\Junk" | "\\Archive"): Promise<string> {
  const boxes: ListResponse[] = await c.list();
  const hit = boxes.find((b) => b.specialUse === use);
  if (hit) return hit.path;
  const fallback: Record<string, RegExp> = { "\\Trash": /trash|deleted|bin/i, "\\Junk": /spam|junk/i, "\\Archive": /archive|all mail/i };
  const byName = boxes.find((b) => fallback[use].test(b.path));
  if (byName) return byName.path;
  throw new Error(`Couldn't find a ${use.slice(1)} folder on this account.`);
}

/**
 * Which of these email ids really are in the open folder. imapflow doesn't throw when a move or
 * flag change matches nothing (it just returns false), so we check first and report honestly.
 */
async function present(c: ImapFlow, uids: number[], folder: string, accountLabel: string): Promise<{ found: number[]; missing: number[] }> {
  const want = [...new Set(uids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!want.length) throw new Error("No email ids were given.");
  const hits = await c.search({ uid: want.join(",") }, { uid: true });
  const have = new Set(Array.isArray(hits) ? hits : []);
  const found = want.filter((u) => have.has(u));
  const missing = want.filter((u) => !have.has(u));
  if (!found.length)
    throw new Error(
      `None of those emails (ids ${want.join(", ")}) are in ${folder} on ${accountLabel}, so nothing was changed. Ids only work for the account and folder they were listed from — list the emails again and use those ids.`,
    );
  return { found, missing };
}

export interface MailChange {
  /** how many emails were actually changed */
  done: number;
  /** ids that weren't in the folder (nothing happened to them) */
  missing: number[];
  account: string;
  target?: string;
}

export async function listUnread(account: string | undefined, limit = 15, folder = "INBOX"): Promise<{ total: number; emails: EmailSummary[] }> {
  return withImap(account, async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const found = await c.search({ seen: false }, { uid: true });
      const uids = (Array.isArray(found) ? found : []).slice(-Math.max(1, Math.min(limit, 50))).reverse();
      const emails: EmailSummary[] = [];
      if (!uids.length) return { total: 0, emails };
      for await (const m of c.fetch(uids, { uid: true, envelope: true, source: { maxLength: 12000 } }, { uid: true })) {
        let snippet = "";
        if (m.source) {
          try {
            const parsed = await simpleParser(m.source);
            snippet = clip(parsed.text ?? "", 220);
          } catch {
            /* partial MIME — fine */
          }
        }
        emails.push({
          uid: m.uid,
          from: addr(m.envelope?.from),
          subject: m.envelope?.subject ?? "(no subject)",
          date: m.envelope?.date ? new Date(m.envelope.date).toISOString().slice(0, 16).replace("T", " ") : "",
          snippet,
        });
      }
      emails.sort((a, b) => b.uid - a.uid);
      // imapflow fetches with BODY.PEEK, so listing does not mark anything as read.
      return { total: Array.isArray(found) ? found.length : 0, emails };
    } finally {
      lock.release();
    }
  });
}

export async function readEmail(account: string | undefined, uid: number, folder = "INBOX", maxChars = 6000) {
  return withImap(account, async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const m = await c.fetchOne(String(uid), { uid: true, source: true, envelope: true }, { uid: true });
      if (!m || !m.source) throw new Error(`Email ${uid} not found in ${folder}.`);
      const p = await simpleParser(m.source);
      const body = (p.text ?? "").replace(/\n{3,}/g, "\n\n").trim();
      return {
        uid,
        from: addr(m.envelope?.from),
        to: addr(m.envelope?.to),
        subject: p.subject ?? "",
        date: p.date?.toISOString() ?? "",
        messageId: p.messageId ?? "",
        attachments: (p.attachments ?? []).map((a) => a.filename ?? "attachment"),
        body: body.length > maxChars ? body.slice(0, maxChars) + "\n…[truncated]" : body,
      };
    } finally {
      lock.release();
    }
  });
}

export async function listFolders(account?: string) {
  return withImap(account, async (c) => (await c.list()).map((b) => (b.specialUse ? `${b.path} (${b.specialUse})` : b.path)));
}

export async function moveEmails(account: string | undefined, uids: number[], destination: string, folder = "INBOX"): Promise<MailChange> {
  const who = resolveAccount(account).user;
  return withImap(account, async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const target =
        /^(trash|bin|deleted( messages| items)?)$/i.test(destination) ? await findSpecial(c, "\\Trash")
        : /^(spam|junk)$/i.test(destination) ? await findSpecial(c, "\\Junk")
        : /^archive$/i.test(destination) ? await findSpecial(c, "\\Archive")
        : destination;
      const { found, missing } = await present(c, uids, folder, who);
      const r = await c.messageMove(found, target, { uid: true });
      if (!r) throw new Error(`The mail server refused to move those emails to ${target}. Nothing was changed.`);
      const done = r.uidMap ? r.uidMap.size : found.length;
      return { done, missing, account: who, target };
    } finally {
      lock.release();
    }
  });
}

export async function copyEmails(account: string | undefined, uids: number[], destination: string, folder = "INBOX") {
  return withImap(account, async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const { found, missing } = await present(c, uids, folder, resolveAccount(account).user);
      const boxes = await c.list();
      if (!boxes.some((b) => b.path === destination)) await c.mailboxCreate(destination);
      const r = await c.messageCopy(found, destination, { uid: true });
      if (!r) throw new Error(`The mail server refused to copy those emails to ${destination}. Nothing was changed.`);
      return { done: r.uidMap ? r.uidMap.size : found.length, missing, account: resolveAccount(account).user, target: destination } as MailChange;
    } finally {
      lock.release();
    }
  });
}

export async function markRead(account: string | undefined, uids: number[], folder = "INBOX") {
  return withImap(account, async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const { found, missing } = await present(c, uids, folder, resolveAccount(account).user);
      const ok = await c.messageFlagsAdd(found, ["\\Seen"], { uid: true });
      if (!ok) throw new Error("The mail server didn't accept marking those emails as read. Nothing was changed.");
      return { done: found.length, missing, account: resolveAccount(account).user } as MailChange;
    } finally {
      lock.release();
    }
  });
}

export async function sendEmail(account: string | undefined, opts: { to: string; subject: string; body: string; inReplyTo?: string; cc?: string }) {
  const { cfg, pass } = await creds(account);
  const transport = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure,
    auth: { user: cfg.user, pass },
  });
  const info = await transport.sendMail({
    from: cfg.user,
    to: opts.to,
    cc: opts.cc,
    subject: opts.subject,
    text: opts.body,
    inReplyTo: opts.inReplyTo,
    references: opts.inReplyTo,
  });
  return info.messageId;
}

export async function testEmail(account?: string): Promise<TestResult> {
  try {
    const { cfg, pass } = await creds(account);
    const count = await withImap(account, async (c) => {
      const status = await c.status("INBOX", { unseen: true, messages: true });
      return status || { messages: undefined, unseen: undefined };
    });
    const transport = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: { user: cfg.user, pass },
    });
    await transport.verify();
    return { ok: true, message: `Connected! Inbox has ${count.messages ?? "?"} messages (${count.unseen ?? 0} unread). Sending works too.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
