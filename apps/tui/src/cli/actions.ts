import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { openResultStore, type ResultStore } from "@monkeytype/local-user-data";
import {
  loadQuotes,
  quoteLanguageFromLanguage,
} from "@monkeytype/terminal-assets";
import {
  loadTuiConfig,
  normalizeStoredConfig,
  saveTuiConfig,
  type TuiConfig,
} from "../config.js";
import { CliArgumentError, type ParsedTuiArgs } from "../modes/options.js";
import { safeFilePart, statsSummaryExport } from "../runtime/local-adapters.js";
import {
  renderActivity,
  renderCustomTexts,
  renderFavoriteQuotes,
  renderHistory,
  renderReplay,
  renderStoredResult,
  renderWeakSpots,
  renderXp,
} from "./reports.js";
import { cliRuntimeError } from "./errors.js";

export type CliActionOptions = {
  stdout: NodeJS.WriteStream;
  now: () => number;
};

export function hasDataExportAction(parsed: ParsedTuiArgs): boolean {
  return (
    parsed.exportHistory ||
    parsed.exportResultId !== undefined ||
    parsed.exportStats
  );
}

export async function renderStoredResults(
  options: CliActionOptions,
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
      options.stdout.write(
        renderStoredResult(store.getResult(parsed.resultId)),
      );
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

export async function runLocalDataAction(
  options: CliActionOptions,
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

export async function runDataExportAction(
  options: CliActionOptions,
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

export async function runConfigAction(
  options: CliActionOptions,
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

export async function openResultStoreOrCliError(): Promise<ResultStore> {
  try {
    return await openResultStore();
  } catch (error) {
    throw cliRuntimeError("Could not open local data store", error);
  }
}

export async function loadTuiConfigOrCliError(
  options: Parameters<typeof loadTuiConfig>[0],
): ReturnType<typeof loadTuiConfig> {
  try {
    return await loadTuiConfig(options);
  } catch (error) {
    throw cliRuntimeError("Could not load config", error);
  }
}

export async function saveCustomText(
  options: CliActionOptions,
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
  const saved = store.saveCustomText({ name, text: config.customText });
  options.stdout.write(`Custom text saved: ${saved.name}\n`);
}

export async function openResultStoreForConfig(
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

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error["code"] === "ENOENT"
  );
}
