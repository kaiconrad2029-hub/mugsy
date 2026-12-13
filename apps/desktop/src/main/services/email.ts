/**
 * Free IMAP + SMTP email access using an app password.
 * (Gmail: Google Account → Security → App passwords. Yahoo/iCloud/Fastmail have the same.)
 */
import { ImapFlow, type ListResponse } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import type { EmailSettings, TestResult } from "../../shared/types";
import { getSettings } from "./settings";
import { getSecret } from "./vault";

export interface EmailSummary {
  uid: number;
  from: string;
  subject: string;
  date: string;
  snippet: string;
}

export const EMAIL_PRESETS: Record<string, Omit<EmailSettings, "user" | "preset">> = {
  gmail: { imapHost: "imap.gmail.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.gmail.com", smtpPort: 465, smtpSecure: true },
  yahoo: { imapHost: "imap.mail.yahoo.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.mail.yahoo.com", smtpPort: 465, smtpSecure: true },
  icloud: { imapHost: "imap.mail.me.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.mail.me.com", smtpPort: 587, smtpSecure: false },
  fastmail: { imapHost: "imap.fastmail.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.fastmail.com", smtpPort: 465, smtpSecure: true },
  outlook: { imapHost: "outlook.office365.com", imapPort: 993, imapSecure: true, smtpHost: "smtp.office365.com", smtpPort: 587, smtpSecure: false },
};

async function creds() {
  const cfg = getSettings().email;
  const pass = await getSecret("emailPassword");
  if (!cfg.user || !pass) {
    throw new Error("Email isn't set up yet. Ask the user to open Email Setup and add their address + app password.");
  }
  return { cfg, pass };
}

async function withImap<T>(fn: (c: ImapFlow) => Promise<T>): Promise<T> {
  const { cfg, pass } = await creds();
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

export async function listUnread(limit = 15, folder = "INBOX"): Promise<{ total: number; emails: EmailSummary[] }> {
  return withImap(async (c) => {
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

export async function readEmail(uid: number, folder = "INBOX", maxChars = 6000) {
  return withImap(async (c) => {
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

export async function listFolders() {
  return withImap(async (c) => (await c.list()).map((b) => (b.specialUse ? `${b.path} (${b.specialUse})` : b.path)));
}

export async function moveEmails(uids: number[], destination: string, folder = "INBOX") {
  return withImap(async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const target =
        /^(trash|bin)$/i.test(destination) ? await findSpecial(c, "\\Trash")
        : /^(spam|junk)$/i.test(destination) ? await findSpecial(c, "\\Junk")
        : /^archive$/i.test(destination) ? await findSpecial(c, "\\Archive")
        : destination;
      await c.messageMove(uids, target, { uid: true });
      return target;
    } finally {
      lock.release();
    }
  });
}

export async function copyEmails(uids: number[], destination: string, folder = "INBOX") {
  return withImap(async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      const boxes = await c.list();
      if (!boxes.some((b) => b.path === destination)) await c.mailboxCreate(destination);
      await c.messageCopy(uids, destination, { uid: true });
      return destination;
    } finally {
      lock.release();
    }
  });
}

export async function markRead(uids: number[], folder = "INBOX") {
  return withImap(async (c) => {
    const lock = await c.getMailboxLock(folder);
    try {
      await c.messageFlagsAdd(uids, ["\\Seen"], { uid: true });
    } finally {
      lock.release();
    }
  });
}

export async function sendEmail(opts: { to: string; subject: string; body: string; inReplyTo?: string; cc?: string }) {
  const { cfg, pass } = await creds();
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

export async function testEmail(): Promise<TestResult> {
  try {
    const { cfg, pass } = await creds();
    const count = await withImap(async (c) => {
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
