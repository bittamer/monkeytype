import {
  AssetValidationError,
  loadQuotes,
  loadLanguage,
  pickQuote,
  quoteLanguageFromLanguage,
  type QuoteAsset,
} from "@monkeytype/terminal-assets";
import type {
  ResultExportFormat,
  ResultStore,
} from "@monkeytype/local-user-data";
import {
  wordsFromText,
  type CoreConfigInput,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import {
  defaultTuiConfig,
  type ColorMode,
  type TuiConfig,
  type TuiMode,
} from "../config.js";
import { parseTagListInput } from "../tag-list.js";
import {
  applyTerminalFunboxes,
  normalizeTerminalFunboxes,
  parseTerminalFunboxes,
} from "./funbox.js";

export type ParsedTuiArgs = {
  help: boolean;
  version: boolean;
  selfTest: boolean;
  history: boolean;
  historyLimit: number;
  resultId?: string;
  historyTags: string[];
  pbOnly: boolean;
  minWpm?: number;
  resultTags: string[];
  activity: boolean;
  xp: boolean;
  weakSpots: boolean;
  replayResultId?: string;
  exportHistory: boolean;
  exportResultId?: string;
  exportStats: boolean;
  exportFormat: ResultExportFormat;
  exportOutputPath?: string;
  listCustomTexts: boolean;
  deleteCustomTextName?: string;
  customTextFile?: string;
  saveCustomTextName?: string;
  exportConfigPath?: string;
  importConfigPath?: string;
  showConfig: boolean;
  favoriteQuoteId?: number;
  unfavoriteQuoteId?: number;
  favoriteQuotes: boolean;
  configPath?: string;
  noConfig: boolean;
  saveConfig: boolean;
  overrides: Partial<TuiConfig>;
};

export class CliArgumentError extends Error {
  public readonly exitCode = 2;

  public constructor(message: string) {
    super(message);
    this.name = "CliArgumentError";
  }
}

export function parseTuiArgs(argv: string[]): ParsedTuiArgs {
  const parsed: ParsedTuiArgs = {
    help: false,
    version: false,
    selfTest: false,
    history: false,
    historyLimit: 20,
    historyTags: [],
    pbOnly: false,
    resultTags: [],
    activity: false,
    xp: false,
    weakSpots: false,
    exportHistory: false,
    exportStats: false,
    exportFormat: "json",
    listCustomTexts: false,
    favoriteQuotes: false,
    showConfig: false,
    noConfig: false,
    saveConfig: false,
    overrides: {},
  };
  let explicitHistory = false;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    const next = argv[index + 1];
    switch (arg) {
      case "--help":
      case "-h":
        parsed.help = true;
        break;
      case "--version":
      case "-v":
        parsed.version = true;
        break;
      case "--self-test":
        parsed.selfTest = true;
        break;
      case "--history":
        parsed.history = true;
        explicitHistory = true;
        break;
      case "--history-limit":
        parsed.history = true;
        explicitHistory = true;
        parsed.historyLimit = readInteger(arg, next, 1, 500);
        index++;
        break;
      case "--result":
        parsed.resultId = readRequiredValue(arg, next);
        index++;
        break;
      case "--tag":
        parsed.historyTags.push(...readTags(readRequiredValue(arg, next)));
        parsed.history = true;
        index++;
        break;
      case "--result-tag":
        parsed.resultTags.push(...readTags(readRequiredValue(arg, next)));
        index++;
        break;
      case "--pb-only":
        parsed.pbOnly = true;
        parsed.history = true;
        break;
      case "--min-wpm":
        parsed.minWpm = readInteger(arg, next, 0, Number.MAX_SAFE_INTEGER);
        parsed.history = true;
        index++;
        break;
      case "--activity":
        parsed.activity = true;
        break;
      case "--xp":
        parsed.xp = true;
        break;
      case "--weak-spots":
        parsed.weakSpots = true;
        break;
      case "--replay":
        parsed.replayResultId = readRequiredValue(arg, next);
        index++;
        break;
      case "--export-history":
        parsed.exportHistory = true;
        break;
      case "--export-result":
        parsed.exportResultId = readRequiredValue(arg, next);
        index++;
        break;
      case "--export-stats":
        parsed.exportStats = true;
        break;
      case "--export-format":
        parsed.exportFormat = readExportFormat(next);
        index++;
        break;
      case "--export-output":
        parsed.exportOutputPath = readRequiredValue(arg, next);
        index++;
        break;
      case "--list-custom-texts":
        parsed.listCustomTexts = true;
        break;
      case "--delete-custom-text":
        parsed.deleteCustomTextName = readRequiredValue(arg, next);
        index++;
        break;
      case "--config":
        parsed.configPath = readRequiredValue(arg, next);
        index++;
        break;
      case "--no-config":
        parsed.noConfig = true;
        break;
      case "--save-config":
        parsed.saveConfig = true;
        break;
      case "--export-config":
        parsed.exportConfigPath = readRequiredValue(arg, next);
        index++;
        break;
      case "--import-config":
        parsed.importConfigPath = readRequiredValue(arg, next);
        index++;
        break;
      case "--show-config":
        parsed.showConfig = true;
        break;
      case "--mode":
        parsed.overrides.mode = readMode(next);
        index++;
        break;
      case "--custom-text":
        parsed.overrides.customText = readRequiredValue(arg, next);
        parsed.overrides.mode = "custom";
        index++;
        break;
      case "--custom-text-file":
        parsed.customTextFile = readRequiredValue(arg, next);
        parsed.overrides.mode = "custom";
        index++;
        break;
      case "--custom-text-name":
        parsed.overrides.customTextName = readRequiredValue(arg, next);
        parsed.overrides.mode = "custom";
        index++;
        break;
      case "--save-custom-text":
        parsed.saveCustomTextName = readRequiredValue(arg, next);
        index++;
        break;
      case "--practice-missed":
        parsed.overrides.practiceMissed = true;
        parsed.overrides.mode = "custom";
        if (next !== undefined && !next.startsWith("-")) {
          parsed.overrides.practiceResultId = next;
          index++;
        }
        break;
      case "--language":
        parsed.overrides.language = readRequiredValue(arg, next);
        index++;
        break;
      case "--theme":
        parsed.overrides.theme = readRequiredValue(arg, next);
        index++;
        break;
      case "--color-mode":
        parsed.overrides.colorMode = readColorMode(next);
        index++;
        break;
      case "--compact":
        parsed.overrides.compactMode = true;
        break;
      case "--no-compact":
        parsed.overrides.compactMode = false;
        break;
      case "--max-word-rows":
        parsed.overrides.maxWordRows = readInteger(arg, next, 1, 20);
        index++;
        break;
      case "--words":
        parsed.overrides.words = readInteger(arg, next, 1, 1000);
        parsed.overrides.mode = "words";
        index++;
        break;
      case "--time":
        parsed.overrides.time = readInteger(arg, next, 1, 3600);
        parsed.overrides.mode = "time";
        index++;
        break;
      case "--quote-length":
        parsed.overrides.quoteLength = readQuoteLength(next);
        parsed.overrides.mode = "quote";
        index++;
        break;
      case "--quote-id":
        parsed.overrides.quoteId = readInteger(
          arg,
          next,
          0,
          Number.MAX_SAFE_INTEGER,
        );
        parsed.overrides.mode = "quote";
        index++;
        break;
      case "--favorite-quote":
        parsed.favoriteQuoteId = readInteger(
          arg,
          next,
          0,
          Number.MAX_SAFE_INTEGER,
        );
        index++;
        break;
      case "--unfavorite-quote":
        parsed.unfavoriteQuoteId = readInteger(
          arg,
          next,
          0,
          Number.MAX_SAFE_INTEGER,
        );
        index++;
        break;
      case "--favorite-quotes":
        parsed.favoriteQuotes = true;
        parsed.overrides.favoriteQuotesOnly = true;
        break;
      case "--punctuation":
        parsed.overrides.punctuation = true;
        break;
      case "--no-punctuation":
        parsed.overrides.punctuation = false;
        break;
      case "--funbox":
        parsed.overrides.funboxes = readFunboxes(readRequiredValue(arg, next));
        index++;
        break;
      case "--no-funbox":
        parsed.overrides.funboxes = [];
        break;
      case "--numbers":
        parsed.overrides.numbers = true;
        break;
      case "--no-numbers":
        parsed.overrides.numbers = false;
        break;
      default:
        throw new CliArgumentError(`Unknown option: ${arg ?? ""}`);
    }
  }

  if (parsed.noConfig && parsed.saveConfig) {
    throw new CliArgumentError("--no-config cannot be used with --save-config");
  }
  if (parsed.noConfig && parsed.importConfigPath !== undefined) {
    throw new CliArgumentError(
      "--no-config cannot be used with --import-config",
    );
  }
  const configActions = [
    parsed.exportConfigPath !== undefined,
    parsed.importConfigPath !== undefined,
    parsed.showConfig,
    parsed.saveConfig,
  ].filter(Boolean).length;
  if (configActions > 1) {
    throw new CliArgumentError("Only one config action can be used");
  }
  const storedResultActions = [
    explicitHistory || (parsed.history && !parsed.exportHistory),
    parsed.resultId !== undefined,
    parsed.activity,
    parsed.xp,
    parsed.weakSpots,
    parsed.replayResultId !== undefined,
  ].filter(Boolean).length;
  if (storedResultActions > 1) {
    throw new CliArgumentError("Only one result view action can be used");
  }
  const exportActions = [
    parsed.exportHistory,
    parsed.exportResultId !== undefined,
    parsed.exportStats,
  ].filter(Boolean).length;
  if (exportActions > 1) {
    throw new CliArgumentError("Only one data export action can be used");
  }
  if (exportActions > 0 && hasNonExportAction(parsed, explicitHistory)) {
    throw new CliArgumentError(
      "Data export actions cannot be combined with other actions",
    );
  }
  if (
    exportActions === 0 &&
    (parsed.exportOutputPath !== undefined || parsed.exportFormat !== "json")
  ) {
    throw new CliArgumentError(
      "--export-format and --export-output require a data export action",
    );
  }

  return parsed;
}

