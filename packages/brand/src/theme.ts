export type ThemeMode = "system" | "light" | "dark";

const media = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

export const resolveTheme = (mode: ThemeMode): "light" | "dark" =>
  mode === "system" ? (media()?.matches ? "dark" : "light") : mode;

/** Toggle the `.dark` class on <html> for the given mode. */
export function applyTheme(mode: ThemeMode) {
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = mode;
  return resolved;
}

/**
 * Apply `mode` now and keep following the OS while mode === "system".
 * Returns an unsubscribe function.
 */
export function syncTheme(mode: ThemeMode, onChange?: (resolved: "light" | "dark") => void) {
  // note: call applyTheme first — `onChange?.(applyTheme())` would skip it when no callback is given
  const resolved = applyTheme(mode);
  onChange?.(resolved);
  const mq = media();
  if (!mq || mode !== "system") return () => {};
  const handler = () => {
    const r = applyTheme("system");
    onChange?.(r);
  };
  mq.addEventListener("change", handler);
  return () => mq.removeEventListener("change", handler);
}
