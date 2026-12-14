import { findSite, getSitePassword, listSites } from "../../services/vault";
import { defineTool, type Risk, type ToolContext } from "../types";

const MONEY_URL = /checkout|\/cart|basket|payment|billing|\/pay\b|purchase|order\/(review|confirm)|subscribe|donate/i;
const MONEY_LABEL =
  /place (your )?order|pay( now)?\b|buy( now)?\b|purchase|complete (order|purchase|payment)|confirm (order|payment|purchase)|submit (order|payment)|checkout|subscribe|start (free )?trial|donate|send money|transfer/i;

/** Clicking/typing on financial checkout pages is "high risk". */
async function moneyRisk(ref: string, ctx: ToolContext, verb: string): Promise<Risk> {
  try {
    const d = await ctx.browser().describe(ref);
    if (MONEY_LABEL.test(d.label) || MONEY_URL.test(d.url)) {
      return {
        level: "high",
        reason: `This looks like a payment/checkout step.\nPage: ${d.url}\n${verb}: “${d.label || ref}”`,
      };
    }
  } catch {
    /* element lookup fails later with a clearer message */
  }
  return { level: "write" };
}

export const webTools = [
  defineTool<{ url: string }>({
    name: "browser_navigate",
    description: "Open a URL in this chat's browser tab (shown in the app's preview panel). Returns the page title; call browser_snapshot next to see what's on it.",
    parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    summary: (a) => `Opening ${a.url}`,
    risk: () => ({ level: "write" }),
    run: (a, ctx) => ctx.browser().navigate(a.url),
  }),

  defineTool<Record<string, never>>({
    name: "browser_snapshot",
    description:
      "Get a compact snapshot of the current page: headings, interactive elements tagged with refs like [e7], and a text excerpt. Use the refs with browser_click / browser_type.",
    parameters: { type: "object", properties: {} },
    summary: () => "Reading the page",
    risk: () => ({ level: "read" }),
    run: (_a, ctx) => ctx.browser().snapshot(ctx.settings.tokenSaver),
  }),

  defineTool<{ ref: string }>({
    name: "browser_click",
    description: "Click an element by its ref from the latest browser_snapshot (e.g. 'e12').",
    parameters: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"] },
    summary: (a) => `Clicking [${a.ref}]`,
    risk: (a, ctx) => moneyRisk(a.ref, ctx, "Click"),
    run: (a, ctx) => ctx.browser().click(a.ref),
  }),

  defineTool<{ ref: string; text: string; submit?: boolean }>({
    name: "browser_type",
    description:
      "Type text into an input by ref (replaces existing text). submit=true presses Enter afterwards. Never type passwords — use login_to_saved_site.",
    parameters: {
      type: "object",
      properties: { ref: { type: "string" }, text: { type: "string" }, submit: { type: "boolean" } },
      required: ["ref", "text"],
    },
    summary: (a) => `Typing into [${a.ref}]`,
    risk: (a, ctx) => moneyRisk(a.ref, ctx, "Fill"),
    async run(a, ctx) {
      const d = await ctx.browser().describe(a.ref);
      if (d.isPassword) {
        throw new Error("That's a password field. Use list_saved_sites + login_to_saved_site so the password never passes through the chat.");
      }
      return ctx.browser().type(a.ref, a.text, a.submit);
    },
  }),

  defineTool<{ ref: string; option: string }>({
    name: "browser_select",
    description: "Choose an option in a <select> dropdown by its visible label.",
    parameters: {
      type: "object",
      properties: { ref: { type: "string" }, option: { type: "string" } },
      required: ["ref", "option"],
    },
    summary: (a) => `Choosing “${a.option}”`,
    risk: (a, ctx) => moneyRisk(a.ref, ctx, "Select"),
    run: (a, ctx) => ctx.browser().select(a.ref, a.option),
  }),

  defineTool<{ direction: "up" | "down" }>({
    name: "browser_scroll",
    description: "Scroll the page up or down by about one screen.",
    parameters: {
      type: "object",
      properties: { direction: { type: "string", enum: ["up", "down"] } },
      required: ["direction"],
    },
    summary: (a) => `Scrolling ${a.direction}`,
    risk: () => ({ level: "read" }),
    run: (a, ctx) => ctx.browser().scroll(a.direction),
  }),

  defineTool<Record<string, never>>({
    name: "browser_back",
    description: "Go back to the previous page.",
    parameters: { type: "object", properties: {} },
    summary: () => "Going back",
    risk: () => ({ level: "read" }),
    run: (_a, ctx) => ctx.browser().back(),
  }),

  defineTool<Record<string, never>>({
    name: "browser_page_text",
    description: "Get the readable text of the whole current page (for answering questions about an article or results page).",
    parameters: { type: "object", properties: {} },
    summary: () => "Reading the page text",
    risk: () => ({ level: "read" }),
    run: (_a, ctx) => ctx.browser().pageText(ctx.settings.tokenSaver ? 5000 : 16000),
  }),

  defineTool<{ reason: string }>({
    name: "browser_wait_for_user",
    description:
      "Pause and ask the user to do something themselves in this chat's browser panel (solve a CAPTCHA, enter a 2FA code, approve a sign-in). Resumes when they click Continue.",
    parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"] },
    summary: () => "Waiting for you in the browser",
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      ctx.browser().bringToFront();
      const done = await ctx.ask("human", "Your turn in the browser", `${a.reason}\nUse the browser panel on the right, then click Continue.`, "I'm done — continue");
      return done ? "The user finished and clicked Continue. Take a fresh snapshot." : "The user cancelled. Stop and summarize.";
    },
  }),

  defineTool<Record<string, never>>({
    name: "list_saved_sites",
    description: "List the user's Saved Sites (id, name, url, username). Passwords are never included.",
    parameters: { type: "object", properties: {} },
    summary: () => "Checking Saved Sites",
    risk: () => ({ level: "read" }),
    async run() {
      const sites = listSites();
      if (!sites.length) return "No saved sites. The user can add some in Saved Sites.";
      return sites.map((s) => `• id=${s.id} | ${s.name} | ${s.url} | user: ${s.username}${s.hasPassword ? "" : " (no password saved)"}`).join("\n");
    },
  }),

  defineTool<{ site_id: string }>({
    name: "login_to_saved_site",
    description:
      "Sign in to one of the user's Saved Sites. Muggo fills the username and password locally from the OS vault — you never see the password. If 2FA/CAPTCHA appears, the user is asked to finish it.",
    parameters: {
      type: "object",
      properties: { site_id: { type: "string", description: "id (or exact name/domain) from list_saved_sites" } },
      required: ["site_id"],
    },
    summary: (a) => `Signing in to saved site ${a.site_id}`,
    risk: () => ({ level: "write" }),
    async run(a, ctx) {
      const site = findSite(a.site_id);
      if (!site) return `No saved site "${a.site_id}". Call list_saved_sites to see valid ids.`;
      const password = await getSitePassword(site.id);
      if (!password) return `No password is saved for ${site.name}. Ask the user to add it in Saved Sites.`;
      const res = await ctx.browser().login(site.loginUrl, site.username, password);
      if (res.outcome !== "needs_human") return `${res.outcome}: ${res.note}`;

      ctx.browser().bringToFront();
      const ok = await ctx.ask(
        "human",
        `${site.name} needs you for a moment`,
        `${res.note}\nPlease complete it in the browser panel on the right, then click Continue. Muggo never solves CAPTCHAs or reads your codes.`,
        "I'm done — continue",
      );
      if (!ok) return "The user cancelled the sign-in.";
      const still = await ctx.browser().detectChallenge();
      return still ? `Still seeing ${still}. Ask the user what to do.` : `logged_in: verification finished. Now on the site.`;
    },
  }),
];