function hasNonExportAction(
  parsed: ParsedTuiArgs,
  explicitHistory: boolean,
): boolean {
  return (
    explicitHistory ||
    parsed.resultId !== undefined ||
    parsed.activity ||
    parsed.xp ||
    parsed.weakSpots ||
    parsed.replayResultId !== undefined ||
    parsed.listCustomTexts ||
    parsed.deleteCustomTextName !== undefined ||
    parsed.saveCustomTextName !== undefined ||
    parsed.favoriteQuoteId !== undefined ||
    parsed.unfavoriteQuoteId !== undefined ||
    parsed.favoriteQuotes ||
    parsed.exportConfigPath !== undefined ||
    parsed.importConfigPath !== undefined ||
    parsed.showConfig ||
    parsed.saveConfig
  );
}

export function applyCliOverrides(
  config: TuiConfig,
  overrides: Partial<TuiConfig>,
): TuiConfig {
  return { ...config, ...overrides };
}

export async function resolveEngineOptions(
  config: TuiConfig,
  context: { resultStore?: ResultStore; seed?: number } = {},
): Promise<TypingEngineOptions> {
  const coreConfig = coreConfigFromTui(config);
  const funboxes = normalizeTerminalFunboxes(config.funboxes);
  const seed = context.seed ?? randomSeed();
  if (config.mode === "quote") {
    const language = quoteLanguageFromLanguage(config.language);
    const quote =
      config.quoteId !== null
        ? await quoteById(language, config.quoteId)
        : config.favoriteQuotesOnly
          ? await favoriteQuote(language, config, context.resultStore, seed)
          : await pickQuoteOrThrow(language, config.quoteLength, seed);
    const generated = applyTerminalFunboxes({
      words: wordsFromText(quote.text),
      targetText: quote.text,
      funboxes,
    });
    return {
      generated: {
        words: generated.words,
        source: "quote",
        quoteId: quote.id,
        targetText: generated.targetText,
      },
      config: {
        ...coreConfig,
        mode: "quote",
        mode2: quote.id,
        language,
      },
    };
  }

  if (config.mode === "custom") {
    const custom = await resolveCustomText(config, context.resultStore);
    const generated = applyTerminalFunboxes({
      words: wordsFromText(custom.text),
      targetText: custom.text,
      funboxes,
    });
    const targetText = generated.targetText ?? custom.text;
    return {
      generated: {
        words: generated.words,
        targetText,
        source: custom.source,
      },
      config: {
        ...coreConfig,
        mode: "custom",
        mode2: wordsFromText(targetText).length,
      },
    };
  }

  if (config.mode === "zen") {
    return {
      generated: {
        words: [],
        targetText: "",
        source: "zen",
      },
      config: {
        ...coreConfig,
        mode: "zen",
        mode2: 0,
      },
    };
  }

  const language = await loadLanguageOrThrow(config.language);
  const count =
    config.mode === "time" ? timeWordCount(config.time) : config.words;
  const generated = applyTerminalFunboxes({
    words: repeatWords(language.words, count, seed),
    funboxes,
  });
  return {
    words: generated.words,
    generated:
      generated.targetText === undefined
        ? undefined
        : {
            words: generated.words,
            targetText: generated.targetText,
            source: "static",
          },
    config: {
      ...coreConfig,
      mode: config.mode,
      mode2: config.mode === "time" ? config.time : config.words,
      language: language.name,
    },
  };
}

