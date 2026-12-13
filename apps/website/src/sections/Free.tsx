import { IconBean, IconCheck, IconGithub, MugHelperAvatar } from "@mugsy/brand";
import { REPO_URL } from "../config";

export function Free() {
  return (
    <section id="free" className="scroll-mt-24 px-6 py-24">
      <div className="dark mx-auto max-w-6xl overflow-hidden rounded-4xl border-2 border-outline bg-espresso-900 text-cream-100 shadow-pop">
        <div className="grid gap-10 p-10 md:grid-cols-[1.3fr_1fr] md:p-14">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-extrabold text-white">
              <IconBean size={18} /> $0.00 / month, forever
            </span>
            <h2 className="mt-5 text-4xl font-black leading-tight text-cream-100 md:text-5xl">
              100% free.
              <br />
              Bring your own free AI key.
            </h2>
            <p className="mt-5 max-w-xl text-lg text-foam-300">
              Mugsy has no servers, no accounts and no subscription. It talks directly to free AI plans (Groq, Mistral, Gemini, or Ollama on your computer) using keys you create in a minute — and
              everything else runs on your own computer.
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                "MIT-licensed & open source",
                "No telemetry, no sign-up",
                "Key stored in your OS vault",
                "Free models like gpt-oss-120b",
                "Works with any IMAP inbox",
                "Installers for Win, Mac & Linux",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2 font-semibold">
                  <IconCheck size={22} /> {t}
                </li>
              ))}
            </ul>
            <a href={REPO_URL} className="mt-8 inline-flex items-center gap-2 rounded-2xl border-2 border-cream-100 px-5 py-3 font-bold text-cream-100 transition hover:bg-cream-100 hover:text-espresso-900">
              <IconGithub size={22} /> Star it on GitHub
            </a>
          </div>
          <div className="relative grid place-items-center">
            <div className="absolute h-64 w-64 rounded-full bg-accent/25 blur-3xl" />
            <div className="relative grid grid-cols-2 gap-4">
              <MugHelperAvatar variant="terracotta" size={180} state="working" className="animate-float" />
              <MugHelperAvatar variant="latte-diner" size={180} className="mt-12 animate-float [animation-delay:1.2s]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
