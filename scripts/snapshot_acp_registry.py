"""Bundle a snapshot of the official ACP agent registry (github.com/agentclientprotocol/registry)
into the desktop app, so the AI apps list works even offline. Muggo also downloads the live
registry at runtime and prefers it.   usage: python scripts/snapshot_acp_registry.py <registry-clone>"""
import base64, json, os, sys
src = sys.argv[1]
quarantine = json.load(open(os.path.join(src, "quarantine.json")))
agents = []
for d in sorted(os.listdir(src)):
    p = os.path.join(src, d, "agent.json")
    if not os.path.exists(p) or d in quarantine:
        continue
    a = json.load(open(p))
    a.pop("preview", None)
    icon = os.path.join(src, d, "icon.svg")
    if os.path.exists(icon) and os.path.getsize(icon) < 12000:
        a["iconData"] = "data:image/svg+xml;base64," + base64.b64encode(open(icon, "rb").read()).decode()
    agents.append(a)
out = os.path.join(os.path.dirname(__file__), "..", "apps", "desktop", "src", "main", "agent", "acp-registry.json")
json.dump({"version": "1.0.0", "agents": agents}, open(out, "w"), separators=(",", ":"))
print(len(agents), "agents ->", out, os.path.getsize(out), "bytes")