function coreConfigFromTui(config: TuiConfig): CoreConfigInput {
  return {
    mode: config.mode,
    mode2:
      config.mode === "time"
        ? config.time
        : config.mode === "words"
          ? config.words
          : config.mode === "quote"
            ? (config.quoteId ?? config.quoteLength)
            : 0,
    language: config.language,
    punctuation: config.punctuation,
    numbers: config.numbers,
    difficulty: config.difficulty,
    stopOnError: config.stopOnError,
    blindMode: config.blindMode,
    lazyMode: config.lazyMode,
    funboxes: normalizeTerminalFunboxes(config.funboxes),
  };
}

function timeWordCount(seconds: number): number {
  return Math.max(200, seconds * 12);
}

function repeatWords(words: string[], count: number, seed: number): string[] {
  if (seed === 0) return repeatWordsInOrder(words, count);
  const source = words.length > 0 ? words : [defaultTuiConfig.language];
  const random = seededRandom(seed);
  const output: string[] = [];
  while (output.length < count) {
    for (const word of shuffled(source, random)) {
      output.push(word);
      if (output.length >= count) break;
    }
  }
  return output;
}

function repeatWordsInOrder(words: string[], count: number): string[] {
  const source = words.length > 0 ? words : [defaultTuiConfig.language];
  const output: string[] = [];
  for (let index = 0; index < count; index++) {
    output.push(source[index % source.length] ?? defaultTuiConfig.language);
  }
  return output;
}

