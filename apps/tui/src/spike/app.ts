import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import {
  AssetValidationError,
  loadTheme,
  loadQuotes,
  quoteLanguageFromLanguage,
  type QuoteAsset,
} from "@monkeytype/terminal-assets";
import {
  openResultStore,
  resolveTuiDataPaths,
  type ResultStore,
  type SavedResult,
  type SavedCustomText,
  type FavoriteQuote,
} from "@monkeytype/local-user-data";
import {
  graphemes,
  type EngineSnapshot,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import type { ReadStream, WriteStream } from "node:tty";
import {
  cloneTuiConfig,
  loadTuiConfig,
  normalizeStoredConfig,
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
  type TuiContentStore,
  type TuiFavoriteQuoteSummary,
  type TuiHistoryStore,
  type TuiSessionStore,
  type TuiStatsExporter,
  type TuiTagStore,
  type TuiStatsSnapshot,
} from "../state/app-state.js";
import { replayEventAt, replayLine } from "../replay.js";
import { normalizeTagList } from "../tag-list.js";
import { renderResultChart } from "../screens/result-chart.js";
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

class CliRuntimeError extends Error {
  public readonly exitCode = 1;

  public constructor(message: string) {
    super(message);
    this.name = "CliRuntimeError";
  }
}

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

function hasDataExportAction(parsed: ParsedTuiArgs): boolean {
  return (
    parsed.exportHistory ||
    parsed.exportResultId !== undefined ||
    parsed.exportStats
  );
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
  let resultSavingDisabled = false;
  const render = (): void => {
    options.stdout.write(ansi.hideCursor);
    options.stdout.write(renderApp(state, renderOptions(options, state)));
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
      resultSavingDisabled ||
      !state.config.resultSaving
    ) {
      return;
    }
    try {
      const saved = resultStore.saveResult(snapshot.result, {
        terminal: process.env["TERM"] ?? null,
        terminalColumns: options.stdout.columns ?? null,
        terminalRows: options.stdout.rows ?? null,
        practiceWords: practiceWordsFromSnapshot(snapshot),
        tags: mergeTags(state.config.defaultResultTags, options.resultTags),
        eventLog: state.config.replaySaving ? snapshot.eventLog : [],
        sessionId: state.session.active?.id ?? null,
      });
      savedResultId = saved.id;
      state.savedResult = saved;
      state.resultStatus = null;
      refreshAppStats(state);
      refreshHistory(state);
      refreshTags(state);
      refreshSessions(state);
      if (state.config.promptForTagsAfterTest) {
        openSavedResultTagEditor(state);
      }
    } catch {
      resultSavingDisabled = true;
    }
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
      removeSignalHandlers = installSignalHandlers(cleanup, stop);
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
    cleanup();
    await saveInteractiveConfig(state.config, initialConfig, options);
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
  cleanup: () => void,
  stop: () => void,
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
    stop();
    cleanup();
    remove();
    process.kill(process.pid, signal);
  };

  for (const signal of signals) {
    process.on(signal, handleSignal);
  }
  return remove;
}

function loadStatsSnapshot(
  store: ResultStore | null,
  storagePath: string,
): TuiStatsSnapshot | null {
  if (store === null) return null;
  try {
    return {
      local: store.getLocalStats(),
      aggregate: store.getAggregateStats(),
      recentResults: store.listResults({ limit: 4 }),
      historyResults: store.listStatsResults(),
      personalBests: store.listPersonalBests(),
      activityDays: store.listActivityDays(84),
      weakWords: store.getWeakWords(10),
      wpmHistory: store.listWpmHistory(),
      wpmDistribution: store.getWpmDistribution({}, 10),
      tagSummaries: store.getTagSummaries(),
      storagePath,
    };
  } catch {
    return null;
  }
}

