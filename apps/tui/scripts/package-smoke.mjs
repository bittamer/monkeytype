#!/usr/bin/env node
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/** @type {(command: string, args: readonly string[], options: import("node:child_process").ExecFileOptionsWithBufferEncoding) => Promise<{ stdout: string; stderr: string }>} */
const execFile = promisify(execFileCallback);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const workDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-pack-"));
const packDir = path.join(workDir, "pack");
const prefix = path.join(workDir, "install");
const home = path.join(workDir, "home");
const dataDir = path.join(workDir, "data");
const statsExportPath = path.join(workDir, "stats.json");

await Promise.all([
  mkdir(packDir, { recursive: true }),
  mkdir(prefix, { recursive: true }),
  mkdir(home, { recursive: true }),
  mkdir(dataDir, { recursive: true }),
]);

await run("npm", ["pack", "--pack-destination", packDir], { cwd: appRoot });

const tarballs = (await readdir(packDir)).filter((file) =>
  file.endsWith(".tgz"),
);
if (tarballs.length !== 1) {
  throw new Error(`Expected one packed tarball, found ${tarballs.length}`);
}

const tarball = path.join(packDir, tarballs[0]);
const smokeEnv = {
  ...process.env,
  APPDATA: path.join(home, "AppData", "Roaming"),
  HOME: home,
  MONKEYTYPE_TUI_DATA_DIR: dataDir,
  USERPROFILE: home,
  XDG_CONFIG_HOME: path.join(home, ".config"),
  XDG_DATA_HOME: path.join(home, ".local", "share"),
};

await run("npm", ["install", "--global", "--prefix", prefix, tarball], {
  cwd: workDir,
  env: smokeEnv,
});

const binPath =
  process.platform === "win32"
    ? path.join(prefix, "monkeytype-tui.cmd")
    : path.join(prefix, "bin", "monkeytype-tui");

const help = await run(binPath, ["--help"], {
  cwd: tmpdir(),
  env: smokeEnv,
});
if (!help.stdout.includes("monkeytype-tui")) {
  throw new Error("Installed --help output did not include command name");
}

const selfTest = await run(
  binPath,
  ["--no-config", "--self-test", "--words", "5", "--color-mode", "none"],
  { cwd: tmpdir(), env: smokeEnv },
);
if (!selfTest.stdout.includes("Result")) {
  throw new Error("Installed self-test did not render a result");
}

const timeSmoke = await run(
  binPath,
  ["--no-config", "--self-test", "--time", "1", "--color-mode", "none"],
  { cwd: tmpdir(), env: smokeEnv },
);
if (!timeSmoke.stdout.includes("mode time 1")) {
  throw new Error("Installed time smoke did not render a time result");
}

const quoteSmoke = await run(
  binPath,
  [
    "--no-config",
    "--self-test",
    "--mode",
    "quote",
    "--quote-length",
    "short",
    "--language",
    "english",
    "--color-mode",
    "none",
  ],
  { cwd: tmpdir(), env: smokeEnv },
);
if (!quoteSmoke.stdout.includes("quote")) {
  throw new Error("Installed quote smoke did not load packaged quote assets");
}

const configSmoke = await run(binPath, ["--no-config", "--show-config"], {
  cwd: tmpdir(),
  env: smokeEnv,
});
if (
  !configSmoke.stdout.includes('"mode": "words"') ||
  !configSmoke.stdout.includes('"theme": "serika_dark"')
) {
  throw new Error("Installed config smoke did not print TUI config");
}

const historySmoke = await run(binPath, ["--history", "--history-limit", "1"], {
  cwd: tmpdir(),
  env: smokeEnv,
});
if (!historySmoke.stdout.includes("No local results.")) {
  throw new Error("Installed history smoke did not render empty history");
}

const statsExportSmoke = await run(
  binPath,
  ["--export-stats", "--export-output", statsExportPath],
  {
    cwd: tmpdir(),
    env: smokeEnv,
  },
);
if (!statsExportSmoke.stdout.includes("Stats exported:")) {
  throw new Error("Installed stats export did not report an output path");
}
const statsExport = await readFile(statsExportPath, "utf8");
const parsedStatsExport = JSON.parse(statsExport);
if (
  parsedStatsExport.app !== "monkeytype-tui" ||
  parsedStatsExport.local?.totalTests !== 0
) {
  throw new Error("Installed stats export did not write TUI stats JSON");
}

const publishDryRun = await run(
  "npm",
  ["publish", "--dry-run", "--access", "public"],
  {
    cwd: appRoot,
    env: smokeEnv,
  },
);
const publishOutput = `${publishDryRun.stdout}\n${publishDryRun.stderr}`;
if (/auto-corrected|bin\[/u.test(publishOutput)) {
  throw new Error("Publish dry-run would rewrite package metadata");
}

console.log(`Package smoke passed: ${tarball}`);

/**
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd: string; env?: NodeJS.ProcessEnv }} options
 */
async function run(command, args, options) {
  try {
    return await execFile(command, args, {
      ...options,
      env: options.env ?? process.env,
      maxBuffer: 1024 * 1024 * 20,
      shell: process.platform === "win32" && command.endsWith(".cmd"),
      windowsHide: true,
    });
  } catch (error) {
    const execError =
      /** @type {Error & { stdout?: string; stderr?: string }} */ (error);
    const message = [
      `Command failed: ${command} ${args.join(" ")}`,
      execError.stdout,
      execError.stderr,
    ]
      .filter(Boolean)
      .join("\n");
    throw new Error(message);
  }
}
