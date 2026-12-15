import {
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
import { type Settings, type ThemeMode } from "@shared/types";
import { BrainPanel } from "../components/BrainPanel";
import { UpdatesPanel } from "../components/UpdatesPanel";
import { Notice, PageHeader, Panel, Segmented, Toggle } from "../components/ui";
import { useStore } from "../lib/store";

export function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);

  if (!settings) return null;

  const patch = async (p: Partial<Settings>) => setSettings(await window.mugsy.settings.update(p));

  const addFolder = async () => {
    const p = await window.mugsy.os.pickFolder();
    if (p && !settings.allowedFolders.includes(p)) await patch({ allowedFolders: [...settings.allowedFolders, p] });
  };

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <PageHeader title="Settings" subtitle="Everything here stays on your computer." />

      <div className="space-y-6">
        {settings.lostSecrets.length ? (
          <Notice tone="warn">
            <p className="font-extrabold">Please enter {settings.lostSecrets.length === 1 ? "this" : "these"} again</p>
            <p className="mt-1">
              Muggo couldn&apos;t unlock some things saved by the old Mugsy app, because Windows locks saved passwords to each app. Enter them once more and
              you&apos;re set:
            </p>
            <ul className="mt-2 list-disc space-y-0.5 pl-5">
              {settings.lostSecrets.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </Notice>
        ) : null}
        <BrainPanel />

        <UpdatesPanel />

        <Panel title="Appearance" icon={<IconSun size={30} />}>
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
                  High-risk actions will run without asking — including sending emails and checkout clicks. Muggo still never types passwords or solves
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
              hint="Compact page snapshots, shorter tool output, trimmed history and focused tool belts per helper — makes free AI allowances last much longer."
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
                <span className="mg-hint text-sm">Extra tasks wait in line until a slot frees up. Fewer = gentler on free AI limits.</span>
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
          subtitle="Each chat gets its own tab inside Muggo (the Web panel on the right). It's a separate profile — your own browser is never touched."
          icon={<IconBrowser size={30} />}
        >
          <p className="text-sm text-ink-soft">
            Pages keep loading while you're in another chat or Muggo is minimized. Downloads and site permission pop-ups (camera, location…) are blocked.
            When a site asks for a 2FA code or a CAPTCHA, the helper pauses and shows you the page so you can finish that step yourself.
          </p>
        </Panel>
      </div>
    </div>
  );
}
