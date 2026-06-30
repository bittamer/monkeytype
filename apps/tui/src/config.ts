import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { CoreConfig } from "@monkeytype/typing-core";
import { normalizeTagList } from "./tag-list.js";

export type TuiMode = "words" | "time" | "quote" | "custom" | "zen";
export type ColorMode = "auto" | "none" | "256" | "truecolor";
export type TuiKeybindings = {
  help: string;
  settings: string;
  commandPalette: string;
};

export type TuiConfig = {
  mode: TuiMode;
  time: number;
  words: number;
  quoteLength: 0 | 1 | 2 | 3;
  quoteId: number | null;
  favoriteQuotesOnly: boolean;
  customText: string | null;
  customTextName: string | null;
  practiceMissed: boolean;
  practiceResultId: string | null;
  language: string;
  punctuation: boolean;
  numbers: boolean;
  difficulty: CoreConfig["difficulty"];
  stopOnError: CoreConfig["stopOnError"];
  blindMode: boolean;
  lazyMode: boolean;
  funboxes: string[];
  theme: string;
  colorMode: ColorMode;
  compactMode: boolean;
  maxWordRows: number;
  showCommandHints: boolean;
  resultSaving: boolean;
  replaySaving: boolean;
  defaultResultTags: string[];
  promptForTagsAfterTest: boolean;
  keybindings: TuiKeybindings;
};

export type StoredTuiConfig = {
  app: "monkeytype-tui";
  schemaVersion: 1;
  updatedAt: string;
  config: TuiConfig;
};

export type ConfigPathOptions = {
  cliPath?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  home?: string;
};

export type LoadConfigResult = {
  config: TuiConfig;
  path: string;
  loaded: boolean;
  corruptPath: string | null;
};

export const defaultTuiConfig: TuiConfig = {
  mode: "words",
  time: 30,
  words: 50,
  quoteLength: 1,
  quoteId: null,
  favoriteQuotesOnly: false,
  customText: null,
  customTextName: null,
  practiceMissed: false,
  practiceResultId: null,
  language: "english",
  punctuation: false,
  numbers: false,
  difficulty: "normal",
  stopOnError: "off",
  blindMode: false,
  lazyMode: false,
  funboxes: [],
  theme: "serika_dark",
  colorMode: "auto",
  compactMode: false,
  maxWordRows: 5,
  showCommandHints: true,
  resultSaving: true,
  replaySaving: true,
  defaultResultTags: [],
  promptForTagsAfterTest: false,
  keybindings: {
    help: "f1",
    settings: "f2",
    commandPalette: "ctrl+k",
  },
};

export function cloneTuiConfig(
  config: TuiConfig = defaultTuiConfig,
): TuiConfig {
  return {
    ...config,
    funboxes: [...config.funboxes],
    defaultResultTags: [...config.defaultResultTags],
    keybindings: { ...config.keybindings },
  };
}

export function resolveConfigPath(options: ConfigPathOptions = {}): string {
  const platform = options.platform ?? process.platform;
  const paths = platform === "win32" ? path.win32 : path;
  if (options.cliPath !== undefined) return paths.resolve(options.cliPath);
  const env = options.env ?? process.env;
  if (env["MONKEYTYPE_TUI_CONFIG"] !== undefined) {
    return paths.resolve(env["MONKEYTYPE_TUI_CONFIG"]);
  }
  const home = options.home ?? homedir();
  if (platform === "win32") {
    return paths.join(
      env["APPDATA"] ?? paths.join(home, "AppData", "Roaming"),
      "monkeytype-tui",
      "config.json",
    );
  }
  if (platform === "darwin") {
    return paths.join(
      home,
      "Library",
      "Preferences",
      "monkeytype-tui",
      "config.json",
    );
  }
  return paths.join(
    env["XDG_CONFIG_HOME"] ?? paths.join(home, ".config"),
    "monkeytype-tui",
    "config.json",
  );
}

export async function loadTuiConfig(
  options: ConfigPathOptions = {},
): Promise<LoadConfigResult> {
  const configPath = resolveConfigPath(options);
  let raw: string;
  try {
    raw = await readFile(configPath, "utf8");
  } catch (error) {
    if (!isNotFoundError(error)) throw error;
    return {
      config: cloneTuiConfig(),
      path: configPath,
      loaded: false,
      corruptPath: null,
    };
  }

  try {
    return {
      config: normalizeStoredConfig(JSON.parse(raw)),
      path: configPath,
      loaded: true,
      corruptPath: null,
    };
  } catch {
    const corruptPath = `${configPath}.corrupt.${Date.now()}`;
    await rename(configPath, corruptPath).catch(() => undefined);
    return {
      config: cloneTuiConfig(),
      path: configPath,
      loaded: false,
      corruptPath,
    };
  }
}

