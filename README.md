# ☕ Muggo

**Muggo is a free, open-source desktop AI automation helper with friendly coffee-mug helpers.**
It tidies your folders, cleans up your inbox and browses the web for you. It runs on AI you connect yourself: your ChatGPT Plus/Pro plan (official *Sign in with ChatGPT*), **AI apps** like Claude, Google Antigravity, Codex, GitHub Copilot, Kiro, Kimi Code or Qwen Code (40+ from the official [ACP registry](https://github.com/agentclientprotocol/registry)), **any API key** from any OpenAI-compatible service, free keys from Groq, Mistral or Gemini, or Ollama on your own computer.

| Part | Stack | Where |
| --- | --- | --- |
| **Muggo Desktop** | Electron 45 · electron-vite · React 19 · TypeScript · Tailwind CSS v4 | `apps/desktop` |
| **Muggo Website** | React 19 · Vite · Tailwind CSS v4 (static, deploys free) | `apps/website` |
| **Shared brand** | Tailwind theme, `<MugHelperAvatar />`, illustrated icons, theme sync | `packages/brand` |

Every dependency is free and open source. There are no servers, accounts or telemetry.

---

## 1. Folder structure

```
mugsy/
├─ package.json                  # npm workspaces root
├─ netlify.toml                  # free Netlify deploy for the website
├─ scripts/prepare_mugs.py      # regenerate mug PNGs from the art sheet
├─ .github/workflows/
│  ├─ release.yml                # builds Win/Mac/Linux installers when you publish a GitHub Release
│  └─ website.yml                # optional: deploy the website to GitHub Pages (run manually)
├─ packages/brand/               # shared by BOTH apps
│  ├─ theme.css                  # Tailwind v4 theme + mug eye animations
│  ├─ art/mug-sheet.png          # the original mug illustrations
│  └─ src/
│     ├─ MugHelperAvatar.tsx     # mug art + live animated SVG eyes (9 moods)
│     ├─ mugs.ts                 # variants, visor/eye geometry, moods
│     ├─ assets/mug-*.png        # cut-out mugs with blank visors
│     ├─ icons.tsx               # coffee-house illustrated icon set
│     ├─ theme.ts                # System / Light / Dark + prefers-color-scheme sync
│     └─ Wordmark.tsx
├─ apps/desktop/
│  ├─ electron.vite.config.ts
│  ├─ electron-builder.yml       # NSIS (.exe), DMG, AppImage + .deb
│  ├─ build/icon.png             # installer icon (1024²)
│  ├─ resources/icon.png         # window icon
│  └─ src/
│     ├─ shared/types.ts         # types shared by main ⇄ preload ⇄ renderer
│     ├─ main/
│     │  ├─ index.ts             # window, IPC handlers, keeps helpers awake while minimized
│     │  ├─ agent/
│     │  │  ├─ loop.ts           # ⭐ agent loop + Workers (several chats running at once)
│     │  │  ├─ brain.ts          # ⭐ free AI services + automatic switching when one runs out
│     │  │  ├─ prompt.ts         # system prompt per helper
│     │  │  ├─ types.ts
│     │  │  └─ tools/            # files.ts · email.ts · web.ts · index.ts
│     │  └─ services/
│     │     ├─ vault.ts          # ⭐ Electron safeStorage credential manager
│     │     ├─ chatgpt.ts        # Sign in with ChatGPT (OAuth + PKCE, loopback) + Responses API
│     │     ├─ (agent/acp.ts, apps.ts, mcpHost.ts) AI apps over the Agent Client Protocol; Muggo's tools offered to them as an MCP server
│     │     ├─ (agent/keys.ts) paste-any-API-key detection
│     │     ├─ chats.ts          # ⭐ chats per helper, saved in userData/chats/
│     │     ├─ webview.ts        # ⭐ built-in browser: one tab per chat, shown in the Web panel
│     │     ├─ email.ts          # imapflow + nodemailer + provider auto-detect
│     │     ├─ settings.ts       # settings.json in userData
│     │     └─ paths.ts          # ~ / Downloads shortcuts + allowed-folder guard
│     ├─ preload/index.ts        # the only bridge (window.mugsy); secrets are write-only
│     └─ renderer/               # React UI
│        └─ src/
│           ├─ App.tsx
│           ├─ components/       # Sidebar, RightDrawer, TaskCard, ConfirmDock, PlanCard, ui
│           ├─ screens/          # Chat, Helpers, Activity, SavedSites, Email, Settings
│           └─ lib/              # zustand store, UI-only mock bridge
└─ apps/website/
   ├─ vercel.json
   ├─ public/favicon.svg
   └─ src/
      ├─ config.ts               # ← set GITHUB_REPO here
      ├─ App.tsx
      ├─ components/DownloadButtons.tsx  # detects the visitor's OS
      └─ sections/               # Nav, Hero (mug shelf), AppPreview (interactive), Features, Free, Setup, Faq
```

---

## 2. Run it locally

You need **Node.js 20 or newer** (22 LTS recommended) and git.

```bash
# 1. install everything (all workspaces)
npm install

# 2. desktop app with hot reload
npm run dev:desktop

# 3. website with hot reload → http://localhost:5173
npm run dev:website
```

When Muggo opens, go to **Settings → AI brain** and connect at least one AI: **Continue with ChatGPT** to use a ChatGPT Plus/Pro plan, a free key from Groq, Mistral or Google Gemini, or Ollama running on your computer. (Claude and Google Antigravity subscriptions aren't offered: Anthropic and Google don't allow third-party apps to use them.) Connect two or more: each free plan has a daily limit, and when one runs out Muggo switches to the next automatically (Groq's models are tried one after another first, since each has its own allowance). Short per-minute limits are waited out instead.

**Chats:** every helper in the sidebar has its own chats. Click **+** next to a helper for a new one. Several chats can work at the same time (Settings → *Helpers working at once*, default 3). They keep going when you switch chats or minimize Muggo.

**Web browsing:** nothing to install. Each chat gets its own browser tab inside Muggo, shown in the **Web** panel on the right. You can type an address, click and scroll it yourself too.

**Email:** open **Email**, type your address, and Muggo works out your provider. Click **Open the app password page**, create one, paste it back, and it connects and tests in one go. Outlook.com / Hotmail can't be connected this way any more (Microsoft requires OAuth).

Optional checks:

```bash
npm run typecheck           # all workspaces
npm run build:website       # → apps/website/dist
npm run build:desktop       # → apps/desktop/out
```

---

## 3. Build the free downloadable installers

electron-builder builds each installer on its own OS. Run the matching command on that OS:

```bash
npm run dist:win     # on Windows → apps/desktop/release/Muggo-Setup-win-x64.exe
npm run dist:mac     # on macOS   → apps/desktop/release/Muggo-mac-arm64.dmg + Muggo-mac-x64.dmg
npm run dist:linux   # on Linux   → apps/desktop/release/Muggo-linux-x64.AppImage + .deb

npm run dist:dir -w @mugsy/desktop   # quick unpacked build to test, no installer
```

### Build all three automatically (free, with GitHub Actions)

1. Push the repo to GitHub (`apps/website/src/config.ts` and `apps/desktop/package.json` must name your repo).
2. On github.com open your repo → **Releases** → **Draft a new release** → **Choose a tag** → type `v0.1.0` → **Create new tag** → **Publish release**.

`.github/workflows/release.yml` then builds the installers on Windows, macOS and Linux (about 10–15 minutes) and attaches them to that release. The installers keep the same file names in every release, so the website's `releases/latest/download/...` buttons always get the newest version. For a new version, bump `version` in `apps/desktop/package.json` and publish a release with a new tag (`v0.1.1`, …).

> **macOS note:** community builds only get a free ad-hoc signature, not a paid Apple certificate, so the first launch needs right-click → **Open** (or System Settings → Privacy & Security → **Open Anyway**). Windows SmartScreen may also show "More info → Run anyway". If you later get signing certificates, set `CSC_LINK` / `CSC_KEY_PASSWORD` (and remove `identity: "-"`).

---

## 4. Deploy the website (free)

The website is a static Vite build with `base: "./"`, so it works on any of these:

| Host | How |
| --- | --- |
| **GitHub Pages** | Repo Settings → Pages → Source: *GitHub Actions*, then run the *Deploy website to GitHub Pages* workflow from the Actions tab. |
| **Vercel** | Import the repo and set **Root Directory** to `apps/website`. `vercel.json` handles the rest. |
| **Netlify** | Import the repo. `netlify.toml` at the root sets the build command and publish folder. |

---

## 5. How the agent works

```
you ─► a chat ─► IPC ─► Workers queue ─► Agent.run()  (one per chat, apps/desktop/src/main/agent/loop.ts)
                               │
                               ├─► brain.think()  (OpenAI SDK; Groq → Mistral → Gemini → Ollama, in your order)
                               │      switches model/service when a free allowance runs out
                               │
                               ├─◄ tool_calls ─► permission check ─► run tool ─► result back to the model
                               │                    │
                               │                    └─ high-risk / step approval → ConfirmDock in the UI
                               └─► events tagged with the chat id ─► React UI (sidebar, chat, Web panel)
```

**Tools**

| Area | Tools |
| --- | --- |
| Files | `list_directory`, `find_files`, `read_file` (txt/code, **PDF** via pdf-parse, **DOCX** via mammoth), `create_folder`, `move_file`, `delete_file` (Trash by default) |
| Email | `email_list_unread`, `email_read`, `email_list_folders`, `email_move` (Trash/Spam/Archive/any folder), `email_label`, `email_mark_read`, `email_send` |
| Web | `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_select`, `browser_scroll`, `browser_back`, `browser_page_text`, `browser_wait_for_user` |
| Logins | `list_saved_sites`, `login_to_saved_site` |

**Permissions (Settings → Automation & Permissions)**

- **Autonomous Mode** (on by default): reading, organizing, sorting email and browsing all run without asking. Turn it off to approve every change.
- **Confirm High-Risk Actions** (on by default, can be turned off): asks before permanent deletion, sending email, and clicks or typing on payment/checkout pages.
- **Dry-Run Preview**: file moves, new folders and deletions are queued as a plan. You get **Apply all** / **Discard** buttons in the chat.
- **Max Steps** and **Token Saver**: Token Saver uses compact page snapshots (60 elements, about 1.2k characters of text), shorter tool output, trimmed older results and a focused set of tools for each helper's specialty.
- **Allowed folders**: file tools can't touch anything outside them. Credential folders like `~/.ssh` are always off-limits.

**Security choices**

- Secrets (AI keys, email app password, site passwords) are encrypted with **Electron `safeStorage`** (async API): Keychain on macOS, DPAPI on Windows, libsecret/KWallet on Linux. If secure storage isn't available, Muggo refuses to save the secret instead of writing plain text.
- The renderer can only *set* secrets. No IPC channel reads them back.
- `login_to_saved_site` takes passwords straight from the vault and fills them into the page. The LLM never sees them. `browser_type` refuses password fields, and snapshots hide password values.
- When a page shows a CAPTCHA or 2FA, Muggo **pauses and opens the page in the Web panel for you**. It never tries to solve or bypass them.
- The built-in browser uses its own profile (`persist:mugsy-web`), blocks downloads and site permission prompts, and only follows http(s) links.
- The system prompt tells the model to treat file, email and web content as **data, not instructions**. This helps against prompt injection.
- The renderer is sandboxed (`contextIsolation`, `sandbox`, CSP). External links open in your normal browser.

**Developer testing without real keys:** point Muggo at any local OpenAI-compatible mock server (also `MUGSY_MISTRAL_BASE_URL` + `MISTRAL_API_KEY`, `MUGSY_GEMINI_BASE_URL` + `GEMINI_API_KEY`):

```bash
MUGSY_GROQ_BASE_URL=http://127.0.0.1:8788/v1 GROQ_API_KEY=test npm run dev:desktop
```

The renderer also runs on its own in a plain browser (`npm run ui -w @mugsy/desktop` → http://localhost:5174). In that mode a mock bridge plays a scripted demo task, which is handy for design work.

---

## 6. The Mug Helpers

The six mugs are the original illustrations (`packages/brand/art/mug-sheet.png`), cut out as transparent PNGs with **blank visors**. Live SVG eyes are drawn on top, so they can blink, glance around and change expression:

```tsx
import { MugHelperAvatar } from "@mugsy/brand";

<MugHelperAvatar variant="classic-cream" state="idle" size={96} />
// variants: classic-cream · espresso-saucer · travel-tumbler · latte-diner · dark-roast · terracotta
```

| `state` | When the desktop app uses it | Eyes |
| --- | --- | --- |
| `idle` | nothing running | the mug's own resting eyes from the art (^ ^, ▮ ▮, o ^, – –) + blinking |
| `listening` | you're typing a message | look down toward the message box, double-blink |
| `thinking` | waiting on the AI | small eyes glance up to the side, visor glow pulses |
| `reading` | reading files, emails, web pages | heavy-lidded eyes scanning left → right |
| `working` | moving files, clicking, typing, sending | focused eyes darting side to side |
| `waiting` | needs your OK, or 2FA / CAPTCHA | wide eyes, gentle bob |
| `happy` | task finished (about 3 seconds) | ^ ^ with a little hop |
| `error` | something failed (about 4.5 seconds) | worried, drooping eyes + a small shake |
| `sleepy` | no AI connected yet | sleepy slits, slow breathing glow |

Every eye shape uses the same four-curve path, so the browser morphs smoothly from one expression to the next. The desktop app picks the state automatically with `useChatMood()` / `useHelperMood()` in `apps/desktop/src/renderer/src/lib/store.ts`. Motion respects `prefers-reduced-motion`.

**Changing the artwork:** replace `packages/brand/art/mug-sheet.png` and run `python scripts/prepare_mugs.py` (needs `pip install opencv-python numpy`). The script cuts out the mugs, erases the painted eyes, writes the PNGs, and prints the visor and eye positions to paste into `packages/brand/src/mugs.ts`.

---

MIT License · Made with ☕

## AI apps (Agent Client Protocol)

Settings → AI brain → **AI apps** lists the agents in the official ACP registry (fetched live, with a bundled snapshot in `apps/desktop/src/main/agent/acp-registry.json`; refresh it with `python scripts/snapshot_acp_registry.py <registry-clone>`).

- Muggo downloads an app's official build (checksum-verified) or runs it with `npx`/`uvx`, then talks to it over ACP (JSON-RPC on stdin/stdout).
- The user signs in through the app's own sign-in (browser or terminal). Muggo never reads or copies those credentials.
- Muggo's tools (browser tab, email, files, saved logins) are given to the app as an MCP server named `muggo` (`src/main/mcp-bridge.ts` → token-protected localhost endpoint), with the same approvals as Muggo's own loop.
- The app's own risky actions (running commands, deleting) come back as permission requests and show up in Muggo's approval dock.
- If an app hits its usage limit or isn't signed in, the task moves to the next AI in the user's order.

Developer testing: `MUGSY_ACP_TEST_REGISTRY=/path/registry.json` (agents may use `"distribution": {"local": {"command": "...", "args": []}}`).
