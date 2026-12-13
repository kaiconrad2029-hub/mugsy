import { shell } from "electron";
import { cp, mkdir, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { basename, dirname, extname, join, parse } from "node:path";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import type { FileChange, PlannedOp } from "../../../shared/types";
import { safePath } from "../../services/paths";
import { defineTool, type ToolContext } from "../types";

const TEXT_EXT = new Set([
  ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".log", ".xml", ".yml", ".yaml", ".ini", ".toml", ".html", ".htm",
  ".css", ".js", ".ts", ".tsx", ".jsx", ".py", ".java", ".c", ".cpp", ".h", ".cs", ".go", ".rs", ".rb", ".php", ".sh",
  ".bat", ".ps1", ".sql", ".srt", ".rtf", ".env.example",
]);

const human = (n: number) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;

const change = (ctx: ToolContext, c: Omit<FileChange, "at">) => ctx.emit({ type: "file-change", change: { ...c, at: Date.now() } });

async function exists(p: string) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** "report.pdf" → "report (1).pdf" until free */
async function freeName(target: string) {
  if (!(await exists(target))) return target;
  const { dir, name, ext } = parse(target);
  for (let i = 1; i < 1000; i++) {
    const cand = join(dir, `${name} (${i})${ext}`);
    if (!(await exists(cand))) return cand;
  }
  throw new Error(`Too many files named like ${target}`);
}

async function doMove(from: string, to: string): Promise<string> {
  let dest = to;
  if ((await exists(to)) && (await stat(to)).isDirectory()) dest = join(to, basename(from));
  dest = await freeName(dest);
  await mkdir(dirname(dest), { recursive: true });
  try {
    await rename(from, dest);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
    await cp(from, dest, { recursive: true, errorOnExist: true });
    await rm(from, { recursive: true });
  }
  return dest;
}

export async function extractText(path: string, maxChars: number): Promise<string> {
  const ext = extname(path).toLowerCase();
  let text: string;
  if (ext === ".pdf") {
    const parser = new PDFParse({ data: await readFile(path) });
    try {
      const res = await parser.getText({ first: 40 });
      text = `[PDF, ${res.total} page(s)${res.total > 40 ? ", first 40 read" : ""}]\n` + res.text;
    } finally {
      await parser.destroy();
    }
  } else if (ext === ".docx") {
    const res = await mammoth.extractRawText({ path });
    text = res.value;
  } else if (TEXT_EXT.has(ext) || ext === "") {
    const buf = await readFile(path);
    if (buf.subarray(0, 4000).includes(0)) throw new Error("This looks like a binary file; Mugsy can read text, PDF and DOCX files.");
    text = buf.toString("utf8");
  } else {
    throw new Error(`Mugsy can't read ${ext} files yet (supported: text/code files, .pdf, .docx).`);
  }
  text = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return text.length > maxChars ? text.slice(0, maxChars) + `\n…[truncated, ${text.length - maxChars} more chars]` : text;
}

/** Execute queued dry-run operations (called from the "Apply plan" button). */
export async function applyPlannedOps(ops: PlannedOp[], emit: ToolContext["emit"]): Promise<string[]> {
  const out: string[] = [];
  for (const op of ops) {
    try {
      if (op.kind === "move" && op.from && op.to) {
        const dest = await doMove(safePath(op.from), safePath(op.to));
        emit({ type: "file-change", change: { op: "moved", path: op.from, to: dest, at: Date.now() } });
        out.push(`✓ moved ${op.from} → ${dest}`);
      } else if (op.kind === "create_folder" && op.path) {
        await mkdir(safePath(op.path), { recursive: true });
        emit({ type: "file-change", change: { op: "created", path: op.path, at: Date.now() } });
        out.push(`✓ created ${op.path}`);
      } else if (op.kind === "delete" && op.path) {
        const p = safePath(op.path);
        if (op.permanent) await rm(p, { recursive: true });
        else await shell.trashItem(p);
        emit({ type: "file-change", change: { op: op.permanent ? "deleted" : "trashed", path: op.path, at: Date.now() } });
        out.push(`✓ ${op.permanent ? "deleted" : "moved to trash"} ${op.path}`);
      }
    } catch (e) {
      out.push(`✗ ${op.kind} failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return out;
}

export const fileTools = [
  defineTool<{ path: string; recursive?: boolean }>({
    name: "list_directory",
    description:
      "List files and folders in a directory. Accepts absolute paths, ~/..., or shortcuts like Downloads, Desktop, Documents. Set recursive=true to include one level of subfolders.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Folder path, e.g. Downloads or ~/Documents/Taxes" },
        recursive: { type: "boolean", description: "Also list the contents of subfolders (1 level)." },
      },
      required: ["path"],
    },
    summary: (a) => `Looking inside ${a.path}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const root = safePath(a.path);
      const limit = ctx.settings.tokenSaver ? 80 : 250;
      const lines: string[] = [];
      let total = 0;
      const walk = async (dir: string, depth: number, prefix: string) => {
        const entries = await readdir(dir, { withFileTypes: true });
        entries.sort((x, y) => Number(y.isDirectory()) - Number(x.isDirectory()) || x.name.localeCompare(y.name));
        for (const e of entries) {
          if (e.name.startsWith(".")) continue;
          total++;
          if (lines.length >= limit) continue;
          const full = join(dir, e.name);
          if (e.isDirectory()) {
            lines.push(`${prefix}📁 ${e.name}/`);
            if (a.recursive && depth < 1) await walk(full, depth + 1, prefix + "   ");
          } else {
            const s = await stat(full).catch(() => null);
            lines.push(`${prefix}📄 ${e.name}${s ? `  (${human(s.size)}, ${s.mtime.toISOString().slice(0, 10)})` : ""}`);
          }
        }
      };
      await walk(root, 0, "");
      return `${root}\n${lines.join("\n") || "(empty)"}${total > lines.length ? `\n…and ${total - lines.length} more items` : ""}`;
    },
  }),

  defineTool<{ folder: string; name_contains?: string; extensions?: string[]; max_results?: number }>({
    name: "find_files",
    description: "Search a folder (and its subfolders, up to 4 levels) for files by name fragment and/or extensions like ['.pdf','.jpg'].",
    parameters: {
      type: "object",
      properties: {
        folder: { type: "string" },
        name_contains: { type: "string", description: "Case-insensitive text the file name must contain." },
        extensions: { type: "array", items: { type: "string" } },
        max_results: { type: "integer", minimum: 1, maximum: 200 },
      },
      required: ["folder"],
    },
    summary: (a) => `Searching ${a.folder}${a.name_contains ? ` for “${a.name_contains}”` : ""}`,
    risk: () => ({ level: "read" }),
    async run(a) {
      const root = safePath(a.folder);
      const max = a.max_results ?? 60;
      const needle = a.name_contains?.toLowerCase();
      const exts = a.extensions?.map((e) => (e.startsWith(".") ? e : "." + e).toLowerCase());
      const hits: string[] = [];
      const walk = async (dir: string, depth: number) => {
        if (hits.length >= max || depth > 4) return;
        const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
        for (const e of entries) {
          if (e.name.startsWith(".") || e.name === "node_modules") continue;
          const full = join(dir, e.name);
          if (e.isDirectory()) await walk(full, depth + 1);
          else if ((!needle || e.name.toLowerCase().includes(needle)) && (!exts || exts.includes(extname(e.name).toLowerCase()))) {
            hits.push(full);
            if (hits.length >= max) return;
          }
        }
      };
      await walk(root, 0);
      return hits.length ? hits.join("\n") : "No matching files.";
    },
  }),

  defineTool<{ path: string; max_chars?: number }>({
    name: "read_file",
    description: "Read the text of a file (plain text/code, .pdf or .docx) so you can summarize or answer questions about it.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" }, max_chars: { type: "integer", minimum: 500, maximum: 40000 } },
      required: ["path"],
    },
    summary: (a) => `Reading ${basename(a.path)}`,
    risk: () => ({ level: "read" }),
    async run(a, ctx) {
      const p = safePath(a.path);
      const max = a.max_chars ?? (ctx.settings.tokenSaver ? 6000 : 20000);
      const text = await extractText(p, max);
      change(ctx, { op: "read", path: p });
      return `${p}\n---\n${text || "(file is empty)"}`;
    },
  }),

  defineTool<{ path: string }>({
    name: "create_folder",
    description: "Create a folder (and any missing parent folders).",
    parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
    summary: (a) => `Creating folder ${a.path}`,
    risk: () => ({ level: "write" }),
    async run(a, ctx) {
      const p = safePath(a.path);
      if (ctx.settings.dryRun) {
        ctx.plan({ kind: "create_folder", path: p });
        return `[DRY RUN] Planned: create folder ${p}. (Not applied yet — the user will review the plan.)`;
      }
      await mkdir(p, { recursive: true });
      change(ctx, { op: "created", path: p });
      return `Created ${p}`;
    },
  }),

  defineTool<{ from: string; to: string }>({
    name: "move_file",
    description:
      "Move or rename a file or folder. If `to` is an existing folder, the item is moved inside it. Never overwrites: a ' (1)' suffix is added if needed.",
    parameters: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string", description: "Destination folder or full new path" } },
      required: ["from", "to"],
    },
    summary: (a) => `Moving ${basename(a.from)} → ${a.to}`,
    risk: () => ({ level: "write" }),
    async run(a, ctx) {
      const from = safePath(a.from);
      const to = safePath(a.to);
      if (!(await exists(from))) throw new Error(`${from} does not exist.`);
      if (ctx.settings.dryRun) {
        ctx.plan({ kind: "move", from, to });
        return `[DRY RUN] Planned: move ${from} → ${to}. (Not applied yet.)`;
      }
      const dest = await doMove(from, to);
      change(ctx, { op: "moved", path: from, to: dest });
      return `Moved to ${dest}`;
    },
  }),

  defineTool<{ path: string; permanent?: boolean }>({
    name: "delete_file",
    description:
      "Delete a file or folder. By default it goes to the OS Trash/Recycle Bin (recoverable). Only set permanent=true if the user explicitly asked for permanent deletion.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" }, permanent: { type: "boolean" } },
      required: ["path"],
    },
    summary: (a) => `${a.permanent ? "Permanently deleting" : "Moving to Trash"}: ${basename(a.path)}`,
    risk: (a) =>
      a.permanent ? { level: "high", reason: "Permanent deletion can't be undone." } : { level: "write" },
    async run(a, ctx) {
      const p = safePath(a.path);
      if (!(await exists(p))) throw new Error(`${p} does not exist.`);
      if (ctx.settings.dryRun) {
        ctx.plan({ kind: "delete", path: p, permanent: Boolean(a.permanent) });
        return `[DRY RUN] Planned: ${a.permanent ? "permanently delete" : "trash"} ${p}. (Not applied yet.)`;
      }
      if (a.permanent) {
        await rm(p, { recursive: true });
        change(ctx, { op: "deleted", path: p });
        return `Permanently deleted ${p}`;
      }
      await shell.trashItem(p);
      change(ctx, { op: "trashed", path: p });
      return `Moved ${p} to the Trash`;
    },
  }),
];
