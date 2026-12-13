/**
 * Mugsy's built-in browser.
 *
 * Every chat gets its own browser tab: an Electron WebContentsView that lives inside the
 * Mugsy window and is shown in the chat's preview panel (no separate Chrome window).
 * All tabs share one private, persistent profile ("persist:mugsy-web"), separate from
 * the user's own browser, so sign-ins survive restarts.
 *
 * Pages are driven through the Chrome DevTools Protocol (webContents.debugger), which keeps
 * working while the Mugsy window is minimized or the tab is hidden — background throttling
 * is switched off for these views.
 *
 * Token saver: instead of raw HTML the AI gets a compact list of interactive elements,
 * each tagged with a short ref like [e12]; click/type target `[data-mugsy-ref="e12"]`.
 */
import { BrowserWindow, session, WebContentsView, type Session, type WebContents } from "electron";
import type { BrowserStatus, Rect } from "../../shared/types";

export type LoginOutcome = "logged_in" | "needs_human" | "form_not_found" | "still_on_login";

const PARTITION = "persist:mugsy-web";
const DEFAULT_BOUNDS: Rect = { x: 0, y: 0, width: 1100, height: 760 };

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const js = (v: unknown) => JSON.stringify(v);
const cleanRef = (ref: string) => ref.replace(/[^a-z0-9]/gi, "");

/* ------------------------------------------------------------------ */
/* Host: which chat's tab is on screen, and where                       */
/* ------------------------------------------------------------------ */

type StatusListener = (chatId: string, status: BrowserStatus) => void;
type FocusListener = (chatId: string) => void;

class BrowserHost {
  private win: BrowserWindow | null = null;
  private tabs = new Map<string, AgentBrowser>();
  private shown: { chatId: string; rect: Rect } | null = null;
  private sessionReady = false;
  onStatus: StatusListener = () => {};
  onFocus: FocusListener = () => {};
  onNote: (chatId: string, text: string) => void = () => {};

  attachWindow(win: BrowserWindow) {
    this.win = win;
    for (const t of this.tabs.values()) t.mount(win);
  }

  get window() {
    return this.win;
  }

  session(): Session {
    const ses = session.fromPartition(PARTITION);
    if (!this.sessionReady) {
      this.sessionReady = true;
      // Pages may not use the camera, mic, location, notifications, etc.
      ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
      ses.setPermissionCheckHandler(() => false);
      // No silent downloads into the user's computer from pages the AI visits.
      ses.on("will-download", (_e, item, wc) => {
        item.cancel();
        const owner = [...this.tabs.values()].find((t) => t.webContents === wc);
        if (owner) this.onNote(owner.chatId, `Blocked a download (${item.getFilename()}). Mugsy's browser doesn't download files.`);
      });
    }
    return ses;
  }

  tab(chatId: string): AgentBrowser {
    let t = this.tabs.get(chatId);
    if (!t) {
      t = new AgentBrowser(chatId, this);
      this.tabs.set(chatId, t);
    }
    return t;
  }

  existing(chatId: string) {
    return this.tabs.get(chatId);
  }

  /** the renderer reports where the preview panel is; show that chat's tab there */
  show(chatId: string, rect: Rect) {
    this.shown = { chatId, rect };
    for (const [id, t] of this.tabs) {
      if (id === chatId) t.place(rect, true);
      else t.place(null, false);
    }
  }

  hide(chatId?: string) {
    if (chatId && this.shown?.chatId !== chatId) return;
    this.shown = null;
    for (const t of this.tabs.values()) t.place(null, false);
  }

  placementFor(chatId: string): Rect | null {
    return this.shown?.chatId === chatId ? this.shown.rect : null;
  }

  async close(chatId: string) {
    const t = this.tabs.get(chatId);
    this.tabs.delete(chatId);
    await t?.destroy();
  }

  async closeAll() {
    for (const id of [...this.tabs.keys()]) await this.close(id);
  }
}

export const browsers = new BrowserHost();

/* ------------------------------------------------------------------ */
/* One chat's tab                                                       */
/* ------------------------------------------------------------------ */

export class AgentBrowser {
  private view: WebContentsView | null = null;
  private cdp = false;
  private lastBounds: Rect = DEFAULT_BOUNDS;

  constructor(
    readonly chatId: string,
    private host: BrowserHost,
  ) {}

  get webContents(): WebContents | null {
    return this.view?.webContents ?? null;
  }