export async function saveTuiConfig(
  config: TuiConfig,
  configPath: string,
): Promise<void> {
  const stored: StoredTuiConfig = {
    app: "monkeytype-tui",
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    config: normalizeTuiConfig(config),
  };
  await mkdir(path.dirname(configPath), { recursive: true });
  const tempPath = `${configPath}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tempPath, `${JSON.stringify(stored, null, 2)}\n`, {
    mode: 0o600,
  });
  await rename(tempPath, configPath);
}

export function normalizeStoredConfig(value: unknown): TuiConfig {
  if (!isRecord(value)) return cloneTuiConfig();
  if (isRecord(value["config"])) {
    return normalizeTuiConfig(value["config"]);
  }
  return normalizeTuiConfig(value);
}

export function normalizeTuiConfig(value: unknown): TuiConfig {
  if (!isRecord(value)) return cloneTuiConfig();
  return {
    mode: readEnum(
      value["mode"],
      ["words", "time", "quote", "custom", "zen"],
      defaultTuiConfig.mode,
    ),
    time: readInteger(value["time"], defaultTuiConfig.time, 1, 3600),
    words: readInteger(value["words"], defaultTuiConfig.words, 1, 1000),
    quoteLength: readQuoteLength(
      value["quoteLength"],
      defaultTuiConfig.quoteLength,
    ),
    quoteId: readNullableInteger(value["quoteId"], 0, Number.MAX_SAFE_INTEGER),
    favoriteQuotesOnly: readBoolean(
      value["favoriteQuotesOnly"],
      defaultTuiConfig.favoriteQuotesOnly,
    ),
    customText: readNullableString(value["customText"]),
    customTextName: readNullableString(value["customTextName"]),
    practiceMissed: readBoolean(
      value["practiceMissed"],
      defaultTuiConfig.practiceMissed,
    ),
    practiceResultId: readNullableString(value["practiceResultId"]),
    language: readString(value["language"], defaultTuiConfig.language),
    punctuation: readBoolean(
      value["punctuation"],
      defaultTuiConfig.punctuation,
    ),
    numbers: readBoolean(value["numbers"], defaultTuiConfig.numbers),
    difficulty: readEnum(
      value["difficulty"],
      ["normal", "expert", "master"],
      defaultTuiConfig.difficulty,
    ),
    stopOnError: readEnum(
      value["stopOnError"],
      ["off", "word", "letter"],
      defaultTuiConfig.stopOnError,
    ),
    blindMode: readBoolean(value["blindMode"], defaultTuiConfig.blindMode),
    lazyMode: readBoolean(value["lazyMode"], defaultTuiConfig.lazyMode),
    funboxes: readStringList(value["funboxes"]),
    theme: readString(value["theme"], defaultTuiConfig.theme),
    colorMode: readEnum(
      value["colorMode"],
      ["auto", "none", "256", "truecolor"],
      defaultTuiConfig.colorMode,
    ),
    compactMode: readBoolean(
      value["compactMode"],
      defaultTuiConfig.compactMode,
    ),
    maxWordRows: readInteger(
      value["maxWordRows"],
      defaultTuiConfig.maxWordRows,
      1,
      20,
    ),
    showCommandHints: readBoolean(
      value["showCommandHints"],
      defaultTuiConfig.showCommandHints,
    ),
    resultSaving: readBoolean(
      value["resultSaving"],
      defaultTuiConfig.resultSaving,
    ),
    replaySaving: readBoolean(
      value["replaySaving"],
      defaultTuiConfig.replaySaving,
    ),
    defaultResultTags: readTagList(value["defaultResultTags"]),
    promptForTagsAfterTest: readBoolean(
      value["promptForTagsAfterTest"],
      defaultTuiConfig.promptForTagsAfterTest,
    ),
    keybindings: readKeybindings(value["keybindings"]),
  };
}

function readKeybindings(value: unknown): TuiKeybindings {
  if (!isRecord(value)) return { ...defaultTuiConfig.keybindings };
  return {
    help: readKeybinding(value["help"], defaultTuiConfig.keybindings.help),
    settings: readKeybinding(
      value["settings"],
      defaultTuiConfig.keybindings.settings,
    ),
    commandPalette: readKeybinding(
      value["commandPalette"],
      defaultTuiConfig.keybindings.commandPalette,
    ),
  };
}

function readKeybinding(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase();
  return /^(ctrl\+[a-z]|f(?:[1-9]|1[0-2]))$/u.test(normalized)
    ? normalized
    : fallback;
}

function readQuoteLength(
  value: unknown,
  fallback: 0 | 1 | 2 | 3,
): 0 | 1 | 2 | 3 {
  const parsed = readInteger(value, fallback, 0, 3);
  return parsed as 0 | 1 | 2 | 3;
}

function readInteger(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return fallback;
  return Math.min(Math.max(value, min), max);
}

function readNullableInteger(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return Math.min(Math.max(value, min), max);
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ].slice(0, 20);
}

function readTagList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return normalizeTagList(
    value.filter((item): item is string => typeof item === "string"),
  );
}

function readNullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function readEnum<const T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" && allowed.includes(value as T)
    ? (value as T)
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error["code"] === "ENOENT"
  );
}
