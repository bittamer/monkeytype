import {
  loadLanguage,
  pickQuote,
  quoteLanguageFromLanguage,
} from "@monkeytype/terminal-assets";
import {
  wordsFromText,
  type CoreConfigInput,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import { defaultTuiConfig, type TuiConfig, type TuiMode } from "../config.js";

export type ParsedTuiArgs = {
  help: boolean;
  selfTest: boolean;
  history: boolean;
  historyLimit: number;
  resultId?: string;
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
    selfTest: false,
    history: false,
    historyLimit: 20,
    noConfig: false,
    saveConfig: false,
    overrides: {},
  };

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    const next = argv[index + 1];
    switch (arg) {
      case "--help":
      case "-h":
        parsed.help = true;
        break;
      case "--self-test":
        parsed.selfTest = true;
        break;
      case "--history":
        parsed.history = true;
        break;
      case "--history-limit":
        parsed.history = true;
        parsed.historyLimit = readInteger(arg, next, 1, 500);
        index++;
        break;
      case "--result":
        parsed.resultId = readRequiredValue(arg, next);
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
      case "--mode":
        parsed.overrides.mode = readMode(next);
        index++;
        break;
      case "--language":
        parsed.overrides.language = readRequiredValue(arg, next);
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
      case "--punctuation":
        parsed.overrides.punctuation = true;
        break;
      case "--no-punctuation":
        parsed.overrides.punctuation = false;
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

  return parsed;
}

export function applyCliOverrides(
  config: TuiConfig,
  overrides: Partial<TuiConfig>,
): TuiConfig {
  return { ...config, ...overrides };
}

export async function resolveEngineOptions(
  config: TuiConfig,
): Promise<TypingEngineOptions> {
  const coreConfig = coreConfigFromTui(config);
  if (config.mode === "quote") {
    const language = quoteLanguageFromLanguage(config.language);
    const quote = await pickQuote({
      language,
      lengthGroup: config.quoteLength,
      seed: 0,
    });
    return {
      generated: {
        words: wordsFromText(quote.text),
        source: "quote",
        quoteId: quote.id,
      },
      config: {
        ...coreConfig,
        mode: "quote",
        mode2: quote.id,
        language,
      },
    };
  }

  const language = await loadLanguage(config.language);
  const count =
    config.mode === "time" ? timeWordCount(config.time) : config.words;
  return {
    words: repeatWords(language.words, count),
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
          : config.quoteLength,
    language: config.language,
    punctuation: config.punctuation,
    numbers: config.numbers,
    difficulty: config.difficulty,
    stopOnError: config.stopOnError,
    blindMode: config.blindMode,
    lazyMode: config.lazyMode,
  };
}

function timeWordCount(seconds: number): number {
  return Math.max(200, seconds * 12);
}

function repeatWords(words: string[], count: number): string[] {
  const output: string[] = [];
  for (let index = 0; index < count; index++) {
    output.push(words[index % words.length] ?? defaultTuiConfig.language);
  }
  return output;
}

function readMode(value: string | undefined): TuiMode {
  const mode = readRequiredValue("--mode", value);
  if (mode === "words" || mode === "time" || mode === "quote") return mode;
  throw new CliArgumentError(`Invalid mode: ${mode}`);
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
  if (value === undefined || value.startsWith("-")) {
    throw new CliArgumentError(`${option} requires a value`);
  }
  return value;
}
