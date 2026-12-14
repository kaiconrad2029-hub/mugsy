import { app } from "electron";
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";

/*
 * The app was called Mugsy before v0.1.4, so its data lived in a "Mugsy" folder.
 * The first time Muggo starts, copy Muggo's own files across (settings, saved keys
 * and logins, chats, installed AI apps). Electron has already made the new folder by
 * now, so we go by whether it has a settings file yet. The old folder is left as is.
 */
try {
  const now = app.getPath("userData");
  const before = join(app.getPath("appData"), "Mugsy");
  if (now !== before && !existsSync(join(now, "settings.json")) && existsSync(join(before, "settings.json"))) {
    for (const name of ["settings.json", "vault.json", "chats", "ai-apps"]) {
      const from = join(before, name);
      if (!existsSync(from)) continue;
      try {
        cpSync(from, join(now, name), { recursive: true, force: false, errorOnExist: false });
      } catch (e) {
        console.error(`Couldn't copy ${name} from Mugsy:`, e);
      }
    }
  }
} catch (e) {
  console.error("Couldn't copy data from Mugsy:", e);
}