function createHistoryStore(
  store: ResultStore | null,
  dataDir: string,
): TuiHistoryStore | undefined {
  if (store === null) return undefined;
  return {
    search: (options) => ({
      results: store.searchResults(options),
      totalCount: store.countResults(options),
    }),
    getResult: (id) => store.getResult(id),
    deleteResult: (id) => store.deleteResult(id),
    getReplayEvents: (id) => store.getReplayEvents(id),
    getPracticeWords: (id) => store.getPracticeWords(id),
    exportResult: async (id) => {
      const result = store.getResult(id);
      if (result === null) return { ok: false, error: "result not found" };
      const body = `${JSON.stringify(result, null, 2)}\n`;
      const exportsDir = path.join(dataDir, "exports");
      const exportPath = path.join(
        exportsDir,
        `result-${safeFilePart(id)}.json`,
      );
      try {
        await mkdir(exportsDir, { recursive: true });
        await writeFile(exportPath, body, "utf8");
      } catch (error) {
        return {
          ok: false,
          error: `export failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
      return { ok: true, path: exportPath, bytes: Buffer.byteLength(body) };
    },
    exportResults: async (filter, format = "json") => {
      const body = store.exportResults(filter, format);
      const exportsDir = path.join(dataDir, "exports");
      const exportPath = path.join(
        exportsDir,
        `history-${safeFilePart(new Date().toISOString())}.${format}`,
      );
      try {
        await mkdir(exportsDir, { recursive: true });
        await writeFile(exportPath, body, "utf8");
      } catch (error) {
        return {
          ok: false,
          error: `export failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
      return { ok: true, path: exportPath, bytes: Buffer.byteLength(body) };
    },
  };
}

function createStatsExporter(
  store: ResultStore | null,
  dataDir: string,
): TuiStatsExporter | undefined {
  if (store === null) return undefined;
  return async () => {
    const body = `${JSON.stringify(statsSummaryExport(store), null, 2)}\n`;
    const exportsDir = path.join(dataDir, "exports");
    const exportPath = path.join(
      exportsDir,
      `stats-${safeFilePart(new Date().toISOString())}.json`,
    );
    try {
      await mkdir(exportsDir, { recursive: true });
      await writeFile(exportPath, body, "utf8");
    } catch (error) {
      return {
        ok: false,
        error: `export failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    return { ok: true, path: exportPath, bytes: Buffer.byteLength(body) };
  };
}

function statsSummaryExport(store: ResultStore): Record<string, unknown> {
  return {
    app: "monkeytype-tui",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    local: store.getLocalStats(),
    aggregate: store.getAggregateStats(),
    personalBests: store.listPersonalBests(),
    activityDays: store.listActivityDays(366),
    weakWords: store.getWeakWords(50),
    wpmHistory: store.listWpmHistory(),
    wpmDistribution: store.getWpmDistribution({}, 10),
    tagSummaries: store.getTagSummaries(),
  };
}

function createTagStore(store: ResultStore | null): TuiTagStore | undefined {
  if (store === null) return undefined;
  return {
    listSummaries: () => store.getTagSummaries(),
    getResult: (id) => store.getResult(id),
    setResultTags: (id, tags) => store.setResultTags(id, tags),
    renameTag: (oldName, newName) => store.renameTag(oldName, newName),
    deleteTag: (name) => store.deleteTag(name),
  };
}

function createContentStore(
  store: ResultStore | null,
): TuiContentStore | undefined {
  if (store === null) return undefined;
  return {
    listCustomTexts: (limit) => store.listCustomTexts(limit),
    saveCustomText: (input) => store.saveCustomText(input),
    getCustomText: (idOrName) => store.getCustomText(idOrName),
    deleteCustomText: (idOrName) => store.deleteCustomText(idOrName),
    listFavoriteQuotes: async (language) =>
      await favoriteQuoteSummaries(store, language),
    favoriteQuote: (language, quoteId) =>
      store.favoriteQuote(language, quoteId),
    unfavoriteQuote: (language, quoteId) =>
      store.unfavoriteQuote(language, quoteId),
    isFavoriteQuote: (language, quoteId) =>
      store.isFavoriteQuote(language, quoteId),
  };
}

async function favoriteQuoteSummaries(
  store: ResultStore,
  language?: string,
): Promise<TuiFavoriteQuoteSummary[]> {
  const favorites = store.listFavoriteQuotes(language);
  const quoteAssets = new Map<string, QuoteAsset[] | null>();
  await Promise.all(
    [...new Set(favorites.map((favorite) => favorite.language))].map(
      async (favoriteLanguage) => {
        try {
          quoteAssets.set(
            favoriteLanguage,
            (await loadQuotes(favoriteLanguage)).quotes,
          );
        } catch {
          quoteAssets.set(favoriteLanguage, null);
        }
      },
    ),
  );
  return favorites.map((favorite) => {
    const quotes = quoteAssets.get(favorite.language) ?? null;
    const quote =
      quotes?.find((candidate) => candidate.id === favorite.quoteId) ?? null;
    return {
      ...favorite,
      source: quote?.source ?? null,
      length: quote?.length ?? null,
      preview: quote?.text ?? null,
      missing: quote === null,
    };
  });
}

function createSessionStore(
  store: ResultStore | null,
): TuiSessionStore | undefined {
  if (store === null) return undefined;
  return {
    getActive: () => store.getActiveSession(),
    list: () => store.listSessions(20),
    create: (input) => store.createSession(input),
    complete: (id) => store.completeSession(id),
    getSummary: (id) => store.getSessionSummary(id),
  };
}

function mergeTags(...groups: string[][]): string[] {
  return normalizeTagList(groups.flat());
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/gu, "_").slice(0, 80);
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

async function renderStoredResults(
  options: SpikeTuiOptions,
  parsed: ParsedTuiArgs,
): Promise<void> {
  const store = await openResultStoreOrCliError();
  try {
    if (parsed.activity) {
      options.stdout.write(renderActivity(store));
      return;
    }
    if (parsed.xp) {
      options.stdout.write(renderXp(store));
      return;
    }
    if (parsed.weakSpots) {
      options.stdout.write(renderWeakSpots(store));
      return;
    }
    if (parsed.replayResultId !== undefined) {
      options.stdout.write(renderReplay(store, parsed.replayResultId));
      return;
    }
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
          tags: parsed.historyTags,
          pbOnly: parsed.pbOnly,
          minWpm: parsed.minWpm,
        }),
      ),
    );
  } finally {
    store.close();
  }
}

async function runLocalDataAction(
  options: SpikeTuiOptions,
  parsed: ParsedTuiArgs,
  config: TuiConfig,
): Promise<boolean> {
  if (
    !parsed.listCustomTexts &&
    parsed.deleteCustomTextName === undefined &&
    parsed.favoriteQuoteId === undefined &&
    parsed.unfavoriteQuoteId === undefined &&
    !(
      parsed.favoriteQuotes &&
      !parsed.selfTest &&
      parsed.overrides.mode !== "quote"
    )
  ) {
    return false;
  }

  const store = await openResultStoreOrCliError();
  try {
    if (parsed.listCustomTexts) {
      options.stdout.write(renderCustomTexts(store.listCustomTexts()));
      return true;
    }
    if (parsed.deleteCustomTextName !== undefined) {
      const deleted = store.deleteCustomText(parsed.deleteCustomTextName);
      options.stdout.write(
        deleted ? "Custom text deleted.\n" : "Custom text not found.\n",
      );
      return true;
    }
    if (parsed.favoriteQuoteId !== undefined) {
      await assertQuoteExists(config.language, parsed.favoriteQuoteId);
      const favorite = store.favoriteQuote(
        quoteLanguageFromLanguage(config.language),
        parsed.favoriteQuoteId,
      );
      options.stdout.write(
        `Favorite quote saved: ${favorite.language} ${favorite.quoteId}\n`,
      );
      return true;
    }
    if (parsed.unfavoriteQuoteId !== undefined) {
      store.unfavoriteQuote(
        quoteLanguageFromLanguage(config.language),
        parsed.unfavoriteQuoteId,
      );
      options.stdout.write("Favorite quote removed.\n");
      return true;
    }
    if (parsed.favoriteQuotes) {
      options.stdout.write(await renderFavoriteQuotes(store, config.language));
      return true;
    }
  } finally {
    store.close();
  }

  return false;
}

async function runDataExportAction(
  options: SpikeTuiOptions,
  parsed: ParsedTuiArgs,
): Promise<boolean> {
  if (
    !parsed.exportHistory &&
    parsed.exportResultId === undefined &&
    !parsed.exportStats
  ) {
    return false;
  }

  if (
    parsed.exportFormat !== "json" &&
    (parsed.exportResultId !== undefined || parsed.exportStats)
  ) {
    throw new CliArgumentError(
      "Only history export supports --export-format csv",
    );
  }

  const store = await openResultStoreOrCliError();
  try {
    if (parsed.exportHistory) {
      const body = store.exportResults(
        historyFilterFromArgs(parsed),
        parsed.exportFormat,
      );
      const exportPath = await writeCliExport(
        parsed.exportOutputPath,
        `history-${safeFilePart(new Date(options.now()).toISOString())}.${parsed.exportFormat}`,
        body,
      );
      options.stdout.write(`History exported: ${exportPath}\n`);
      return true;
    }

    if (parsed.exportResultId !== undefined) {
      const result = store.getResult(parsed.exportResultId);
      if (result === null) {
        throw new CliArgumentError(
          `Result not found: ${parsed.exportResultId}`,
        );
      }
      const body = `${JSON.stringify(result, null, 2)}\n`;
      const exportPath = await writeCliExport(
        parsed.exportOutputPath,
        `result-${safeFilePart(parsed.exportResultId)}.json`,
        body,
      );
      options.stdout.write(`Result exported: ${exportPath}\n`);
      return true;
    }

    const body = `${JSON.stringify(statsSummaryExport(store), null, 2)}\n`;
    const exportPath = await writeCliExport(
      parsed.exportOutputPath,
      `stats-${safeFilePart(new Date(options.now()).toISOString())}.json`,
      body,
    );
    options.stdout.write(`Stats exported: ${exportPath}\n`);
    return true;
  } finally {
    store.close();
  }
}

function historyFilterFromArgs(
  parsed: ParsedTuiArgs,
): Parameters<ResultStore["exportResults"]>[0] {
  return {
    mode: parsed.overrides.mode,
    language: parsed.overrides.language,
    tags: parsed.historyTags,
    pbOnly: parsed.pbOnly,
    minWpm: parsed.minWpm,
  };
}

async function writeCliExport(
  requestedPath: string | undefined,
  defaultName: string,
  body: string,
): Promise<string> {
  const exportPath = path.resolve(requestedPath ?? defaultName);
  try {
    await mkdir(path.dirname(exportPath), { recursive: true });
    await writeFile(exportPath, body, "utf8");
  } catch (error) {
    throw cliRuntimeError("Could not write export", error);
  }
  return exportPath;
}

async function runConfigAction(
  options: SpikeTuiOptions,
  parsed: ParsedTuiArgs,
  config: TuiConfig,
  configPath: string,
): Promise<boolean> {
  if (parsed.importConfigPath !== undefined) {
    const imported = await readImportConfig(parsed.importConfigPath);
    const loaded = await loadTuiConfigOrCliError({
      cliPath: parsed.configPath,
    });
    await saveTuiConfigOrCliError(imported, loaded.path);
    options.stdout.write(`Config imported: ${loaded.path}\n`);
    return true;
  }

  if (parsed.saveConfig) {
    await saveTuiConfigOrCliError(config, configPath);
  }

  if (parsed.exportConfigPath !== undefined) {
    await saveTuiConfigOrCliError(config, parsed.exportConfigPath);
    options.stdout.write(`Config exported: ${parsed.exportConfigPath}\n`);
    return true;
  }

  if (parsed.showConfig) {
    options.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
    return true;
  }

  if (parsed.saveConfig && !parsed.selfTest) {
    options.stdout.write(`Config saved: ${configPath}\n`);
    return true;
  }

  return false;
}

async function openResultStoreOrCliError(): Promise<ResultStore> {
  try {
    return await openResultStore();
  } catch (error) {
    throw cliRuntimeError("Could not open local data store", error);
  }
}

async function loadTuiConfigOrCliError(
  options: Parameters<typeof loadTuiConfig>[0],
): ReturnType<typeof loadTuiConfig> {
  try {
    return await loadTuiConfig(options);
  } catch (error) {
    throw cliRuntimeError("Could not load config", error);
  }
}

async function saveTuiConfigOrCliError(
  config: TuiConfig,
  configPath: string,
): Promise<void> {
  try {
    await saveTuiConfig(config, configPath);
  } catch (error) {
    throw cliRuntimeError("Could not save config", error);
  }
}

function cliRuntimeError(message: string, error: unknown): CliRuntimeError {
  return new CliRuntimeError(`${message}: ${errorMessage(error)}`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function saveCustomText(
  options: SpikeTuiOptions,
  store: ResultStore | null,
  parsed: ParsedTuiArgs,
  config: TuiConfig,
): Promise<void> {
  if (store === null) {
    throw new CliArgumentError("Local storage is unavailable");
  }
  if (config.customText === null) {
    throw new CliArgumentError(
      "--save-custom-text needs --custom-text or --custom-text-file",
    );
  }
  const name = parsed.saveCustomTextName as string;
  if (name.trim().length === 0) {
    throw new CliArgumentError("Custom text name is required");
  }
  if (config.customText.trim().length === 0) {
    throw new CliArgumentError("Custom text is required");
  }
  const saved = store.saveCustomText({
    name,
    text: config.customText,
  });
  options.stdout.write(`Custom text saved: ${saved.name}\n`);
}

async function openResultStoreForConfig(
  parsed: ParsedTuiArgs,
  config: TuiConfig,
): Promise<ResultStore | null> {
  if (
    parsed.saveCustomTextName === undefined &&
    config.customTextName === null &&
    !config.practiceMissed &&
    !config.favoriteQuotesOnly
  ) {
    return null;
  }
  return await openResultStoreOrCliError();
}

function renderHistory(results: SavedResult[]): string {
  if (results.length === 0) return "No local results.\n";
  return [
    "Monkeytype TUI History",
    "",
    ...results.map(
      (saved) =>
        `${saved.id}  ${saved.createdAt}  ${saved.result.mode} ${saved.result.mode2}  ${saved.result.language}  ${saved.result.wpm.toFixed(2)} wpm  ${saved.result.accuracy.toFixed(2)}%  ${saved.xp} xp${saved.result.funboxes.length > 0 ? `  funbox:${saved.result.funboxes.join("+")}` : ""}${saved.isPb ? "  PB" : ""}${saved.tags.length > 0 ? `  #${saved.tags.join(" #")}` : ""}`,
    ),
    "",
  ].join("\n");
}

function renderStoredResult(saved: SavedResult | null): string {
  if (saved === null) return "Result not found.\n";
  const result = saved.result;
  const chart = renderResultChart(result.chartData, {
    columns: saved.terminalColumns ?? 80,
    color: false,
  });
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
    `xp ${saved.xp}`,
    `tags ${saved.tags.length > 0 ? saved.tags.join(", ") : "none"}`,
    `funbox ${result.funboxes.length > 0 ? result.funboxes.join(", ") : "none"}`,
    `terminal ${saved.terminal ?? "unknown"} ${saved.terminalColumns ?? "?"}x${saved.terminalRows ?? "?"}`,
    "",
    chart,
    "",
  ].join("\n");
}

function renderActivity(store: ResultStore): string {
  const stats = store.getLocalStats();
  const days = store.listActivityDays(30);
  return [
    "Monkeytype TUI Activity",
    "",
    `tests ${stats.totalTests}  xp ${stats.totalXp}  active days ${stats.activeDays}`,
    `streak ${stats.currentStreak}  best ${stats.bestStreak}  last ${stats.lastActivityDay ?? "none"}`,
    "",
    ...days.map(
      (day) =>
        `${day.day}  ${day.testCount} tests  ${day.seconds.toFixed(0)}s  ${day.xp} xp`,
    ),
    "",
  ].join("\n");
}

function renderXp(store: ResultStore): string {
  const stats = store.getLocalStats();
  const events = store.listXpEvents(20);
  return [
    "Monkeytype TUI XP",
    "",
    `total ${stats.totalXp}  streak ${stats.currentStreak}/${stats.bestStreak}`,
    "",
    ...events.map(
      (event) =>
        `${event.createdAt}  ${event.resultId}  ${event.xp} xp  ${event.reason}`,
    ),
    "",
  ].join("\n");
}

function renderWeakSpots(store: ResultStore): string {
  const weak = store.getWeakWords(20);
  if (weak.length === 0) return "No weak spots yet.\n";
  return [
    "Monkeytype TUI Weak Spots",
    "",
    ...weak.map((word) => `${word.word}  ${word.misses}`),
    "",
  ].join("\n");
}

function renderReplay(store: ResultStore, resultId: string): string {
  if (store.getResult(resultId) === null) return "Result not found.\n";
  const events = store.getReplayEvents(resultId);
  if (events.length === 0) return "No replay events.\n";
  const baseAt = replayEventAt(events[0]);
  return [
    "Monkeytype TUI Replay",
    "",
    ...events.slice(0, 80).map((event) => replayLine(event, baseAt)),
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

async function readImportConfig(filePath: string): Promise<TuiConfig> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new CliArgumentError("Config import file is not valid JSON");
    }
    if (isNotFoundError(error)) {
      throw new CliArgumentError(`Config import file not found: ${filePath}`);
    }
    throw cliRuntimeError("Could not read config import file", error);
  }
  return normalizeStoredConfig(parsed);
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

function renderCustomTexts(texts: SavedCustomText[]): string {
  if (texts.length === 0) return "No saved custom texts.\n";
  return [
    "Monkeytype TUI Custom Texts",
    "",
    ...texts.map(
      (text) =>
        `${text.name}  ${wordCount(text.text)} words  ${graphemes(text.text).length} chars  updated ${text.updatedAt}`,
    ),
    "",
  ].join("\n");
}

async function renderFavoriteQuotes(
  store: ResultStore,
  language: string,
): Promise<string> {
  const normalizedLanguage = quoteLanguageFromLanguage(language);
  const favorites = store.listFavoriteQuotes(normalizedLanguage);
  if (favorites.length === 0) return "No favorite quotes.\n";
  const quotes = await loadQuotes(normalizedLanguage);
  const lines = favorites.map((favorite) => {
    const quote = quotes.quotes.find(
      (candidate) => candidate.id === favorite.quoteId,
    );
    return renderFavoriteQuote(favorite, quote);
  });
  return ["Monkeytype TUI Favorite Quotes", "", ...lines, ""].join("\n");
}

function renderFavoriteQuote(
  favorite: FavoriteQuote,
  quote: QuoteAsset | undefined,
): string {
  if (quote === undefined) {
    return `${favorite.language} ${favorite.quoteId}  missing asset`;
  }
  return `${favorite.language} ${quote.id}  ${quote.length} chars  ${quote.source}`;
}

async function assertQuoteExists(
  language: string,
  quoteId: number,
): Promise<void> {
  const normalizedLanguage = quoteLanguageFromLanguage(language);
  const quotes = await loadQuotes(normalizedLanguage);
  if (!quotes.quotes.some((quote) => quote.id === quoteId)) {
    throw new CliArgumentError(
      `Quote ${quoteId} not found for ${normalizedLanguage}`,
    );
  }
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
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
