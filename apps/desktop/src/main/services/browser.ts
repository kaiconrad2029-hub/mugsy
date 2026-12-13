/**
 * Playwright controller running in a dedicated, persistent Mugsy browser
 * profile (userData/browser-profile) — separate from the user's own browser.
 *
 * Token saver: instead of raw HTML we hand the LLM a compact list of
 * interactive elements, each tagged with a short ref like [e12]. Click/type
 * tools then target `[data-mugsy-ref="e12"]`.
 */
import { app } from "electron";
import { join } from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import type { BrowserChannel, BrowserStatus } from "../../shared/types";
import { getSettings } from "./settings";

export type LoginOutcome = "logged_in" | "needs_human" | "form_not_found" | "still_on_login" ;

// Runs inside the page. Kept as a string so bundlers can't rewrite it.
const SNAPSHOT_JS = String.raw`
(({ maxEls, maxText }) => {
  const SEL = 'a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=switch],[role=combobox],[role=textbox],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])';
  document.querySelectorAll('[data-mugsy-ref]').forEach(el => el.removeAttribute('data-mugsy-ref'));
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  const vh = innerHeight;
  const visible = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const labelFor = el => {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(' ').map(id => document.getElementById(id)?.innerText || '').join(' '); if (clean(t)) return t; }
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return l.innerText; }
    const wrap = el.closest('label'); if (wrap && wrap !== el) return wrap.innerText;
    return el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') ||
      el.querySelector('img[alt]')?.getAttribute('alt') || el.getAttribute('name') || el.value || '';
  };
  const roleOf = el => {
    const r = el.getAttribute('role'); if (r) return r;
    const t = el.tagName.toLowerCase();
    if (t === 'a') return 'link';
    if (t === 'input') { const ty = (el.getAttribute('type') || 'text').toLowerCase();
      return ({ checkbox: 'checkbox', radio: 'radio', submit: 'button', button: 'button', reset: 'button', image: 'button', search: 'searchbox', password: 'password', email: 'email', file: 'file' })[ty] || 'textbox'; }
    if (t === 'select') return 'select';
    if (t === 'textarea') return 'textbox';
    if (el.isContentEditable) return 'textbox';
    return t === 'button' || t === 'summary' ? 'button' : 'clickable';
  };
  const all = [...document.querySelectorAll(SEL)].filter(visible);
  const scored = all.map((el, i) => { const r = el.getBoundingClientRect(); const inView = r.bottom > 0 && r.top < vh;
    return { el, i, score: inView ? 0 : (r.top < 0 ? 2 : 1 + r.top / vh) }; });
  const keep = scored.slice().sort((a, b) => a.score - b.score || a.i - b.i).slice(0, maxEls).sort((a, b) => a.i - b.i);
  const lines = [];
  let n = 0;
  for (const { el } of keep) {
    const ref = 'e' + (++n);
    el.setAttribute('data-mugsy-ref', ref);
    const role = roleOf(el);
    let line = '[' + ref + '] ' + role + ' "' + cut(clean(labelFor(el)), 80) + '"';
    const t = el.tagName.toLowerCase();
    if (role === 'password') line += ' (value hidden)';
    else if (t === 'input' || t === 'textarea') { const v = clean(el.value); if (v && !['submit','button'].includes(el.type)) line += ' value="' + cut(v, 40) + '"'; }
    if (t === 'select') line += ' selected="' + cut(clean(el.selectedOptions?.[0]?.text), 40) + '" options=[' + [...el.options].slice(0, 8).map(o => cut(clean(o.text), 24)).join(' | ') + (el.options.length > 8 ? ' | …' : '') + ']';
    if (el.checked !== undefined && (role === 'checkbox' || role === 'radio')) line += el.checked ? ' [checked]' : ' [unchecked]';
    if (el.disabled) line += ' [disabled]';
    if (t === 'a') { const h = el.getAttribute('href') || ''; if (h && !h.startsWith('javascript')) line += ' → ' + cut(h, 60); }
    lines.push(line);
  }
  const heads = [...document.querySelectorAll('h1,h2,h3')].filter(visible).slice(0, 12).map(h => h.tagName[1] === '1' ? '# ' + cut(clean(h.innerText), 90) : '## ' + cut(clean(h.innerText), 90));
  const main = document.querySelector('main,[role=main],article') || document.body;
  const text = cut(clean(main?.innerText || ''), maxText);
  const extra = all.length > keep.length ? '\n(+' + (all.length - keep.length) + ' more elements off-screen — scroll and snapshot again to see them)' : '';
  const sy = Math.round(scrollY), sh = document.documentElement.scrollHeight;
  return 'Title: ' + document.title + '\nURL: ' + location.href + '\nScroll: ' + sy + '/' + Math.max(0, sh - vh) + 'px' +
    (heads.length ? '\n\nHeadings:\n' + heads.join('\n') : '') +
    '\n\nInteractive elements:\n' + (lines.join('\n') || '(none)') + extra +
    '\n\nText excerpt:\n' + text;
})
`;

