/**
 * Tiny stdio MCP server that AI apps launch to reach Mugsy's tools.
 *
 * Runs as plain Node (Mugsy's own executable with ELECTRON_RUN_AS_NODE=1). Every
 * JSON-RPC line from the app is forwarded to the Mugsy window process over a
 * local, token-protected connection, and the answer is written back.
 */
import { createInterface } from "node:readline";

const url = process.env.MUGSY_MCP_URL;
const token = process.env.MUGSY_MCP_TOKEN;
const chatId = process.env.MUGSY_CHAT_ID;

if (!url || !token || !chatId) {
  process.stderr.write("mugsy mcp bridge: missing connection details\n");
  process.exit(1);
}

const out = (msg: unknown) => process.stdout.write(JSON.stringify(msg) + "\n");

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let msg: { id?: string | number; method?: string };
  try {
    msg = JSON.parse(line);
  } catch {
    out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-mugsy-chat": chatId },
      body: JSON.stringify(msg),
    });
    if (res.status === 204) return; // notification
    out(await res.json());
  } catch (e) {
    if (msg.id !== undefined) out({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `Mugsy isn't reachable: ${(e as Error).message}` } });
  }
});
rl.on("close", () => process.exit(0));
