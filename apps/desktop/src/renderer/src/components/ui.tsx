import type { ReactNode } from "react";

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  icon,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-4 rounded-2xl p-3 transition hover:bg-accent-soft">
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <span className="flex-1">
        <span className="block font-bold text-ink">{label}</span>
        {hint ? <span className="mg-hint mt-0.5 block text-sm">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full border-2 transition ${
          checked ? "border-espresso-900 bg-accent" : "border-line bg-sunken"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full border-2 border-espresso-900 bg-cream-50 shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex gap-1 rounded-2xl border-2 border-line bg-sunken p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-1.5 text-sm font-bold transition ${
            value === o.value ? "bg-accent text-on-accent shadow-pop-sm" : "text-ink-soft hover:text-ink"
          }`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <span className="mg-label">{label}</span>
      {children}
      {hint ? <p className="mg-hint mt-1.5">{hint}</p> : null}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  icon,
  children,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="mg-card p-6">
      <header className="mb-5 flex items-start gap-3">
        {icon ? <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border-2 border-line bg-sunken">{icon}</span> : null}
        <div className="flex-1">
          <h2 className="text-xl font-extrabold">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p> : null}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-black">{title}</h1>
        {subtitle ? <p className="mt-1 text-ink-soft">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "ok" | "warn"; children: ReactNode }) {
  const cls =
    tone === "ok"
      ? "border-[#6E9B5A] bg-[#6E9B5A]/12"
      : tone === "warn"
        ? "border-accent bg-accent-soft"
        : "border-line bg-sunken";
  return <div className={`rounded-2xl border-2 px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

/* --------- tiny, safe markdown (bold, code, links, bullets) --------- */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyBase}-${i++}`;
    if (tok.startsWith("**")) out.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`"))
      out.push(
        <code key={k} className="rounded-md bg-sunken px-1.5 py-0.5 font-mono text-[0.85em]">
          {tok.slice(1, -1)}
        </code>,
      );
    else {
      const [, label, href] = tok.match(/\[([^\]]+)\]\(([^)]+)\)/)!;
      out.push(
        <a key={k} href={href} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-2">
          {label}
        </a>,
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = (k: number) => {
    if (!list.length) return;
    blocks.push(
      <ul key={`ul${k}`} className="my-1.5 list-disc space-y-1 pl-5 marker:text-accent">
        {list.map((li, i) => (
          <li key={i}>{inline(li, `li${k}-${i}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  text.split("\n").forEach((line, i) => {
    const bullet = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bullet) return void list.push(bullet[1]);
    flush(i);
    const h = line.match(/^#{1,3}\s+(.*)$/);
    if (h) blocks.push(<p key={i} className="mt-2 font-extrabold">{inline(h[1], `h${i}`)}</p>);
    else if (line.trim()) blocks.push(<p key={i} className="my-1">{inline(line, `p${i}`)}</p>);
  });
  flush(9999);
  return <div className="leading-relaxed">{blocks}</div>;
}
