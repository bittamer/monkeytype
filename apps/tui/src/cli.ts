#!/usr/bin/env node
import { runSpikeTui } from "./spike/app.js";

await runSpikeTui({
  argv: process.argv.slice(2),
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  now: () => Date.now(),
});
