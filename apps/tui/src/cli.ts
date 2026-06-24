#!/usr/bin/env node
import { access, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const assetsEnvKey = "MONKEYTYPE_TUI_ASSETS_DIR";

await setDefaultPackagedAssetsDir();

const { runSpikeTui } = await import("./spike/app.js");

await runSpikeTui({
  argv: process.argv.slice(2),
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  now: () => Date.now(),
});

async function setDefaultPackagedAssetsDir(): Promise<void> {
  if (process.env[assetsEnvKey] !== undefined) return;
  const distDir = path.dirname(await realpath(fileURLToPath(import.meta.url)));
  const assetsDir = path.join(distDir, "assets");
  try {
    await access(path.join(assetsDir, "themes.json"));
    process.env[assetsEnvKey] = assetsDir;
  } catch {
    // Source runs fall back to repo-local terminal asset data.
  }
}
