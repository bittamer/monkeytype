#!/usr/bin/env node
import { chmod, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.resolve(scriptDir, "..", "dist", "cli.js");
const source = await readFile(cliPath, "utf8");

if (!source.startsWith("#!/usr/bin/env node")) {
  throw new Error("dist/cli.js is missing the node shebang");
}

await chmod(cliPath, 0o755);
