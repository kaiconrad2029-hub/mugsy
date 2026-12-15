import * as mail from "../../services/email";
import { defineTool } from "../types";

const uidList = { type: "array", items: { type: "integer" }, minItems: 1, description: "Email UIDs from email_list_unread (for that account)" };
const folderProp = { type: "string", description: "Mailbox to act in. Default INBOX." };
const accountProp = {
  type: "string",
  description: "Which connected email address to use (see the list in your instructions). Needed when more than one account is connected.",
};
const who = (a: { account?: string }) => (a.account ? ` (${a.account})` : "");

/** say plainly which ids did nothing, so the AI can't report them as done */
const skipped = (r: { missing: number[] }) =>
  r.missing.length ? ` ${r.missing.length} id(s) weren't found and were NOT changed: ${r.missing.join(", ")}. Tell the user, and list emails again if needed.` : "";

export const emailTools = [
  defineTool<{ limit?: number; folder?: string; account?: string }>({
    name: "email_list_unread",
    description:
      "List the newest unread emails (uid, from, subject, date, short snippet). Does not mark them as read. Without `account`, lists every connected account.",
    parameters: {
      type: "object",
      properties: { account: accountProp, limit: { type: "integer", minimum: 1, maximum: 50 }, folder: folderProp },
    },
    summary: (a) => `Checking unread mail${a.folder ? ` in ${a.folder}` : ""}${who(a)}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const limit = a.limit ?? (ctx.settings.tokenSaver ? 12 : 25);
      const accounts = a.account ? [a.account] : mail.accountAddresses();
      if (!accounts.length) return mail.resolveAccount().user; // throws the "not set up" message
      const parts: string[] = [];
      for (const acc of accounts) {
        try {
          const { total, emails } = await mail.listUnread(acc, limit, a.folder);
          const head = accounts.length > 1 || a.account ? `## ${acc}\n` : "";
          parts.push(
            head +
              (emails.length
                ? `${total} unread (showing ${emails.length}):\n` +
                  emails.map((e) => `• uid ${e.uid} | ${e.date} | ${e.from}\n  “${e.subject}” — ${e.snippet}`).join("\n")
                : "No unread emails. ☕"),
          );
        } catch (e) {
          parts.push(`## ${acc}\nError: ${(e as Error).message}`);
        }
      }
      return parts.join("\n\n") + (accounts.length > 1 ? "\n\n(UIDs are per account — pass the same `account` when acting on them.)" : "");
    },
  }),

  defineTool<{ uid: number; folder?: string; account?: string }>({
    name: "email_read",
    description: "Read one email's full text (for summarizing a thread or drafting a reply).",
    parameters: { type: "object", properties: { account: accountProp, uid: { type: "integer" }, folder: folderProp }, required: ["uid"] },
    summary: (a) => `Reading email #${a.uid}${who(a)}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const m = await mail.readEmail(a.account, a.uid, a.folder, ctx.settings.tokenSaver ? 4000 : 12000);
      return [
        `From: ${m.from}`,
        `To: ${m.to}`,
        `Date: ${m.date}`,
        `Subject: ${m.subject}`,
        `Message-ID: ${m.messageId}`,
        m.attachments.length ? `Attachments: ${m.attachments.join(", ")}` : "",
        "---",
        m.body,
      ]
        .filter(Boolean)
        .join("\n");
    },
  }),

  defineTool<{ account?: string }>({
    name: "email_list_folders",
    description: "List the mailbox folders/labels on an account.",
    parameters: { type: "object", properties: { account: accountProp } },
    summary: (a) => `Listing mail folders${who(a)}`,
    risk: () => ({ level: "read" }),
    async run(a) {
      return (await mail.listFolders(a.account)).join("\n");
    },
  }),

  defineTool<{ uids: number[]; destination: string; folder?: string; account?: string }>({
    name: "email_move",
    description:
      "Move emails to another folder. Use destination 'Trash', 'Spam', 'Archive' or an exact folder path from email_list_folders.",
    parameters: {
      type: "object",
      properties: { account: accountProp, uids: uidList, destination: { type: "string" }, folder: folderProp },
      required: ["uids", "destination"],
    },
    summary: (a) => `Moving ${a.uids.length} email(s) to ${a.destination}${who(a)}`,
    risk: () => ({ level: "write" }),
    async run(a) {
      const r = await mail.moveEmails(a.account, a.uids, a.destination, a.folder);
      return `Moved ${r.done} email(s) to ${r.target} on ${r.account}.${skipped(r)}`;
    },
  }),

  defineTool<{ uids: number[]; label: string; folder?: string; account?: string }>({
    name: "email_label",
    description: "Add a label (Gmail) / copy into a folder, keeping the email where it is. Creates the label if missing.",
    parameters: {
      type: "object",
      properties: { account: accountProp, uids: uidList, label: { type: "string" }, folder: folderProp },
      required: ["uids", "label"],
    },
    summary: (a) => `Labelling ${a.uids.length} email(s) “${a.label}”${who(a)}`,
    risk: () => ({ level: "write" }),
    async run(a) {
      const r = await mail.copyEmails(a.account, a.uids, a.label, a.folder);
      return `Labelled ${r.done} email(s) as ${a.label} on ${r.account}.${skipped(r)}`;
    },
  }),

  defineTool<{ uids: number[]; folder?: string; account?: string }>({
    name: "email_mark_read",
    description: "Mark emails as read.",
    parameters: { type: "object", properties: { account: accountProp, uids: uidList, folder: folderProp }, required: ["uids"] },
    summary: (a) => `Marking ${a.uids.length} email(s) read${who(a)}`,
    risk: () => ({ level: "write" }),
    async run(a) {
      const r = await mail.markRead(a.account, a.uids, a.folder);
      return `Marked ${r.done} email(s) as read on ${r.account}.${skipped(r)}`;
    },
  }),

  defineTool<{ to: string; subject: string; body: string; cc?: string; in_reply_to?: string; account?: string }>({
    name: "email_send",
    description:
      "Send an email from one of the user's accounts. Only send when the user asked you to; write the full text yourself and include it here.",
    parameters: {
      type: "object",
      properties: {
        account: { ...accountProp, description: "Which connected address to send from. Needed when more than one account is connected." },
        to: { type: "string" },
        cc: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        in_reply_to: { type: "string", description: "Message-ID when replying, from email_read" },
      },
      required: ["to", "subject", "body"],
    },
    summary: (a) => `Sending email to ${a.to}${a.account ? ` from ${a.account}` : ""}`,
    risk: (a) => {
      let from = a.account ?? "";
      try {
        from = mail.resolveAccount(a.account).user;
      } catch {
        /* reported when it runs */
      }
      return {
        level: "high",
        reason: `${from ? `From: ${from}\n` : ""}To: ${a.to}${a.cc ? `\nCc: ${a.cc}` : ""}\nSubject: ${a.subject}\n\n${a.body}`,
      };
    },
    async run(a) {
      const id = await mail.sendEmail(a.account, { to: a.to, cc: a.cc, subject: a.subject, body: a.body, inReplyTo: a.in_reply_to });
      return `Sent ✓ (Message-ID ${id})`;
    },
  }),
];
