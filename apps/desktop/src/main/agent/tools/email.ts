import * as mail from "../../services/email";
import { defineTool } from "../types";

const uidList = { type: "array", items: { type: "integer" }, minItems: 1, description: "Email UIDs from email_list_unread" };
const folderProp = { type: "string", description: "Mailbox to act in. Default INBOX." };

export const emailTools = [
  defineTool<{ limit?: number; folder?: string }>({
    name: "email_list_unread",
    description: "List the newest unread emails (uid, from, subject, date, short snippet). Does not mark them as read.",
    parameters: {
      type: "object",
      properties: { limit: { type: "integer", minimum: 1, maximum: 50 }, folder: folderProp },
    },
    summary: (a) => `Checking unread mail${a.folder ? ` in ${a.folder}` : ""}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const { total, emails } = await mail.listUnread(a.limit ?? (ctx.settings.tokenSaver ? 12 : 25), a.folder);
      if (!emails.length) return "No unread emails. ☕";
      return (
        `${total} unread (showing ${emails.length}):\n` +
        emails.map((e) => `• uid ${e.uid} | ${e.date} | ${e.from}\n  “${e.subject}” — ${e.snippet}`).join("\n")
      );
    },
  }),

  defineTool<{ uid: number; folder?: string }>({
    name: "email_read",
    description: "Read one email's full text (for summarizing a thread or drafting a reply).",
    parameters: { type: "object", properties: { uid: { type: "integer" }, folder: folderProp }, required: ["uid"] },
    summary: (a) => `Reading email #${a.uid}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const m = await mail.readEmail(a.uid, a.folder, ctx.settings.tokenSaver ? 4000 : 12000);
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

  defineTool<Record<string, never>>({
    name: "email_list_folders",
    description: "List the mailbox folders/labels on the account.",
    parameters: { type: "object", properties: {} },
    summary: () => "Listing mail folders",
    risk: () => ({ level: "read" }),
    async run() {
      return (await mail.listFolders()).join("\n");
    },
  }),

  defineTool<{ uids: number[]; destination: string; folder?: string }>({
    name: "email_move",
    description:
      "Move emails to another folder. Use destination 'Trash', 'Spam', 'Archive' or an exact folder path from email_list_folders.",
    parameters: {
      type: "object",
      properties: { uids: uidList, destination: { type: "string" }, folder: folderProp },
      required: ["uids", "destination"],
    },
    summary: (a) => `Moving ${a.uids.length} email(s) to ${a.destination}`,
    risk: () => ({ level: "write" }),
    async run(a) {
      const target = await mail.moveEmails(a.uids, a.destination, a.folder);
      return `Moved ${a.uids.length} email(s) to ${target}.`;
    },
  }),

  defineTool<{ uids: number[]; label: string; folder?: string }>({
    name: "email_label",
    description: "Add a label (Gmail) / copy into a folder, keeping the email where it is. Creates the label if missing.",
    parameters: {
      type: "object",
      properties: { uids: uidList, label: { type: "string" }, folder: folderProp },
      required: ["uids", "label"],
    },
    summary: (a) => `Labelling ${a.uids.length} email(s) “${a.label}”`,
    risk: () => ({ level: "write" }),
    async run(a) {
      await mail.copyEmails(a.uids, a.label, a.folder);
      return `Labelled ${a.uids.length} email(s) as ${a.label}.`;
    },
  }),

  defineTool<{ uids: number[]; folder?: string }>({
    name: "email_mark_read",
    description: "Mark emails as read.",
    parameters: { type: "object", properties: { uids: uidList, folder: folderProp }, required: ["uids"] },
    summary: (a) => `Marking ${a.uids.length} email(s) read`,
    risk: () => ({ level: "write" }),
    async run(a) {
      await mail.markRead(a.uids, a.folder);
      return `Marked ${a.uids.length} email(s) as read.`;
    },
  }),

  defineTool<{ to: string; subject: string; body: string; cc?: string; in_reply_to?: string }>({
    name: "email_send",
    description:
      "Send an email from the user's account. Only send when the user asked you to; write the full text yourself and include it here.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string" },
        cc: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        in_reply_to: { type: "string", description: "Message-ID when replying, from email_read" },
      },
      required: ["to", "subject", "body"],
    },
    summary: (a) => `Sending email to ${a.to}`,
    risk: (a) => ({
      level: "high",
      reason: `To: ${a.to}${a.cc ? `\nCc: ${a.cc}` : ""}\nSubject: ${a.subject}\n\n${a.body}`,
    }),
    async run(a) {
      const id = await mail.sendEmail({ to: a.to, cc: a.cc, subject: a.subject, body: a.body, inReplyTo: a.in_reply_to });
      return `Sent ✓ (Message-ID ${id})`;
    },
  }),
];
