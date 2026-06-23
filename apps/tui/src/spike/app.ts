import readline from "node:readline";
import { graphemes, type TypingEngineOptions } from "@monkeytype/typing-core";
import type { ReadStream, WriteStream } from "node:tty";
import {
  defaultTuiConfig,
  loadTuiConfig,
  saveTuiConfig,
  type TuiConfig,
} from "../config.js";
import {
  applyCliOverrides,
  CliArgumentError,
  parseTuiArgs,
  resolveEngineOptions,
  type ParsedTuiArgs,
} from "../modes/options.js";
import {
  createAppState,
  dispatchTerminalEvent,
  tickAppState,
  type TuiAppState,
} from "../state/app-state.js";
import { ansi } from "./ansi.js";
import { normalizeKeypress } from "./input.js";
import { renderSpike } from "./render.js";

export { parseTuiArgs, resolveEngineOptions };

export type SpikeTuiOptions = {
  argv: string[];
  stdin: NodeJS.ReadStream;
  stdout: NodeJS.WriteStream;
  stderr: NodeJS.WriteStream;
  now: () => number;
};

export async function runSpikeTui(options: SpikeTuiOptions): Promise<void> {
  const parsed = parseArgsOrExit(options);
  if (parsed === null) return;

  if (parsed.help) {
    options.stdout.write(helpText());
    return;
  }

  const config = await resolveRuntimeConfig(parsed);
  const engineOptions = await resolveEngineOptions(config);

  if (parsed.saveConfig) {
    const loaded = await loadTuiConfig({ cliPath: parsed.configPath });
    await saveTuiConfig(config, loaded.path);
  }

  if (parsed.selfTest) {
    const state = runSelfTest(config, engineOptions);
    options.stdout.write(
      `${renderSpike(state.engine.getState(), {
        columns: 80,
        color: false,
        now: config.mode === "time" ? config.time * 1000 : 12_000,
      })}\n`,
    );
    return;
  }

  if (!isInteractive(options.stdin, options.stdout)) {
    options.stderr.write(
      "monkeytype-tui needs an interactive TTY. Try --self-test for a non-interactive smoke test.\n",
    );
    process.exitCode = 1;
    return;
  }

  await runInteractive({
    ...options,
    engineOptions,
    stdin: options.stdin,
    stdout: options.stdout,
  });
}

function helpText(): string {
  return [
    "monkeytype-tui",
    "",
    "A local terminal typing test for Monkeytype.",
    "",
    "Usage:",
    "  monkeytype-tui              Start with saved config or defaults",
    "  monkeytype-tui --time 30    Start a 30 second test",
    "  monkeytype-tui --language english_1k --words 25",
    "  monkeytype-tui --quote-length short",
    "  monkeytype-tui --self-test  Render a completed non-interactive smoke test",
    "",
  ].join("\n");
}

async function runInteractive(
  options: SpikeTuiOptions & {
    engineOptions: TypingEngineOptions;
    stdin: ReadStream;
    stdout: WriteStream;
  },
): Promise<void> {
  const state = createAppState(options.engineOptions);
  const render = (): void => {
    options.stdout.write(ansi.hideCursor);
    options.stdout.write(
      renderSpike(state.engine.getState(), {
        columns: options.stdout.columns ?? 80,
        color: options.stdout.hasColors(),
        now: options.now(),
      }),
    );
  };
  const cleanup = (): void => {
    options.stdin.setRawMode(false);
    options.stdout.write(`${ansi.reset}${ansi.showCursor}\n`);
  };
  const tick = (): void => {
    tickAppState(state, options.now());
    render();
  };

  readline.emitKeypressEvents(options.stdin);
  options.stdin.setRawMode(true);
  options.stdin.resume();
  render();

  await new Promise<void>((resolve) => {
    const interval = setInterval(tick, 250);
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      clearInterval(interval);
      cleanup();
      options.stdin.off("keypress", handleKeypress);
      // oxlint-disable-next-line no-multiple-resolved -- guarded by `done`.
      resolve();
    };
    const handleKeypress = (
      sequence: string | undefined,
      key: readline.Key,
    ): void => {
      const event = normalizeKeypress(sequence, key, options.now());
      if (dispatchTerminalEvent(state, event)) {
        finish();
        return;
      }
      render();
    };

    options.stdin.on("keypress", handleKeypress);
  });
}

function parseArgsOrExit(options: SpikeTuiOptions): ParsedTuiArgs | null {
  try {
    return parseTuiArgs(options.argv);
  } catch (error) {
    if (error instanceof CliArgumentError) {
      options.stderr.write(`${error.message}\n`);
      process.exitCode = error.exitCode;
      return null;
    }
    throw error;
  }
}

async function resolveRuntimeConfig(parsed: ParsedTuiArgs): Promise<TuiConfig> {
  const config = parsed.noConfig
    ? { ...defaultTuiConfig }
    : (await loadTuiConfig({ cliPath: parsed.configPath })).config;
  return applyCliOverrides(config, parsed.overrides);
}

function runSelfTest(
  config: TuiConfig,
  engineOptions: TypingEngineOptions,
): TuiAppState {
  const state = createAppState(engineOptions);
  const target = graphemes(state.engine.getState().target);
  if (config.mode === "time") {
    state.engine.insertText(target.slice(0, 16).join(""), 0);
    tickAppState(state, config.time * 1000);
    return state;
  }

  state.engine.insertText(target.slice(0, -1).join(""), 0);
  state.engine.insertText(target.at(-1) ?? "", 12_000);
  return state;
}

function isInteractive(
  stdin: NodeJS.ReadStream,
  stdout: NodeJS.WriteStream,
): stdin is ReadStream {
  if (stdin.isTTY === undefined || stdout.isTTY === undefined) return false;
  return stdin.isTTY && stdout.isTTY;
}
