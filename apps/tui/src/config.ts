import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { CoreConfig } from "@monkeytype/typing-core";

export type TuiMode = "words" | "time" | "quote";
export type ColorMode = "auto" | "none" | "256" | "truecolor";
export type QuickRestart = "off" | "esc" | "tab" | "enter";

export type TuiConfig = {
  mode: TuiMode;
  time: number;
  words: number;
  quoteLength: 0 | 1 | 2 | 3;
  language: string;
  punctuation: boolean;
  numbers: boolean;
  difficulty: CoreConfig["difficulty"];
  stopOnError: CoreConfig["stopOnError"];
  blindMode: boolean;
  lazyMode: boolean;
  quickRestart: QuickRestart;
  theme: string;
  layout: string;
  colorMode: ColorMode;
  showStatusBar: boolean;
  showCommandHints: boolean;
  confirmQuit: boolean;
  resultSaving: boolean;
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
  language: "english",
  punctuation: false,
  numbers: false,
  difficulty: "normal",
  stopOnError: "off",
  blindMode: false,
  lazyMode: false,
  quickRestart: "tab",
  theme: "serika_dark",
  layout: "default",
  colorMode: "auto",
  showStatusBar: true,
  showCommandHints: true,
  confirmQuit: true,
  resultSaving: true,
};

export function resolveConfigPath(options: ConfigPathOptions = {}): string {
  if (options.cliPath !== undefined) return path.resolve(options.cliPath);
  const env = options.env ?? process.env;
  if (env["MONKEYTYPE_TUI_CONFIG"] !== undefined) {
    return path.resolve(env["MONKEYTYPE_TUI_CONFIG"]);
  }
  const home = options.home ?? homedir();
  if ((options.platform ?? process.platform) === "darwin") {
    return path.join(
      home,
      "Library",
      "Preferences",
      "monkeytype-tui",
      "config.json",
    );
  }
  return path.join(
    env["XDG_CONFIG_HOME"] ?? path.join(home, ".config"),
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
      config: { ...defaultTuiConfig },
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
  } catch (error) {
    const corruptPath = `${configPath}.corrupt.${Date.now()}`;
    await rename(configPath, corruptPath).catch(() => undefined);
    return {
      config: { ...defaultTuiConfig },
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
  if (!isRecord(value)) return { ...defaultTuiConfig };
  if (isRecord(value["config"])) {
    return normalizeTuiConfig(value["config"]);
  }
  return normalizeTuiConfig(value);
}

export function normalizeTuiConfig(value: unknown): TuiConfig {
  if (!isRecord(value)) return { ...defaultTuiConfig };
  return {
    mode: readEnum(
      value["mode"],
      ["words", "time", "quote"],
      defaultTuiConfig.mode,
    ),
    time: readInteger(value["time"], defaultTuiConfig.time, 1, 3600),
    words: readInteger(value["words"], defaultTuiConfig.words, 1, 1000),
    quoteLength: readQuoteLength(
      value["quoteLength"],
      defaultTuiConfig.quoteLength,
    ),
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
    quickRestart: readEnum(
      value["quickRestart"],
      ["off", "esc", "tab", "enter"],
      defaultTuiConfig.quickRestart,
    ),
    theme: readString(value["theme"], defaultTuiConfig.theme),
    layout: readString(value["layout"], defaultTuiConfig.layout),
    colorMode: readEnum(
      value["colorMode"],
      ["auto", "none", "256", "truecolor"],
      defaultTuiConfig.colorMode,
    ),
    showStatusBar: readBoolean(
      value["showStatusBar"],
      defaultTuiConfig.showStatusBar,
    ),
    showCommandHints: readBoolean(
      value["showCommandHints"],
      defaultTuiConfig.showCommandHints,
    ),
    confirmQuit: readBoolean(
      value["confirmQuit"],
      defaultTuiConfig.confirmQuit,
    ),
    resultSaving: readBoolean(
      value["resultSaving"],
      defaultTuiConfig.resultSaving,
    ),
  };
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

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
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
