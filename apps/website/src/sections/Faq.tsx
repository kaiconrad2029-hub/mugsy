import { IconCup, IconGithub, MugsyWordmark } from "@mugsy/brand";
import { REPO_URL, VERSION } from "../config";

const QA = [
  {
    q: "Is Mugsy really free?",
    a: "Yes. The app is MIT-licensed open source. It can use your ChatGPT Plus or Pro plan, AI apps you already have an account for (Claude, Google Antigravity, GitHub Copilot, Kimi, Qwen and 40+ more), any API key, free AI plans from Groq, Mistral or Gemini, or Ollama on your own computer. Connect more than one and Mugsy switches automatically when one runs out for the day. It never charges anything.",
  },
  {
    q: "Where does my data go?",
    a: "Files, emails and passwords stay on your computer. Only the text a helper needs for the current task (for example a file excerpt or page snapshot) is sent to Groq to decide the next step. Passwords are never sent.",
  },
  {
    q: "Can it solve CAPTCHAs or 2FA for me?",
    a: "No, on purpose. When a site asks for a CAPTCHA, a verification code or a sign-in approval, Mugsy pauses and hands the browser to you, then carries on when you click Continue.",
  },
  {
    q: "Will it delete things without asking?",
    a: "Deletions go to your Trash/Recycle Bin by default. Permanent deletion, sending email and checkout pages ask first (unless you switch that off), and Dry-Run mode lets you preview every change.",
  },
  {
    q: "Why does macOS say the app is from an unidentified developer?",
    a: "Community builds aren't signed with a paid Apple certificate. Right-click Mugsy in Applications → Open → Open. You only need to do this once.",
  },
  {
    q: "Which email providers work?",
    a: "Gmail, Yahoo, AOL, iCloud, Fastmail, Zoho and most custom domains. Type your address and Mugsy opens the exact app-password page for your provider. Outlook.com and Hotmail need Microsoft sign-in (OAuth), which this free build doesn't have yet.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-4xl scroll-mt-24 px-6 py-24">
      <h2 className="text-center text-4xl font-black">Questions, freshly brewed</h2>
      <div className="mt-10 space-y-3">
        {QA.map((item) => (
          <details key={item.q} className="group mg-card p-5 open:border-outline">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-extrabold">
              {item.q}
              <span className="mg-tile h-9 w-9 rounded-full text-lg font-black text-accent transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-ink-soft">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t-2 border-line bg-card">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-6 py-10 md:flex-row">
        <MugsyWordmark size={34} />
        <p className="text-sm text-ink-soft md:ml-4">v{VERSION} · MIT License · Made with <IconCup size={18} className="-mt-1 inline-block" /> by the Mugsy contributors</p>
        <a href={REPO_URL} className="mg-btn-ghost md:ml-auto">
          <IconGithub size={20} /> Source on GitHub
        </a>
      </div>
    </footer>
  );
}
