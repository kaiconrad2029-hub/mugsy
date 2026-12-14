import { syncTheme, type ThemeMode } from "@mugsy/brand";
import { useEffect, useState } from "react";
import { AppPreview } from "./sections/AppPreview";
import { Faq, Footer } from "./sections/Faq";
import { Control, Features } from "./sections/Features";
import { Free } from "./sections/Free";
import { Hero } from "./sections/Hero";
import { Nav } from "./sections/Nav";
import { Setup } from "./sections/Setup";

const KEY = "mugsy-theme";

function savedTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(savedTheme);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* storage unavailable — still works for this visit */
    }
    return syncTheme(theme);
  }, [theme]);

  return (
    <>
      <Nav theme={theme} setTheme={setTheme} />
      <main>
        <Hero />
        <section className="px-6 py-20">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="font-extrabold uppercase tracking-wider text-accent">Take it for a test sip</p>
            <h2 className="mt-2 text-4xl font-black md:text-5xl">This is what Muggo looks like.</h2>
            <p className="mt-4 text-lg text-ink-soft">Click a starter card, switch mugs, or flip the permission toggles.</p>
          </div>
          <AppPreview />
        </section>
        <Features />
        <Control />
        <Free />
        <Setup />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
