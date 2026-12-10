import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(".");
const srcDir = resolve(root, "extension", "src");
const outDir = resolve(root, "extension", "dist");

async function bundle(entry: string, outfile: string, format: "esm" | "iife"): Promise<void> {
  await build({
    entryPoints: [resolve(srcDir, entry)],
    outfile: resolve(outDir, outfile),
    bundle: true,
    format,
    platform: "browser",
    target: "chrome109",
    logLevel: "warning",
  });
}

async function main(): Promise<void> {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  await Promise.all([
    bundle("background.ts", "background.js", "esm"),
    bundle("content.ts", "content.js", "iife"),
    bundle("options.ts", "options.js", "iife"),
  ]);

  for (const file of ["options.html", "panel.css"]) {
    cpSync(resolve(srcDir, file), resolve(outDir, file));
  }
  cpSync(resolve(root, "extension", "manifest.json"), resolve(outDir, "manifest.json"));
  cpSync(resolve(root, "dist", "cards.json"), resolve(outDir, "cards.json"));
  cpSync(resolve(root, "dist", "intake.json"), resolve(outDir, "intake.json"));
  mkdirSync(resolve(outDir, "fonts"), { recursive: true });
  for (const file of ["InterVariable.woff2", "LICENSE-Inter.txt"]) {
    cpSync(resolve(root, "extension", "fonts", file), resolve(outDir, "fonts", file));
  }
  mkdirSync(resolve(outDir, "icons"), { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    cpSync(resolve(root, "extension", "icons", `icon-${size}.png`), resolve(outDir, "icons", `icon-${size}.png`));
  }

  console.log(`Extension bundled into ${outDir}`);
}

main().catch((error: unknown) => {
  console.error("Extension build failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
