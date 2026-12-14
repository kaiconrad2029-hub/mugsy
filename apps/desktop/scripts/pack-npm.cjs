/**
 * Packs a complete copy of npm (including the modules it bundles) into build-extra/npm.tgz.
 * electron-builder ships it as a resource; at runtime Muggo unpacks it and runs it with its
 * own built-in Node to install AI apps — so nobody has to install Node.js.
 * (electron-builder drops nested node_modules folders, hence the archive.)
 */
const fs = require("node:fs");
const path = require("node:path");

const npmDir = path.dirname(require.resolve("npm/package.json"));
const tar = require(path.join(npmDir, "node_modules", "tar"));
const outDir = path.join(__dirname, "..", "build-extra");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "npm.tgz");
tar.c({ gzip: true, file: out, cwd: path.dirname(npmDir), sync: true, portable: true }, ["npm"]);
console.log(`packed npm ${require("npm/package.json").version} -> ${path.relative(process.cwd(), out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