function shuffled(words: readonly string[], random: () => number): string[] {
  const output = [...words];
  for (let index = output.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = output[index] as string;
    output[index] = output[swapIndex] as string;
    output[swapIndex] = current;
  }
  return output;
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

function readMode(value: string | undefined): TuiMode {
  const mode = readRequiredValue("--mode", value);
  if (
    mode === "words" ||
    mode === "time" ||
    mode === "quote" ||
    mode === "custom" ||
    mode === "zen"
  ) {
    return mode;
  }
  throw new CliArgumentError(`Invalid mode: ${mode}`);
}

function readColorMode(value: string | undefined): ColorMode {
  const colorMode = readRequiredValue("--color-mode", value);
  if (
    colorMode === "auto" ||
    colorMode === "none" ||
    colorMode === "256" ||
    colorMode === "truecolor"
  ) {
    return colorMode;
  }
  throw new CliArgumentError(`Invalid color mode: ${colorMode}`);
}

function readExportFormat(value: string | undefined): ResultExportFormat {
  const format = readRequiredValue("--export-format", value);
  if (format === "json" || format === "csv") return format;
  throw new CliArgumentError(`Invalid export format: ${format}`);
}

function readTags(value: string): string[] {
  return parseTagListInput(value);
}

function readFunboxes(value: string): string[] {
  try {
    return parseTerminalFunboxes(value);
  } catch (error) {
    throw new CliArgumentError(
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function quoteById(
  language: string,
  quoteId: number,
): Promise<QuoteAsset> {
  const quotes = await loadQuotesOrThrow(language);
  const quote = quotes.quotes.find((candidate) => candidate.id === quoteId);
  if (quote === undefined) {
    throw new CliArgumentError(`Quote ${quoteId} not found for ${language}`);
  }
  return quote;
}

async function favoriteQuote(
  language: string,
  config: TuiConfig,
  store: ResultStore | undefined,
  seed: number,
): Promise<QuoteAsset> {
  if (store === undefined) {
    throw new CliArgumentError("Favorite quote selection needs local storage");
  }
  const favorites = store.listFavoriteQuotes(language);
  if (favorites.length === 0) {
    throw new CliArgumentError(`No favorite quotes for ${language}`);
  }
  const quotes = await loadQuotesOrThrow(language);
  const group = quotes.groups[config.quoteLength] ?? quotes.groups[0];
  const ids = new Set(favorites.map((favorite) => favorite.quoteId));
  const candidates = quotes.quotes.filter(
    (candidate) =>
      ids.has(candidate.id) &&
      group !== undefined &&
      candidate.length >= group[0] &&
      candidate.length <= group[1],
  );
  if (candidates.length === 0) {
    throw new CliArgumentError(
      `No favorite quotes for ${language} length ${config.quoteLength}`,
    );
  }
  return candidates[Math.abs(seed) % candidates.length] as QuoteAsset;
}

async function pickQuoteOrThrow(
  language: string,
  lengthGroup: number,
  seed: number,
): Promise<QuoteAsset> {
  try {
    return await pickQuote({
      language,
      lengthGroup,
      seed,
    });
  } catch (error) {
    throw assetLoadError(`Unknown quote language: ${language}`, error);
  }
}

async function loadQuotesOrThrow(language: string): Promise<{
  language: string;
  groups: [number, number][];
  quotes: QuoteAsset[];
}> {
  try {
    return await loadQuotes(language);
  } catch (error) {
    throw assetLoadError(`Unknown quote language: ${language}`, error);
  }
}

async function loadLanguageOrThrow(
  language: string,
): Promise<Awaited<ReturnType<typeof loadLanguage>>> {
  try {
    return await loadLanguage(language);
  } catch (error) {
    throw assetLoadError(`Unknown language: ${language}`, error);
  }
}

function assetLoadError(message: string, error: unknown): CliArgumentError {
  if (error instanceof CliArgumentError) return error;
  if (error instanceof AssetValidationError) {
    return new CliArgumentError(error.message);
  }
  if (isNotFoundError(error)) return new CliArgumentError(message);
  return new CliArgumentError(
    error instanceof Error ? error.message : String(error),
  );
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

async function resolveCustomText(
  config: TuiConfig,
  store: ResultStore | undefined,
): Promise<{ text: string; source: "custom" | "practice" }> {
  if (config.practiceMissed) {
    if (store === undefined) {
      throw new CliArgumentError("Missed-word practice needs local storage");
    }
    const words = store.getPracticeWords(config.practiceResultId ?? undefined);
    if (words.length === 0) {
      throw new CliArgumentError("No missed words available for practice");
    }
    return { text: words.join(" "), source: "practice" };
  }

  if (config.customTextName !== null) {
    if (store === undefined) {
      throw new CliArgumentError("Saved custom text needs local storage");
    }
    const saved = store.getCustomText(config.customTextName);
    if (saved === null) {
      throw new CliArgumentError(
        `Custom text not found: ${config.customTextName}`,
      );
    }
    return { text: saved.text, source: "custom" };
  }

  if (config.customText !== null) {
    const text = config.customText.trim();
    if (text.length === 0) throw new CliArgumentError("Custom text is empty");
    return { text, source: "custom" };
  }

  throw new CliArgumentError("Custom mode needs custom text");
}

function readQuoteLength(value: string | undefined): 0 | 1 | 2 | 3 {
  const raw = readRequiredValue("--quote-length", value);
  const named: Record<string, 0 | 1 | 2 | 3> = {
    short: 0,
    medium: 1,
    long: 2,
    thicc: 3,
  };
  if (named[raw] !== undefined) return named[raw];
  const parsed = readInteger("--quote-length", raw, 0, 3);
  return parsed as 0 | 1 | 2 | 3;
}

function readInteger(
  option: string,
  value: string | undefined,
  min: number,
  max: number,
): number {
  const raw = readRequiredValue(option, value);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || String(parsed) !== raw) {
    throw new CliArgumentError(`${option} must be an integer`);
  }
  if (parsed < min || parsed > max) {
    throw new CliArgumentError(`${option} must be between ${min} and ${max}`);
  }
  return parsed;
}

function readRequiredValue(option: string, value: string | undefined): string {
  if (value === undefined || isOptionToken(value)) {
    throw new CliArgumentError(`${option} requires a value`);
  }
  return value;
}

function isOptionToken(value: string): boolean {
  return knownOptionTokens.has(value);
}

const knownOptionTokens = new Set([
  "--help",
  "-h",
  "--version",
  "-v",
  "--self-test",
  "--history",
  "--history-limit",
  "--result",
  "--tag",
  "--result-tag",
  "--pb-only",
  "--min-wpm",
  "--activity",
  "--xp",
  "--weak-spots",
  "--replay",
  "--export-history",
  "--export-result",
  "--export-stats",
  "--export-format",
  "--export-output",
  "--list-custom-texts",
  "--delete-custom-text",
  "--config",
  "--no-config",
  "--save-config",
  "--export-config",
  "--import-config",
  "--show-config",
  "--mode",
  "--custom-text",
  "--custom-text-file",
  "--custom-text-name",
  "--save-custom-text",
  "--practice-missed",
  "--language",
  "--theme",
  "--color-mode",
  "--compact",
  "--no-compact",
  "--max-word-rows",
  "--words",
  "--time",
  "--quote-length",
  "--quote-id",
  "--favorite-quote",
  "--unfavorite-quote",
  "--favorite-quotes",
  "--punctuation",
  "--no-punctuation",
  "--funbox",
  "--no-funbox",
  "--numbers",
  "--no-numbers",
]);
