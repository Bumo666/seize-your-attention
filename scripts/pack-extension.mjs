// Packs the built extension (extension/dist) into a Chrome Web Store zip: dist/store/seize-your-attention-<version>.zip
// with manifest.json at the root. Run `npm run build:ext` first. Uses Windows' bsdtar (tar -a) or `zip` elsewhere.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "extension", "dist");
if (!fs.existsSync(path.join(dist, "manifest.json"))) {
  console.error("extension/dist/manifest.json not found: run `npm run build:ext` first.");
  process.exit(1);
}
const { version } = JSON.parse(fs.readFileSync(path.join(dist, "manifest.json"), "utf8"));
const outDir = path.join(root, "dist", "store");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `seize-your-attention-${version}.zip`);
fs.rmSync(out, { force: true });
const files = fs.readdirSync(dist);
if (process.platform === "win32") {
  execFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-a", "-c", "-f", out, ...files], { cwd: dist });
} else {
  execFileSync("zip", ["-r", "-X", "-q", out, ...files], { cwd: dist });
}
console.log(`${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