  get isOpen() {
    return this.view !== null && !this.view.webContents.isDestroyed();
  }

  status(): BrowserStatus {
    const wc = this.webContents;
    if (!wc || wc.isDestroyed()) return { open: false };
    return {
      open: true,
      url: wc.getURL(),
      title: wc.getTitle(),
      loading: wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
    };
  }

  private emit() {
    this.host.onStatus(this.chatId, this.status());
  }

  /** create the tab on first use */
  private ensure(): WebContents {
    if (this.view && !this.view.webContents.isDestroyed()) return this.view.webContents;
    const view = new WebContentsView({
      webPreferences: {
        session: this.host.session(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false, // keep working while minimized / hidden
        spellcheck: false,
      },
    });
    view.setBackgroundColor("#FFFFFF");
    // match the rounded preview box it sits in
    view.setBorderRadius(13);
    this.view = view;
    const wc = view.webContents;
    wc.setBackgroundThrottling(false);

    // links that open new windows load in the same tab instead
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void wc.loadURL(url);
      return { action: "deny" };
    });
    wc.on("will-navigate", (e, url) => {
      if (!/^https?:\/\//i.test(url) && !url.startsWith("about:")) e.preventDefault();
    });
    for (const ev of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading"] as const) {
      wc.on(ev as "did-stop-loading", () => this.emit());
    }
    wc.on("render-process-gone", () => {
      this.host.onNote(this.chatId, "The page crashed. Mugsy will reopen it on the next web step.");
      void this.destroy();
    });

    try {
      wc.debugger.attach("1.3");
      this.cdp = true;
    } catch {
      this.cdp = false; // DevTools already attached — fall back to Electron input events
    }

    const win = this.host.window;
    if (win) this.mount(win);
    this.emit();
    return wc;
  }

  mount(win: BrowserWindow) {
    if (!this.view) return;
    if (!win.contentView.children.includes(this.view)) win.contentView.addChildView(this.view);
    const rect = this.host.placementFor(this.chatId);
    this.place(rect, rect !== null);
  }

  /** show at rect, or keep laid out at its last size but hidden */
  place(rect: Rect | null, visible: boolean) {
    if (!this.view) return;
    if (rect && rect.width > 40 && rect.height > 40) {
      this.lastBounds = rect;
      this.view.setBounds(rect);
    } else {
      this.view.setBounds(this.lastBounds);
    }
    this.view.setVisible(visible && rect !== null);
  }

  async destroy() {
    const v = this.view;
    this.view = null;
    if (!v) return;
    try {
      this.host.window?.contentView.removeChildView(v);
    } catch {
      /* window already gone */
    }
    if (!v.webContents.isDestroyed()) v.webContents.close();
    this.host.onStatus(this.chatId, { open: false });
  }

  /** ask the UI to show this chat's browser (e.g. for 2FA) */
  bringToFront() {
    this.ensure();
    this.host.onFocus(this.chatId);
  }

  /* ---------------- low-level helpers ---------------- */

  private async run<T>(code: string): Promise<T> {
    const wc = this.ensure();
    return (await wc.executeJavaScript(code, true)) as T;
  }

  private async send(method: string, params: Record<string, unknown>) {
    const wc = this.ensure();
    return wc.debugger.sendCommand(method, params);
  }

  private async settle(timeout = 15000) {
    const wc = this.ensure();
    if (wc.isLoading()) {
      await Promise.race([new Promise<void>((r) => wc.once("did-stop-loading", () => r())), sleep(timeout)]);
    }
    await sleep(450);
    this.emit();
  }

  private async mouseClick(x: number, y: number) {
    const wc = this.ensure();
    if (this.cdp) {
      await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    } else {
      wc.sendInputEvent({ type: "mouseDown", x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1 });
      wc.sendInputEvent({ type: "mouseUp", x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1 });
    }
  }

