import type { ColorMode, TuiConfig, TuiMode } from "./config.js";
import { terminalFunboxes } from "./modes/funbox.js";

export type SettingsTab = "test" | "appearance" | "saving" | "tags" | "keys";

export type SettingsItemKind =
  | "cycle"
  | "toggle"
  | "number"
  | "action"
  | "readonly";

export type SettingsItemId =
  | "mode"
  | "words"
  | "time"
  | "quoteLength"
  | "language"
  | "punctuation"
  | "numbers"
  | "difficulty"
  | "stopOnError"
  | "blindMode"
  | "lazyMode"
  | "funbox"
  | "theme"
  | "colorMode"
  | "compactMode"
  | "maxWordRows"
  | "showCommandHints"
  | "resultSaving"
  | "replaySaving"
  | "dataPath"
  | "defaultResultTags"
  | "promptForTagsAfterTest"
  | "openTags"
  | "helpKey"
  | "settingsKey"
  | "commandPaletteKey";

export type SettingsItem = {
  id: SettingsItemId;
  label: string;
  value: string;
  kind: SettingsItemKind;
  hint: string;
};

export const SETTINGS_TABS: readonly SettingsTab[] = [
  "test",
  "appearance",
  "saving",
  "tags",
  "keys",
];

export const SETTINGS_MODE_VALUES: readonly TuiMode[] = [
  "words",
  "time",
  "quote",
  "zen",
];

export const SETTINGS_COLOR_MODE_VALUES: readonly ColorMode[] = [
  "auto",
  "none",
  "256",
  "truecolor",
];

export const SETTINGS_LANGUAGE_VALUES = ["english", "english_1k"] as const;
export const SETTINGS_THEME_VALUES = ["serika_dark", "9009"] as const;

export function settingsItems(
  config: TuiConfig,
  tab: SettingsTab,
  options: { storagePath?: string | null } = {},
): SettingsItem[] {
  switch (tab) {
    case "test":
      return [
        cycle("mode", "Mode", config.mode),
        number("words", "Words", String(config.words)),
        number("time", "Time", `${config.time}s`),
        cycle(
          "quoteLength",
          "Quote length",
          quoteLengthName(config.quoteLength),
        ),
        cycle("language", "Language", config.language),
        toggle("punctuation", "Punctuation", config.punctuation),
        toggle("numbers", "Numbers", config.numbers),
        cycle("difficulty", "Difficulty", config.difficulty),
        cycle("stopOnError", "Stop on error", config.stopOnError),
        toggle("blindMode", "Blind mode", config.blindMode),
        toggle("lazyMode", "Lazy mode", config.lazyMode),
        cycle("funbox", "Funbox", funboxName(config.funboxes)),
      ];
    case "appearance":
      return [
        cycle("theme", "Theme", config.theme),
        cycle("colorMode", "Color mode", config.colorMode),
        toggle("compactMode", "Compact mode", config.compactMode),
        number("maxWordRows", "Max word rows", String(config.maxWordRows)),
        toggle("showCommandHints", "Command hints", config.showCommandHints),
      ];
    case "saving":
      return [
        toggle("resultSaving", "Save results", config.resultSaving),
        toggle("replaySaving", "Save replays", config.replaySaving),
        readonly("dataPath", "Data path", options.storagePath ?? "unavailable"),
      ];
    case "tags":
      return [
        action(
          "defaultResultTags",
          "Default tags",
          config.defaultResultTags.join(", ") || "none",
          "enter edit",
        ),
        toggle(
          "promptForTagsAfterTest",
          "Prompt after test",
          config.promptForTagsAfterTest,
        ),
        action("openTags", "Open tag manager", "tags screen", "enter open"),
      ];
    case "keys":
      return [
        readonly("helpKey", "Help", config.keybindings.help),
        readonly("settingsKey", "Settings", config.keybindings.settings),
        readonly(
          "commandPaletteKey",
          "Command palette",
          config.keybindings.commandPalette,
        ),
      ];
  }
}

export function nextSettingsTab(tab: SettingsTab, delta: number): SettingsTab {
  const current = SETTINGS_TABS.indexOf(tab);
  const next =
    (current + delta + SETTINGS_TABS.length * Math.ceil(Math.abs(delta) + 1)) %
    SETTINGS_TABS.length;
  return SETTINGS_TABS[next] ?? "test";
}

export function settingsTabForKey(key: string): SettingsTab | null {
  const index = Number.parseInt(key, 10) - 1;
  if (!Number.isInteger(index)) return null;
  return SETTINGS_TABS[index] ?? null;
}

export function settingsTabLabel(tab: SettingsTab): string {
  switch (tab) {
    case "test":
      return "test";
    case "appearance":
      return "appearance";
    case "saving":
      return "saving";
    case "tags":
      return "tags";
    case "keys":
      return "keys";
  }
}

export function quoteLengthName(value: TuiConfig["quoteLength"]): string {
  switch (value) {
    case 0:
      return "short";
    case 1:
      return "medium";
    case 2:
      return "long";
    case 3:
      return "thicc";
  }
}

export function onOff(value: boolean): string {
  return value ? "on" : "off";
}

export function funboxName(funboxes: readonly string[]): string {
  return funboxes.length > 0 ? funboxes.join(", ") : "none";
}

export function nextFunboxes(
  funboxes: readonly string[],
  delta: number,
): string[] {
  if (funboxes.length !== 1) {
    return delta >= 0 ? [terminalFunboxes[0] as string] : [];
  }
  const current = terminalFunboxes.indexOf(funboxes[0] as never);
  if (current === -1) return [];
  const next = current + delta;
  if (next < 0 || next >= terminalFunboxes.length) return [];
  return [terminalFunboxes[next] as string];
}

function cycle(id: SettingsItemId, label: string, value: string): SettingsItem {
  return { id, label, value, kind: "cycle", hint: "enter cycle" };
}

function toggle(
  id: SettingsItemId,
  label: string,
  value: boolean,
): SettingsItem {
  return {
    id,
    label,
    value: onOff(value),
    kind: "toggle",
    hint: "enter toggle",
  };
}

function number(
  id: SettingsItemId,
  label: string,
  value: string,
): SettingsItem {
  return { id, label, value, kind: "number", hint: "+/- adjust" };
}

function action(
  id: SettingsItemId,
  label: string,
  value: string,
  hint: string,
): SettingsItem {
  return { id, label, value, kind: "action", hint };
}

function readonly(
  id: SettingsItemId,
  label: string,
  value: string,
): SettingsItem {
  return { id, label, value, kind: "readonly", hint: "read only" };
}