const CHALLENGE_RE =
  /verification code|two[- ]factor|2-step|2fa|authenticator app|one[- ]time (pass)?code|security code|captcha|verify (it'?s|that it'?s) you|i'?m not a robot|confirm it'?s you|approve (the )?sign[- ]in|check your (phone|email)/i;

export class BrowserController {
  private context: BrowserContext | null = null;
  private launching: Promise<BrowserContext> | null = null;
  onStatus: (s: BrowserStatus) => void = () => {};

  get isOpen() {
    return this.context !== null;
  }

  private async launch(): Promise<BrowserContext> {
    const { browserChannel, browserHeadless } = getSettings();
    const userDataDir = join(app.getPath("userData"), "browser-profile");
    const order: (BrowserChannel | undefined)[] =
      browserChannel === "auto" ? ["chrome", "msedge", undefined] : [browserChannel === "chromium" ? undefined : browserChannel];
    let lastErr: unknown;
    for (const channel of order) {
      try {
        const ctx = await chromium.launchPersistentContext(userDataDir, {
          headless: browserHeadless,
          channel: channel as string | undefined,
          viewport: { width: 1280, height: 800 },
        });
        ctx.on("close", () => {
          this.context = null;
          this.onStatus({ open: false });
        });
        return ctx;
      } catch (e) {
        lastErr = e;
      }
    }
    throw new Error(
      "Mugsy couldn't start a browser. Install Google Chrome or Microsoft Edge, or run " +
        "`npx playwright install chromium` once. Details: " +
        (lastErr instanceof Error ? lastErr.message.split("\n")[0] : String(lastErr)),
    );
  }

  async ensure(): Promise<BrowserContext> {
    if (this.context) return this.context;
    if (!this.launching) {
      this.launching = this.launch().finally(() => (this.launching = null));
    }
    this.context = await this.launching;
    return this.context;
  }

  async page(): Promise<Page> {
    const ctx = await this.ensure();
    const pages = ctx.pages().filter((p) => !p.isClosed());
    const page = pages.at(-1) ?? (await ctx.newPage());
    return page;
  }

  private async settle(page: Page) {
    await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
  }

  async pushStatus() {
    if (!this.context) return this.onStatus({ open: false });
    try {
      const page = await this.page();
      const buf = await page.screenshot({ type: "jpeg", quality: 45, scale: "css", timeout: 5000 });
      this.onStatus({
        open: true,
        url: page.url(),
        title: await page.title(),
        screenshot: `data:image/jpeg;base64,${buf.toString("base64")}`,
      });
    } catch {
      /* page mid-navigation; next action will refresh */
    }
  }