  private async pressEnter() {
    const wc = this.ensure();
    if (this.cdp) {
      const base = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
      await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: "\r" });
      await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    } else {
      wc.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
      wc.sendInputEvent({ type: "char", keyCode: "\r" });
      wc.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
    }
  }

  private async insertText(text: string) {
    if (this.cdp) await this.send("Input.insertText", { text });
    else this.ensure().insertText(text);
  }

  /** scroll element into view, return its centre in viewport CSS pixels */
  private async locate(ref: string): Promise<{ x: number; y: number }> {
    const r = cleanRef(ref);
    const box = await this.run<{ x: number; y: number } | null>(`(() => {
      const el = document.querySelector('[data-mugsy-ref="${r}"]');
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    })()`);
    if (!box) throw new Error(`Element [${r}] not found — the page changed. Call browser_snapshot again for fresh refs.`);
    await sleep(120);
    return box;
  }

  /* ---------------- actions used by the tools ---------------- */

  async navigate(url: string): Promise<string> {
    const target = /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`;
    const u = new URL(target);
    if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http(s) URLs are allowed.");
    const wc = this.ensure();
    try {
      await Promise.race([
        wc.loadURL(u.toString()),
        sleep(30000).then(() => {
          throw new Error("timeout");
        }),
      ]);
    } catch (e) {
      // redirects and in-page navigations reject loadURL with ERR_ABORTED; the page still loads
      const msg = e instanceof Error ? e.message : String(e);
      if (!/ERR_ABORTED|\(-3\)|timeout/.test(msg)) throw new Error(`Couldn't open ${u.host}: ${msg.split("\n")[0]}`);
    }
    await this.settle();
    return `Opened ${wc.getURL()} — "${wc.getTitle()}"`;
  }

  async snapshot(compact: boolean): Promise<string> {
    this.ensure();
    if (!this.webContents?.getURL()) return "No page is open yet. Use browser_navigate first.";
    const args = compact ? { maxEls: 60, maxText: 1200 } : { maxEls: 180, maxText: 5000 };
    return this.run<string>(`(${SNAPSHOT_JS.trim()})(${js(args)})`);
  }

  async describe(ref: string): Promise<{ label: string; url: string; isPassword: boolean }> {
    const r = cleanRef(ref);
    const info = await this.run<{ label: string; isPassword: boolean } | null>(`(() => {
      const e = document.querySelector('[data-mugsy-ref="${r}"]');
      if (!e) return null;
      return { label: (e.getAttribute('aria-label') || e.innerText || e.value || e.getAttribute('placeholder') || '').slice(0, 120), isPassword: e.type === 'password' };
    })()`);
    if (!info) throw new Error(`Element [${r}] not found — call browser_snapshot again for fresh refs.`);
    return { ...info, url: this.webContents?.getURL() ?? "" };
  }

  async click(ref: string) {
    const { x, y } = await this.locate(ref);
    await this.mouseClick(x, y);
    await sleep(300);
    await this.settle();
    return `Clicked [${cleanRef(ref)}]. Now on ${this.webContents?.getURL()}`;
  }

  async type(ref: string, text: string, submit?: boolean) {
    const r = cleanRef(ref);
    const ok = await this.run<boolean>(`(() => {
      const el = document.querySelector('[data-mugsy-ref="${r}"]');
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.focus();
      if ('select' in el && typeof el.select === 'function') el.select();
      else if (el.isContentEditable) document.execCommand('selectAll');
      return true;
    })()`);
    if (!ok) throw new Error(`Element [${r}] not found — call browser_snapshot again for fresh refs.`);
    await this.insertText(text);
    // make sure frameworks (React, Vue…) saw the new value
    await this.run(`(() => {
      const el = document.querySelector('[data-mugsy-ref="${r}"]');
      if (!el || el.isContentEditable || el.value === ${js(text)}) return;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, ${js(text)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    if (submit) {
      await this.pressEnter();
      await sleep(300);
      await this.settle();
    }
    this.emit();
    return `Typed into [${r}]${submit ? " and pressed Enter" : ""}.`;
  }

  async select(ref: string, value: string) {
    const r = cleanRef(ref);
    const res = await this.run<string>(`(() => {
      const el = document.querySelector('[data-mugsy-ref="${r}"]');
      if (!el || el.tagName !== 'SELECT') return 'not-select';
      const want = ${js(value)}.toLowerCase();
      const opt = [...el.options].find(o => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want)
        || [...el.options].find(o => o.text.toLowerCase().includes(want));
      if (!opt) return 'no-option';
      el.value = opt.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()`);
    if (res === "not-select") throw new Error(`[${r}] isn't a dropdown.`);
    if (res === "no-option") throw new Error(`No option matching "${value}" in [${r}].`);
    return `Selected "${value}" in [${r}].`;
  }

  async scroll(direction: "up" | "down") {
    await this.run(`window.scrollBy({ top: ${direction === "down" ? 1 : -1} * Math.round(innerHeight * 0.8) })`);
    await sleep(350);
    return `Scrolled ${direction}.`;
  }

  async back() {
    const wc = this.ensure();
    if (wc.navigationHistory.canGoBack()) {
      wc.navigationHistory.goBack();
      await sleep(300);
      await this.settle();
    }
    return `Now on ${wc.getURL()}`;
  }

  async pageText(maxChars: number) {
    const text = await this.run<string>(`document.body ? document.body.innerText : ''`);
    const clean = text.replace(/\n{3,}/g, "\n\n").trim();
    return clean.length > maxChars ? clean.slice(0, maxChars) + "\n…[truncated]" : clean;
  }

  async detectChallenge(): Promise<string | null> {
    return this.run<string | null>(`(() => {
      if (document.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare"], iframe[title*="captcha" i]')) return 'a CAPTCHA';
      if (document.querySelector('input[autocomplete="one-time-code"]')) return 'a one-time verification code';
      const m = (document.body ? document.body.innerText : '').slice(0, 6000).match(${CHALLENGE_RE.toString()});
      return m ? 'a verification step ("' + m[0] + '")' : null;
    })()`);
  }

  /**
   * Fill a saved site's login form inside the page. The password goes straight from the
   * OS vault into the page and is never returned or logged.
   */
  async login(loginUrl: string, username: string, password: string): Promise<{ outcome: LoginOutcome; note: string }> {
    await this.navigate(loginUrl);

    const FIND = `
      const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const first = sel => [...document.querySelectorAll(sel)].find(vis) || null;
      const USER = 'input[autocomplete="username"], input[type="email"], input[name*="user" i], input[name*="email" i], input[name*="login" i], input[id*="user" i], input[id*="email" i], input[id*="login" i]';
      const PASS = 'input[type="password"]';
      const setVal = (el, v) => { el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    `;

    const state = await this.run<{ user: boolean; pass: boolean }>(`(() => { ${FIND}
      const u = first(USER), p = first(PASS);
      if (u && ${js(username)}) setVal(u, ${js(username)});
      return { user: !!u, pass: !!p };
    })()`);

    if (!state.user && !state.pass) {
      const challenge = await this.detectChallenge();
      if (challenge) return { outcome: "needs_human", note: `The page is showing ${challenge}.` };
      return { outcome: "form_not_found", note: `No login form found at ${this.webContents?.getURL()}.` };
    }

    let hasPass = state.pass;
    if (!hasPass) {
      // two-step login: username first, then password on the next screen
      await this.run(`(() => { ${FIND}
        const next = first('button[type="submit"], input[type="submit"]') ||
          [...document.querySelectorAll('button, [role=button]')].find(b => vis(b) && /next|continue/i.test(b.innerText || ''));
        if (next) next.click(); else first(USER)?.form?.requestSubmit?.();
      })()`);
      for (let i = 0; i < 20 && !hasPass; i++) {
        await sleep(500);
        hasPass = await this.run<boolean>(`(() => { ${FIND} return !!first(PASS); })()`);
      }
      if (!hasPass) {
        const challenge = await this.detectChallenge();
        return challenge
          ? { outcome: "needs_human", note: `The site asked for ${challenge} before the password.` }
          : { outcome: "form_not_found", note: "Entered the username but no password field appeared." };
      }
    }

    await this.run(`(() => { ${FIND} const p = first(PASS); if (p) setVal(p, ${js(password)}); })()`);
    await this.pressEnter();
    await sleep(800);
    await this.settle();
    await sleep(1200);

    const challenge = await this.detectChallenge();
    if (challenge) return { outcome: "needs_human", note: `The site is asking for ${challenge}.` };
    const stillLogin = await this.run<boolean>(`(() => { ${FIND} return !!first(PASS); })()`);
    if (stillLogin) return { outcome: "still_on_login", note: "The login form is still showing — the credentials may be wrong." };
    return { outcome: "logged_in", note: `Signed in. Now on ${this.webContents?.getURL()}` };
  }

  /** user-driven navigation from the preview panel's address bar */
  async userNavigate(action: "back" | "forward" | "reload" | string) {
    const wc = this.ensure();
    if (action === "back") wc.navigationHistory.canGoBack() && wc.navigationHistory.goBack();
    else if (action === "forward") wc.navigationHistory.canGoForward() && wc.navigationHistory.goForward();
    else if (action === "reload") wc.reload();
    else await this.navigate(action);
  }
}
