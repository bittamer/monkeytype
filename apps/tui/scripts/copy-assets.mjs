#!/usr/bin/env node
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appRoot, "..", "..");
const assetRoot = path.join(appRoot, "dist", "assets");

await rm(assetRoot, { recursive: true, force: true });
await mkdir(path.join(assetRoot, "theme-constants"), { recursive: true });

await Promise.all([
  copyStaticAsset("languages"),
  copyStaticAsset("quotes"),
  copyStaticAsset("themes"),
  copyStaticAsset("layouts"),
  cp(
    path.join(repoRoot, "frontend", "src", "ts", "constants", "themes.ts"),
    path.join(assetRoot, "theme-constants", "themes.ts"),
  ),
]);

/**
 * @param {string} name
 */
async function copyStaticAsset(name) {
  await cp(
    path.join(repoRoot, "frontend", "static", name),
    path.join(assetRoot, name),
    { recursive: true },
  );
}