  async navigate(url: string): Promise<string> {
    const target = /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`;
    const u = new URL(target);
    if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http(s) URLs are allowed.");
    const page = await this.page();
    await page.goto(u.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
    await this.settle(page);
    void this.pushStatus();
    return `Opened ${page.url()} — "${await page.title()}"`;
  }

  async snapshot(compact: boolean): Promise<string> {
    const page = await this.page();
    const args = compact ? { maxEls: 60, maxText: 1200 } : { maxEls: 180, maxText: 5000 };
    const fn = `(${SNAPSHOT_JS.trim()})(${JSON.stringify(args)})`;
    return (await page.evaluate(fn)) as string;
  }

  private async byRef(ref: string): Promise<{ page: Page; loc: Locator }> {
    const clean = ref.replace(/[^a-z0-9]/gi, "");
    const page = await this.page();
    const loc = page.locator(`[data-mugsy-ref="${clean}"]`).first();
    if ((await loc.count()) === 0) {
      throw new Error(`Element [${clean}] not found — the page changed. Call browser_snapshot again for fresh refs.`);
    }
    return { page, loc };
  }

  /** label + url for risk checks before acting */
  async describe(ref: string): Promise<{ label: string; url: string; isPassword: boolean }> {
    const { page, loc } = await this.byRef(ref);
    const info = await loc.evaluate((el: Element) => {
      const e = el as HTMLInputElement;
      return {
        label: (e.getAttribute("aria-label") || e.innerText || e.value || e.getAttribute("placeholder") || "").slice(0, 120),
        isPassword: e.type === "password",
      };
    });
    return { ...info, url: page.url() };
  }

  async click(ref: string) {
    const { page, loc } = await this.byRef(ref);
    await loc.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
    await loc.click({ timeout: 8000 });
    await this.settle(page);
    void this.pushStatus();
    return `Clicked [${ref}]. Now on ${page.url()}`;
  }

  async type(ref: string, text: string, submit?: boolean) {
    const { page, loc } = await this.byRef(ref);
    try {
      await loc.fill(text, { timeout: 6000 });
    } catch {
      await loc.click({ timeout: 4000 });
      await loc.pressSequentially(text, { delay: 15 });
    }
    if (submit) {
      await loc.press("Enter");
      await this.settle(page);
    }
    void this.pushStatus();
    return `Typed into [${ref}]${submit ? " and pressed Enter" : ""}.`;
  }

  async select(ref: string, value: string) {
    const { loc } = await this.byRef(ref);
    try {
      await loc.selectOption({ label: value }, { timeout: 5000 });
    } catch {
      await loc.selectOption(value, { timeout: 5000 });
    }
    void this.pushStatus();
    return `Selected "${value}" in [${ref}].`;
  }

  async scroll(direction: "up" | "down", amount = 700) {
    const page = await this.page();
    await page.mouse.wheel(0, direction === "down" ? amount : -amount);
    await page.waitForTimeout(400);
    void this.pushStatus();
    return `Scrolled ${direction}.`;
  }

  async back() {
    const page = await this.page();
    await page.goBack({ timeout: 15000 }).catch(() => null);
    await this.settle(page);
    void this.pushStatus();
    return `Went back to ${page.url()}`;
  }

  async pageText(maxChars: number) {
    const page = await this.page();
    const text = await page.evaluate(() => document.body?.innerText ?? "");
    const clean = text.replace(/\n{3,}/g, "\n\n").trim();
    return clean.length > maxChars ? clean.slice(0, maxChars) + "\n…[truncated]" : clean;
  }

  async bringToFront() {
    const page = await this.page();
    await page.bringToFront();
  }

  async detectChallenge(page?: Page): Promise<string | null> {
    const p = page ?? (await this.page());
    const frame = await p
      .locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare"], iframe[title*="captcha" i]')
      .count();
    if (frame) return "a CAPTCHA";
    if (await p.locator('input[autocomplete="one-time-code"]').count()) return "a one-time verification code";
    const body = (await p.evaluate(() => document.body?.innerText ?? "").catch(() => "")).slice(0, 6000);
    const m = body.match(CHALLENGE_RE);
    return m ? `a verification step ("${m[0]}")` : null;
  }

  /**
   * Fill a saved site's login form locally. The password goes straight from
   * the OS vault into the page and is never returned or logged.
   */
  async login(loginUrl: string, username: string, password: string): Promise<{ outcome: LoginOutcome; note: string }> {
    const page = await this.page();
    await page.goto(loginUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await this.settle(page);

    const userSel =
      'input[autocomplete="username"], input[type="email"], input[name*="user" i], input[name*="email" i], input[name*="login" i], input[id*="user" i], input[id*="email" i], input[id*="login" i]';
    const passSel = 'input[type="password"]';
    const firstVisible = async (sel: string) => {
      const all = page.locator(sel);
      const n = await all.count();
      for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
      return null;
    };

    const user = await firstVisible(userSel);
    let pass = await firstVisible(passSel);
    if (!user && !pass) {
      const challenge = await this.detectChallenge(page);
      if (challenge) return { outcome: "needs_human", note: `The page is showing ${challenge}.` };
      return { outcome: "form_not_found", note: `No login form found at ${page.url()}.` };
    }

    if (user && username) await user.fill(username);

    if (!pass && user) {
      // two-step login (username first, then password)
      const next = await firstVisible(
        'button[type="submit"], input[type="submit"], button:has-text("Next"), button:has-text("Continue"), [role=button]:has-text("Next")',
      );
      if (next) await next.click().catch(() => user.press("Enter"));
      else await user.press("Enter");
      await page.locator(passSel).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
      pass = await firstVisible(passSel);
    }

    if (!pass) {
      const challenge = await this.detectChallenge(page);
      void this.pushStatus();
      return challenge
        ? { outcome: "needs_human", note: `The site asked for ${challenge} before the password.` }
        : { outcome: "form_not_found", note: "Entered the username but no password field appeared." };
    }

    await pass.fill(password);
    await pass.press("Enter");
    await this.settle(page);
    await page.waitForTimeout(1500);

    const challenge = await this.detectChallenge(page);
    void this.pushStatus();
    if (challenge) return { outcome: "needs_human", note: `The site is asking for ${challenge}.` };
    if (await firstVisible(passSel)) return { outcome: "still_on_login", note: "The login form is still showing — the credentials may be wrong." };
    return { outcome: "logged_in", note: `Signed in. Now on ${page.url()}` };
  }

  async close() {
    const ctx = this.context;
    this.context = null;
    await ctx?.close().catch(() => {});
    this.onStatus({ open: false });
  }
}

export const browser = new BrowserController();
