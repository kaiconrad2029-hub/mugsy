import {
  IconBean,
  IconBrowser,
  IconMugs,
  IconTaste,
  IconFolder,
  IconGear,
  IconMonitor,
  IconMoon,
  IconHotCup,
  IconMokaPot,
  IconTipJar,
  IconSun,
  IconTrash,
} from "@mugsy/brand";
import { DEFAULT_MODELS, type Settings, type ThemeMode } from "@shared/types";
import { useState } from "react";
import { Field, Notice, PageHeader, Panel, Segmented, Toggle } from "../components/ui";
import { useStore } from "../lib/store";

export function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [groq, setGroq] = useState<{ ok: boolean; message: string } | null>(null);
  const [models, setModels] = useState<string[]>(DEFAULT_MODELS);
  const [testing, setTesting] = useState(false);

  if (!settings) return null;

  const patch = async (p: Partial<Settings>) => setSettings(await window.mugsy.settings.update(p));

  const saveKey = async () => {
    setTesting(true);
    setGroq(null);
    const candidate = key.trim();
    const res = await window.mugsy.groq.test(candidate || undefined);
    setGroq(res);
    if (res.ok) {
      if (candidate) setSettings(await window.mugsy.secrets.set("groqKey", candidate));
      setKey("");
      if (res.models?.length) setModels([...new Set([...DEFAULT_MODELS, ...res.models])]);
    }
    setTesting(false);
  };

  const addFolder = async () => {
    const p = await window.mugsy.os.pickFolder();
    if (p && !settings.allowedFolders.includes(p)) await patch({ allowedFolders: [...settings.allowedFolders, p] });
  };

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <PageHeader title="Settings" subtitle="Everything here stays on your computer." />

      <div className="space-y-6">
        {/* ---------------- Groq ---------------- */}
        <Panel
          title="AI brain: Groq (free)"
          subtitle={
            <>
              Bring your own free key from{" "}
              <a className="font-bold text-accent underline" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">
                console.groq.com/keys
              </a>
              . It's encrypted in your OS vault.
            </>
          }
          icon={<IconBean size={30} />}
          actions={settings.hasGroqKey ? <span className="mg-badge-live">Key saved</span> : <span className="mg-badge">No key yet</span>}
        >
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label={settings.hasGroqKey ? "Replace API key" : "Groq API key"}>
              <div className="relative">
                <input
                  className="mg-input pr-20 font-mono text-sm"
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  placeholder={settings.hasGroqKey ? "gsk_••••••••••••••••  (saved)" : "gsk_…"}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <button type="button" onClick={() => setShowKey(!showKey)} className="mg-btn-ghost absolute right-1 top-1/2 -translate-y-1/2 py-1 text-xs">
                  {showKey ? "Hide" : "Show"}
                </button>
              </div>
            </Field>
            <button className="mg-btn-primary" onClick={saveKey} disabled={testing || (!key.trim() && !settings.hasGroqKey)}>
              {testing ? "Testing…" : key.trim() ? "Save & test" : "Test connection"}
            </button>
          </div>
          {groq ? (
            <div className="mt-3">
              <Notice tone={groq.ok ? "ok" : "warn"}>{groq.message}</Notice>
            </div>
          ) : null}
          <div className="mt-5 grid grid-cols-2 gap-4">
            <Field label="Model" hint="gpt-oss-120b is the smartest; gpt-oss-20b is faster and lighter on limits.">
              <select className="mg-input" value={settings.model} onChange={(e) => patch({ model: e.target.value })}>
                {[...new Set([settings.model, ...models])].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <span className="mg-label">Appearance</span>
              <Segmented<ThemeMode>
                value={settings.theme}
                onChange={(theme) => patch({ theme })}
                options={[
                  { value: "system", label: "System", icon: <IconMonitor size={18} /> },
                  { value: "light", label: "Light", icon: <IconSun size={18} /> },
                  { value: "dark", label: "Dark", icon: <IconMoon size={18} /> },
                ]}
              />
              <p className="mg-hint mt-1.5">System follows your computer's light/dark setting automatically.</p>
            </div>
          </div>
        </Panel>

        {/* ---------------- Automation & Permissions ---------------- */}
        <Panel
          title="Automation & Permissions"
          subtitle="You're in control — without a pop-up every five seconds."
          icon={<IconHotCup size={30} />}
        >
          <div className="divide-y-2 divide-line/60">
            <Toggle
              icon={<IconMokaPot size={30} />}
              label="Autonomous Mode"
              hint="Read, summarize, organize folders, sort email and browse without asking at each step. Turn off to approve every change."
              checked={settings.autonomousMode}
              onChange={(v) => patch({ autonomousMode: v })}
            />
            <Toggle
              icon={<IconHotCup size={30} />}
              label="Confirm High-Risk Actions"
              hint="Ask first before permanently deleting files, sending email, or clicking through payment / checkout pages."
              checked={settings.confirmHighRisk}
              onChange={(v) => patch({ confirmHighRisk: v })}
            />
            {!settings.confirmHighRisk && settings.autonomousMode ? (
              <div className="px-3 pb-3">
                <Notice tone="warn">
                  High-risk actions will run without asking — including sending emails and checkout clicks. Mugsy still never types passwords or solves
                  CAPTCHAs.
                </Notice>
              </div>
            ) : null}
            <Toggle
              icon={<IconTaste size={30} />}
              label="Dry-Run Preview Mode"
              hint="File moves, new folders and deletions become a plan you review and apply with one click."
              checked={settings.dryRun}
              onChange={(v) => patch({ dryRun: v })}
            />
            <Toggle
              icon={<IconTipJar size={30} />}
              label="Token Saver Mode"
              hint="Compact page snapshots, shorter tool output, trimmed history and focused tool belts per helper — stays well inside Groq's free limits."
              checked={settings.tokenSaver}
              onChange={(v) => patch({ tokenSaver: v })}
            />
            <div className="flex items-center gap-4 p-3">
              <IconGear size={30} />
              <div className="flex-1">
                <span className="block font-bold">Max steps per task</span>
                <span className="mg-hint text-sm">Each step is one AI call. Lower = gentler on free-tier limits.</span>
              </div>
              <input
                type="range"
                min={3}
                max={40}
                value={settings.maxSteps}
                onChange={(e) => patch({ maxSteps: Number(e.target.value) })}
                className="w-40 accent-[#D96B27]"
              />
              <span className="w-10 rounded-xl border-2 border-outline bg-tile py-1 text-center font-mono font-bold">{settings.maxSteps}</span>
            </div>
            <div className="flex items-center gap-4 p-3">
              <IconMugs size={30} />
              <div className="flex-1">
                <span className="block font-bold">Helpers working at once</span>
                <span className="mg-hint text-sm">Extra tasks wait in line until a slot frees up. Fewer = gentler on Groq's free limits.</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={settings.maxParallel}
                onChange={(e) => patch({ maxParallel: Number(e.target.value) })}
                className="w-40 accent-[#D96B27]"
              />
              <span className="w-10 rounded-xl border-2 border-outline bg-tile py-1 text-center font-mono font-bold">{settings.maxParallel}</span>
            </div>
          </div>

          <div className="mt-4 mg-row p-4">
            <div className="mb-3 flex items-center gap-2">
              <IconFolder size={26} />
              <span className="flex-1 font-extrabold">Allowed folders</span>
              <button className="mg-btn py-1.5 text-sm" onClick={addFolder}>
                Add folder
              </button>
            </div>
            <p className="mg-hint mb-3">Helpers can only read or change files inside these folders.</p>
            <ul className="space-y-1.5">
              {settings.allowedFolders.map((f) => (
                <li key={f} className="flex items-center gap-2 rounded-xl border-2 border-outline bg-card px-3 py-2">
                  <span className="flex-1 truncate font-mono text-sm">{f}</span>
                  <button
                    className="mg-btn-ghost px-2 py-1"
                    title="Remove"
                    disabled={settings.allowedFolders.length <= 1}
                    onClick={() => patch({ allowedFolders: settings.allowedFolders.filter((x) => x !== f) })}
                  >
                    <IconTrash size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        {/* ---------------- Browser ---------------- */}
        <Panel
          title="Web browsing"
          subtitle="Each chat gets its own tab inside Mugsy (the Web panel on the right). It's a separate profile — your own browser is never touched."
          icon={<IconBrowser size={30} />}
        >
          <p className="text-sm text-ink-soft">
            Pages keep loading while you're in another chat or Mugsy is minimized. Downloads and site permission pop-ups (camera, location…) are blocked.
            When a site asks for a 2FA code or a CAPTCHA, the helper pauses and shows you the page so you can finish that step yourself.
          </p>
        </Panel>
      </div>
    </div>
  );
}
