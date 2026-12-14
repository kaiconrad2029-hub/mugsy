/**
 * Muggo's tools (browser tab, email, files, saved logins) offered to AI apps as an
 * MCP server called "muggo". The app launches mcp-bridge.js, which relays to this
 * local, token-protected endpoint. Each call runs through the same permission
 * checks, approvals and activity log as when Muggo's own loop uses the tool.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join, sep } from "node:path";
import { app } from "electron";
import type { ToolDef } from "./types";

export interface McpToolset {
  tools: ToolDef[];
  /** runs one tool call (with approvals etc.) and returns its text result */
  call: (name: string, args: Record<string, unknown>) => Promise<string>;
}

const toolsets = new Map<string, McpToolset>();
let server: Server | null = null;
let endpoint = "";
const token = randomBytes(24).toString("hex");

export const registerToolset = (chatId: string, t: McpToolset) => toolsets.set(chatId, t);
export const unregisterToolset = (chatId: string) => toolsets.delete(chatId);

async function ensureServer(): Promise<string> {
  if (server) return endpoint;
  server = createServer((req, res) => {
    if (req.method !== "POST" || req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(403).end();
      return;
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const chatId = String(req.headers["x-mugsy-chat"] ?? "");
      let msg: { id?: string | number; method?: string; params?: Record<string, unknown> };
      try {
        msg = JSON.parse(body);
      } catch {
        res.writeHead(400).end();
        return;
      }
      const reply = (result: unknown) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }));
      };
      const fail = (code: number, message: string) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code, message } }));
      };
      if (msg.id === undefined || msg.id === null) {
        res.writeHead(204).end(); // notifications (initialized, cancelled…)
        return;
      }
      const set = toolsets.get(chatId);
      switch (msg.method) {
        case "initialize":
          return reply({
            protocolVersion: (msg.params?.protocolVersion as string) ?? "2025-06-18",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "muggo", version: app.getVersion() },
            instructions: "Muggo's desktop tools: a browser tab the user can watch, their email, their files (only allowed folders) and saved logins.",
          });
        case "ping":
          return reply({});
        case "tools/list":
          return reply({
            tools: (set?.tools ?? []).map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters })),
          });
        case "tools/call": {
          if (!set) return reply({ content: [{ type: "text", text: "Muggo isn't running a task in this chat right now." }], isError: true });
          const name = String(msg.params?.name ?? "");
          const args = (msg.params?.arguments as Record<string, unknown>) ?? {};
          try {
            const text = await set.call(name, args);
            return reply({ content: [{ type: "text", text }], isError: /^Error:|declined/.test(text) });
          } catch (e) {
            return reply({ content: [{ type: "text", text: `Error: ${(e as Error).message}` }], isError: true });
          }
        }
        default:
          return fail(-32601, `Method not found: ${msg.method}`);
      }
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  return endpoint;
}

/** The stdio MCP server entry to hand to an AI app in ACP's session/new. */
export async function mcpServerFor(chatId: string) {
  const url = await ensureServer();
  let bridge = join(__dirname, "mcp-bridge.js");
  const unpacked = bridge.replace(`app.asar${sep}`, `app.asar.unpacked${sep}`);
  if (existsSync(unpacked)) bridge = unpacked;
  return {
    name: "muggo",
    command: process.execPath,
    args: [bridge],
    env: [
      { name: "ELECTRON_RUN_AS_NODE", value: "1" },
      { name: "MUGSY_MCP_URL", value: url },
      { name: "MUGSY_MCP_TOKEN", value: token },
      { name: "MUGSY_CHAT_ID", value: chatId },
    ],
  };
}

export function stopMcpHost() {
  server?.close();
  server = null;
}
