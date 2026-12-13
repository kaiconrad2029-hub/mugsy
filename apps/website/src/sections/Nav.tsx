import { IconGithub, IconMonitor, IconMoon, IconSun, MugsyWordmark, type ThemeMode } from "@mugsy/brand";
import { REPO_URL } from "../config";

const NEXT: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };
const ICON = { system: IconMonitor, light: IconSun, dark: IconMoon };

export function Nav({ theme, setTheme }: { theme: ThemeMode; setTheme: (t: ThemeMode) => void }) {
  const Icon = ICON[theme];
  return (
    <header className="sticky top-0 z-40 border-b-2 border-line bg-canvas/85 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
        <a href="#top" aria-label="Mugsy home">
          <MugsyWordmark size={40} />
        </a>
        <div className="ml-4 hidden items-center gap-1 md:flex">
          {[
            ["Features", "#features"],
            ["Helpers", "#helpers"],
            ["Free", "#free"],
            ["Setup", "#setup"],
            ["FAQ", "#faq"],
          ].map(([label, href]) => (
            <a key={href} href={href} className="mg-btn-ghost">
              {label}
            </a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setTheme(NEXT[theme])}
            className="mg-btn-ghost"
            title={`Theme: ${theme} (click to change)`}
            aria-label={`Theme: ${theme}. Click to change.`}
          >
            <Icon size={22} />
            <span className="hidden text-sm capitalize sm:inline">{theme}</span>
          </button>
          <a href={REPO_URL} className="mg-btn-ghost" aria-label="Mugsy on GitHub">
            <IconGithub size={22} />
            <span className="hidden text-sm sm:inline">GitHub</span>
          </a>
          <a href="#download" className="mg-btn-primary py-2 text-sm">
            Download free
          </a>
        </div>
      </nav>
    </header>
  );
}
