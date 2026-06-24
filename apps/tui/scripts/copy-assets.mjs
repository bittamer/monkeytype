#!/usr/bin/env node
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appRoot, "..", "..");
const sourceRoot = path.join(repoRoot, "packages", "terminal-assets", "assets");
const assetRoot = path.join(appRoot, "dist", "assets");

await rm(assetRoot, { recursive: true, force: true });
await mkdir(assetRoot, { recursive: true });

await Promise.all([
  copyAsset("languages"),
  copyAsset("quotes"),
  cp(path.join(sourceRoot, "themes.json"), path.join(assetRoot, "themes.json")),
]);

/**
 * @param {string} name
 */
async function copyAsset(name) {
  await cp(path.join(sourceRoot, name), path.join(assetRoot, name), {
    recursive: true,
  });
}
