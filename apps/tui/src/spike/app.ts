import { readFile } from "node:fs/promises";
import readline from "node:readline";
import { AssetValidationError, loadTheme } from "@monkeytype/terminal-assets";
import {
  openResultStore,
  resolveTuiDataPaths,
  type ResultStore,
} from "@monkeytype/local-user-data";
import {
  graphemes,
  type EngineSnapshot,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import type { ReadStream, WriteStream } from "node:tty";
import {
  cloneTuiConfig,
  resolveConfigPath,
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
  openSavedResultTagEditor,
  refreshAppStats,
  refreshHistory,
  refreshSessions,
  refreshTags,
  tickAppState,
  type TuiAppState,
} from "../state/app-state.js";
import {
  hasDataExportAction,
  loadTuiConfigOrCliError,
  openResultStoreForConfig,
  renderStoredResults,
  runConfigAction,
  runDataExportAction,
  runLocalDataAction,
  saveCustomText,
} from "../cli/actions.js";
import { CliRuntimeError, cliRuntimeError } from "../cli/errors.js";
import {
  createContentStore,
  createHistoryStore,
  createSessionStore,
  createStatsExporter,
  createTagStore,
  loadStatsSnapshot,
  mergeTags,
} from "../runtime/local-adapters.js";
import { ResultSaveQueue } from "../runtime/result-save-queue.js";
import {
  ansi,
  resolveColorMode,
  themeFromTerminalTheme,
  type AnsiTheme,
  type ResolvedColorMode,
} from "./ansi.js";
import { normalizeKeypress } from "./input.js";
import { renderApp, renderSpike, type RenderOptions } from "./render.js";

export { parseTuiArgs, resolveEngineOptions };

export const tuiVersion = "0.1.0";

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

  try {
    if (parsed.help) {
      options.stdout.write(helpText());
      return;
    }
    if (parsed.version) {
      options.stdout.write(`${tuiVersion}\n`);
      return;
    }

    const dataExport = hasDataExportAction(parsed);
    if (
      !dataExport &&
      (parsed.history ||
        parsed.resultId !== undefined ||
        parsed.activity ||
        parsed.xp ||
        parsed.weakSpots ||
        parsed.replayResultId !== undefined)
    ) {
      await renderStoredResults(options, parsed);
      return;
    }

    const runtimeConfig = await resolveRuntimeConfig(parsed);
    const config = runtimeConfig.config;
    if (await runDataExportAction(options, parsed)) return;
    if (await runConfigAction(options, parsed, config, runtimeConfig.path)) {
      return;
    }
    if (await runLocalDataAction(options, parsed, config)) return;

    const resultStore = await openResultStoreForConfig(parsed, config);
    try {
      if (parsed.saveCustomTextName !== undefined) {
        await saveCustomText(options, resultStore, parsed, config);
        if (!parsed.selfTest && !isInteractive(options.stdin, options.stdout)) {
          return;
        }
      }

      const engineOptions = await resolveEngineOptions(config, {
        resultStore: resultStore ?? undefined,
      });
      const theme = await resolveTheme(config.theme);

      if (parsed.selfTest) {
        const state = runSelfTest(config, engineOptions);
        const colorMode = selfTestColorMode(config);
        options.stdout.write(
          `${renderSpike(state.engine.getState(), {
            columns: 80,
            rows: 24,
            color: colorMode !== "none",
            colorMode,
            theme,
            screenControls: options.stdout.isTTY === true,
            compact: config.compactMode,
            maxWordRows: config.maxWordRows,
            showCommandHints: config.showCommandHints,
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
        configPath: parsed.noConfig ? null : runtimeConfig.path,
        contentResultStore: resultStore,
        resultTags: parsed.resultTags,
        theme,
        stdin: options.stdin,
        stdout: options.stdout,
      });
    } finally {
      resultStore?.close();
    }
  } catch (error) {
    if (error instanceof CliArgumentError || error instanceof CliRuntimeError) {
      options.stderr.write(`${error.message}\n`);
      process.exitCode = error.exitCode;
      return;
    }
    throw error;
  }
}

function helpText(): string {
  return [
    "monkeytype-tui",
    "",
    "A local terminal typing test for Monkeytype.",
    "",
    "Usage:",
    "  monkeytype-tui              Open the interactive main menu",
    "  monkeytype-tui --time 30    Open the menu configured for a 30 second test",
    "  monkeytype-tui --language english_1k --words 25",
    "  monkeytype-tui --quote-length short",
    "  monkeytype-tui --quote-id 12",
    "  monkeytype-tui --favorite-quotes",
    "  monkeytype-tui --mode custom --custom-text 'one two'",
    "  monkeytype-tui --custom-text-file text.txt",
    "  monkeytype-tui --custom-text-name warmup",
    "  monkeytype-tui --mode zen",
    "  monkeytype-tui --punctuation --numbers",
    "  monkeytype-tui --funbox capitals,rot13",
    "  monkeytype-tui --theme serika_dark --color-mode truecolor",
    "  monkeytype-tui --compact --max-word-rows 3",
    "",
    "Local data:",
    "  monkeytype-tui --show-config",
    "  monkeytype-tui --export-config config.json",
    "  monkeytype-tui --import-config config.json",
    "  monkeytype-tui --history --mode words --language english --tag daily",
    "  monkeytype-tui --history --pb-only --min-wpm 80 --history-limit 50",
    "  monkeytype-tui --result RESULT_ID",
    "  monkeytype-tui --result-tag daily,practice",
    "  monkeytype-tui --export-result RESULT_ID --export-output result.json",
    "  monkeytype-tui --export-history --export-format json --export-output history.json",
    "  monkeytype-tui --export-history --export-format csv --export-output history.csv",
    "  monkeytype-tui --export-stats --export-output stats.json",
    "",
    "Library and practice:",
    "  monkeytype-tui --save-custom-text warmup --custom-text 'one two'",
    "  monkeytype-tui --list-custom-texts",
    "  monkeytype-tui --delete-custom-text warmup",
    "  monkeytype-tui --favorite-quote 12",
    "  monkeytype-tui --unfavorite-quote 12",
    "  monkeytype-tui --practice-missed [RESULT_ID]",
    "  monkeytype-tui --activity | --xp | --weak-spots | --replay RESULT_ID",
    "",
    "Other:",
    "  monkeytype-tui --config config.json",
    "  monkeytype-tui --no-config",
    "  monkeytype-tui --save-config",
    "  monkeytype-tui --self-test  Render a completed non-interactive smoke test",
    "",
    "Notes:",
    "  --tag filters history/exported history; --result-tag tags newly saved interactive results.",
    "  CSV export is only supported by --export-history.",
    "  Data export actions are mutually exclusive and cannot be combined with other action commands.",
    "",
  ].join("\n");
}

async function runInteractive(
  options: SpikeTuiOptions & {
    engineOptions: TypingEngineOptions;
    config: TuiConfig;
    configPath: string | null;
    contentResultStore: ResultStore | null;
    resultTags: string[];
    theme: AnsiTheme;
    stdin: ReadStream;
    stdout: WriteStream;
  },
): Promise<void> {
  const initialConfig = cloneTuiConfig(options.config);
  const dataPaths = resolveTuiDataPaths();
  let resultStore: ResultStore | null = options.contentResultStore;
  let ownsResultStore = false;
  if (resultStore === null) {
    try {
      resultStore = await openResultStore();
      ownsResultStore = true;
    } catch {
      resultStore = null;
    }
  }
  const state = createAppState(options.engineOptions, options.config, {
    resolveEngineOptions: async (config) =>
      await resolveEngineOptions(config, {
        resultStore: resultStore ?? undefined,
      }),
    loadStats: () => loadStatsSnapshot(resultStore, dataPaths.databasePath),
    exportStats: createStatsExporter(resultStore, dataPaths.dataDir),
    historyStore: createHistoryStore(resultStore, dataPaths.dataDir),
    tagStore: createTagStore(resultStore),
    contentStore: createContentStore(resultStore),
    sessionStore: createSessionStore(resultStore),
  });
  let savedResultId: string | null = null;
  const resultSaveQueue = new ResultSaveQueue();
  const render = (): void => {
    options.stdout.write(ansi.hideCursor);
    options.stdout.write(renderApp(state, renderOptions(options, state)));
  };
  const saveCompletedResult = (force = false): void => {
    const snapshot = state.engine.getState();
    if (snapshot.result === null && !resultSaveQueue.hasPending) {
      savedResultId = null;
      return;
    }
    if (resultStore === null) {
      if (state.config.resultSaving && state.resultStatus === null) {
        state.resultStatus = "storage unavailable; result not saved";
        state.persistenceStatus = state.resultStatus;
      }
      return;
    }
    if (
      snapshot.result !== null &&
      savedResultId === null &&
      state.config.resultSaving
    ) {
      resultSaveQueue.enqueue(snapshot.result, {
        terminal: process.env["TERM"] ?? null,
        terminalColumns: options.stdout.columns ?? null,
        terminalRows: options.stdout.rows ?? null,
        practiceWords: practiceWordsFromSnapshot(snapshot),
        tags: mergeTags(state.config.defaultResultTags, options.resultTags),
        eventLog: state.config.replaySaving ? snapshot.eventLog : [],
        sessionId: state.session.active?.id ?? null,
      });
    }
    const attempt = resultSaveQueue.attempt(resultStore, options.now(), force);
    if (attempt.status === "failed") {
      state.resultStatus = `result save failed: ${attempt.error instanceof Error ? attempt.error.message : String(attempt.error)}`;
      state.persistenceStatus = state.resultStatus;
      return;
    }
    if (attempt.status !== "saved") return;
    const saved = attempt.saved;
    const savedCurrentResult = snapshot.result === attempt.result;
    savedResultId = savedCurrentResult ? saved.id : null;
    if (savedCurrentResult) state.savedResult = saved;
    state.resultStatus = savedCurrentResult ? null : state.resultStatus;
    if (!resultSaveQueue.hasPending) state.persistenceStatus = null;
    if (savedCurrentResult && state.config.promptForTagsAfterTest) {
      openSavedResultTagEditor(state);
    }
    const refreshFailures: string[] = [];
    for (const [name, refresh] of [
      [
        "stats",
        (): void => {
          refreshAppStats(state);
          if (state.stats === null) throw new Error("unavailable");
        },
      ],
      ["history", (): void => refreshHistory(state)],
      ["tags", (): void => refreshTags(state)],
      ["sessions", (): void => refreshSessions(state)],
    ] as const) {
      try {
        refresh();
      } catch {
        refreshFailures.push(name);
      }
    }
    if (refreshFailures.length > 0) {
      const status = `result saved; refresh failed: ${refreshFailures.join(", ")}`;
      if (state.screen === "tagEditor") {
        state.tags = { ...state.tags, status };
      } else {
        state.resultStatus = status;
      }
    }
    if (force && resultSaveQueue.hasPending) saveCompletedResult(true);
  };
  const tick = (): void => {
    tickAppState(state, options.now());
    saveCompletedResult();
    render();
  };

  let interval: ReturnType<typeof setInterval> | null = null;
  let handleKeypress:
    | ((sequence: string | undefined, key: readline.Key) => void)
    | null = null;
  let handleResize: (() => void) | null = null;
  let removeSignalHandlers = (): void => undefined;
  let inputQueue: Promise<void> = Promise.resolve();
  let cleanedUp = false;
  let rawEnabled = false;
  let exitSignal: NodeJS.Signals | null = null;

  try {
    readline.emitKeypressEvents(options.stdin);
    options.stdin.setRawMode(true);
    rawEnabled = true;
    options.stdin.resume();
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
        if (handleResize !== null) {
          options.stdout.off("resize", handleResize);
          handleResize = null;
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
      removeSignalHandlers = installSignalHandlers((signal) => {
        exitSignal = signal;
        stop();
        void inputQueue.then(resolve, reject);
      });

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
        inputQueue = inputQueue.then(async () => {
          try {
            if (done) return undefined;
            const event = normalizeKeypress(
              sequence,
              key,
              options.now(),
              state.config.keybindings,
            );
            if (await dispatchTerminalEvent(state, event)) {
              finish();
              return undefined;
            }
            saveCompletedResult();
            render();
            return undefined;
          } catch (error) {
            fail(error);
            return undefined;
          }
        });
        inputQueue = inputQueue.catch((error: unknown) => {
          fail(error);
          return undefined;
        });
      };
      options.stdin.on("keypress", handleKeypress);
      handleResize = (): void => {
        try {
          render();
        } catch (error) {
          fail(error);
        }
      };
      options.stdout.on("resize", handleResize);
    });
  } finally {
    if (interval !== null) clearInterval(interval);
    removeSignalHandlers();
    if (handleKeypress !== null) {
      options.stdin.off("keypress", handleKeypress);
    }
    if (handleResize !== null) {
      options.stdout.off("resize", handleResize);
    }
    saveCompletedResult(true);
    cleanup();
    await saveInteractiveConfig(state.config, initialConfig, options);
  }
  if (exitSignal !== null) {
    process.exitCode = exitSignal === "SIGINT" ? 130 : 143;
  }

  function cleanup(): void {
    if (cleanedUp) return;
    cleanedUp = true;
    if (ownsResultStore) resultStore?.close();
    if (rawEnabled) {
      try {
        options.stdin.setRawMode(false);
      } catch {
        // Best-effort cleanup; still pause and restore cursor below.
      } finally {
        rawEnabled = false;
      }
    }
    try {
      options.stdin.pause();
    } catch {
      // Best-effort cleanup.
    }
    try {
      options.stdout.write(`${ansi.reset}${ansi.showCursor}\n`);
    } catch {
      // Best-effort cleanup.
    }
  }
}

function installSignalHandlers(
  onSignal: (signal: NodeJS.Signals) => void,
): () => void {
  const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
  let removed = false;
  const remove = (): void => {
    if (removed) return;
    removed = true;
    for (const signal of signals) {
      process.off(signal, handleSignal);
    }
  };
  const handleSignal = (signal: NodeJS.Signals): void => {
    remove();
    onSignal(signal);
  };

  for (const signal of signals) {
    process.on(signal, handleSignal);
  }
  return remove;
}

function renderOptions(
  options: SpikeTuiOptions & {
    config: TuiConfig;
    theme: AnsiTheme;
    stdout: WriteStream;
  },
  state: TuiAppState,
): RenderOptions {
  const colorMode = terminalColorMode(state.config, options.stdout);
  return {
    columns: terminalDimension(options.stdout.columns, 80),
    rows: terminalDimension(options.stdout.rows, 24),
    color: colorMode !== "none",
    colorMode,
    theme: options.theme,
    compact: state.config.compactMode,
    maxWordRows: state.config.maxWordRows,
    showCommandHints: state.config.showCommandHints,
    now: options.now(),
  };
}

function terminalDimension(
  value: number | undefined,
  fallback: number,
): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function terminalColorMode(
  config: TuiConfig,
  stdout: WriteStream,
): ResolvedColorMode {
  return resolveColorMode(config.colorMode, {
    color: stdout.hasColors(),
    color256: stdout.hasColors(256),
    colorDepth: stdout.getColorDepth(),
  });
}

async function saveInteractiveConfig(
  config: TuiConfig,
  initialConfig: TuiConfig,
  options: SpikeTuiOptions & { configPath: string | null },
): Promise<void> {
  if (options.configPath === null) return;
  if (JSON.stringify(config) === JSON.stringify(initialConfig)) return;
  try {
    await saveTuiConfig(config, options.configPath);
  } catch (error) {
    options.stderr.write(
      `Could not save config: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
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

type RuntimeConfig = {
  config: TuiConfig;
  path: string;
};

async function resolveRuntimeConfig(
  parsed: ParsedTuiArgs,
): Promise<RuntimeConfig> {
  const loaded = parsed.noConfig
    ? {
        config: cloneTuiConfig(),
        path: resolveConfigPath({ cliPath: parsed.configPath }),
      }
    : await loadTuiConfigOrCliError({ cliPath: parsed.configPath });
  const config = loaded.config;
  const withOverrides = applyCliOverrides(config, parsed.overrides);
  if (parsed.customTextFile !== undefined) {
    withOverrides.customText = await readLimitedTextFile(parsed.customTextFile);
    withOverrides.mode = "custom";
  }
  return {
    config: withOverrides,
    path: loaded.path,
  };
}

function runSelfTest(
  config: TuiConfig,
  engineOptions: TypingEngineOptions,
): TuiAppState {
  const state = createAppState(engineOptions, config);
  const target = graphemes(state.engine.getState().target);
  if (config.mode === "zen") {
    state.engine.insertText("zen mode sample", 0);
    state.engine.finish(12_000);
    return state;
  }
  if (config.mode === "time") {
    state.engine.insertText(target.slice(0, 16).join(""), 0);
    tickAppState(state, config.time * 1000);
    return state;
  }

  state.engine.insertText(target.slice(0, -1).join(""), 0);
  state.engine.insertText(target.at(-1) ?? "", 12_000);
  return state;
}

function selfTestColorMode(config: TuiConfig): ResolvedColorMode {
  if (config.colorMode === "256" || config.colorMode === "truecolor") {
    return config.colorMode;
  }
  return "none";
}

async function resolveTheme(name: string): Promise<AnsiTheme> {
  try {
    return themeFromTerminalTheme(await loadTheme(name));
  } catch (error) {
    if (error instanceof AssetValidationError) {
      throw new CliArgumentError(error.message);
    }
    throw error;
  }
}

async function readLimitedTextFile(filePath: string): Promise<string> {
  let text: string;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error) {
    if (isNotFoundError(error)) {
      throw new CliArgumentError(`Custom text file not found: ${filePath}`);
    }
    throw cliRuntimeError("Could not read custom text file", error);
  }
  if (text.trim().length === 0) {
    throw new CliArgumentError("Custom text file is empty");
  }
  if (graphemes(text).length > 20_000) {
    throw new CliArgumentError("Custom text file is too large");
  }
  return text;
}

function practiceWordsFromSnapshot(snapshot: EngineSnapshot): string[] {
  if (snapshot.config.mode === "zen") return [];
  const targetWords = snapshot.target.trim().split(/\s+/u).filter(Boolean);
  const inputWords = snapshot.input.trim().split(/\s+/u).filter(Boolean);
  const missed: string[] = [];
  for (let index = 0; index < targetWords.length; index++) {
    const targetWord = targetWords[index];
    if (targetWord !== undefined && inputWords[index] !== targetWord) {
      missed.push(targetWord);
    }
  }
  return missed;
}

function isInteractive(
  stdin: NodeJS.ReadStream,
  stdout: NodeJS.WriteStream,
): stdin is ReadStream {
  if (stdin.isTTY === undefined || stdout.isTTY === undefined) return false;
  return stdin.isTTY && stdout.isTTY;
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error["code"] === "ENOENT"
  );
}
