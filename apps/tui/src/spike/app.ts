import readline from "node:readline";
import {
  openResultStore,
  type ResultStore,
  type SavedResult,
} from "@monkeytype/local-user-data";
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

  if (parsed.history || parsed.resultId !== undefined) {
    await renderStoredResults(options, parsed);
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
    config,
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
    "  monkeytype-tui --history --mode words --language english",
    "  monkeytype-tui --self-test  Render a completed non-interactive smoke test",
    "",
  ].join("\n");
}

async function runInteractive(
  options: SpikeTuiOptions & {
    engineOptions: TypingEngineOptions;
    config: TuiConfig;
    stdin: ReadStream;
    stdout: WriteStream;
  },
): Promise<void> {
  const state = createAppState(options.engineOptions);
  let resultStore: ResultStore | null = null;
  if (options.config.resultSaving) {
    try {
      resultStore = await openResultStore();
    } catch {
      resultStore = null;
    }
  }
  let savedResultId: string | null = null;
  let resultSavingDisabled = false;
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
    resultStore?.close();
    options.stdin.setRawMode(false);
    options.stdout.write(`${ansi.reset}${ansi.showCursor}\n`);
  };
  const saveCompletedResult = (): void => {
    const snapshot = state.engine.getState();
    if (snapshot.result === null) {
      savedResultId = null;
      resultSavingDisabled = false;
      return;
    }
    if (
      resultStore === null ||
      savedResultId !== null ||
      resultSavingDisabled
    ) {
      return;
    }
    try {
      const saved = resultStore.saveResult(snapshot.result, {
        terminal: process.env["TERM"] ?? null,
        terminalColumns: options.stdout.columns ?? null,
        terminalRows: options.stdout.rows ?? null,
      });
      savedResultId = saved.id;
    } catch {
      resultSavingDisabled = true;
    }
  };
  const tick = (): void => {
    tickAppState(state, options.now());
    saveCompletedResult();
    render();
  };

  readline.emitKeypressEvents(options.stdin);
  options.stdin.setRawMode(true);
  options.stdin.resume();

  let interval: ReturnType<typeof setInterval> | null = null;
  let handleKeypress:
    | ((sequence: string | undefined, key: readline.Key) => void)
    | null = null;

  try {
    render();
    await new Promise<void>((resolve, reject) => {
      let done = false;
      const stop = (): void => {
        if (done) return;
        done = true;
        if (interval !== null) {
          clearInterval(interval);
          interval = null;
        }
        if (handleKeypress !== null) {
          options.stdin.off("keypress", handleKeypress);
          handleKeypress = null;
        }
      };
      const finish = (): void => {
        stop();
        // oxlint-disable-next-line no-multiple-resolved -- guarded by `done`.
        resolve();
      };
      const fail = (error: unknown): void => {
        stop();
        reject(error);
      };

      interval = setInterval(() => {
        try {
          tick();
        } catch (error) {
          fail(error);
        }
      }, 250);
      handleKeypress = (
        sequence: string | undefined,
        key: readline.Key,
      ): void => {
        try {
          const event = normalizeKeypress(sequence, key, options.now());
          if (dispatchTerminalEvent(state, event)) {
            finish();
            return;
          }
          saveCompletedResult();
          render();
        } catch (error) {
          fail(error);
        }
      };
      options.stdin.on("keypress", handleKeypress);
    });
  } finally {
    if (interval !== null) clearInterval(interval);
    if (handleKeypress !== null) {
      options.stdin.off("keypress", handleKeypress);
    }
    cleanup();
  }
}

async function renderStoredResults(
  options: SpikeTuiOptions,
  parsed: ParsedTuiArgs,
): Promise<void> {
  const store = await openResultStore();
  try {
    if (parsed.resultId !== undefined) {
      const result = store.getResult(parsed.resultId);
      options.stdout.write(renderStoredResult(result));
      return;
    }
    options.stdout.write(
      renderHistory(
        store.listResults({
          limit: parsed.historyLimit,
          mode: parsed.overrides.mode,
          language: parsed.overrides.language,
        }),
      ),
    );
  } finally {
    store.close();
  }
}

function renderHistory(results: SavedResult[]): string {
  if (results.length === 0) return "No local results.\n";
  return [
    "Monkeytype TUI History",
    "",
    ...results.map(
      (saved) =>
        `${saved.id}  ${saved.createdAt}  ${saved.result.mode} ${saved.result.mode2}  ${saved.result.language}  ${saved.result.wpm.toFixed(2)} wpm  ${saved.result.accuracy.toFixed(2)}%${saved.isPb ? "  PB" : ""}`,
    ),
    "",
  ].join("\n");
}

function renderStoredResult(saved: SavedResult | null): string {
  if (saved === null) return "Result not found.\n";
  const result = saved.result;
  return [
    "Monkeytype TUI Result",
    "",
    `id ${saved.id}`,
    `created ${saved.createdAt}`,
    `mode ${result.mode} ${result.mode2}  ${result.language}`,
    `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
    `consistency ${result.consistency.toFixed(2)}  key ${result.keyConsistency?.toFixed(2) ?? "n/a"}  duration ${result.durationSeconds.toFixed(2)}s`,
    `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
    `pb ${saved.isPb ? "yes" : "no"}`,
    `terminal ${saved.terminal ?? "unknown"} ${saved.terminalColumns ?? "?"}x${saved.terminalRows ?? "?"}`,
    "",
  ].join("\n");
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
