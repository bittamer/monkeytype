import {
  TypingEngine,
  type CoreConfigInput,
  type EngineSnapshot,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import {
  cloneTuiConfig,
  defaultTuiConfig,
  type TuiConfig,
  type TuiMode,
} from "../config.js";
import type { TerminalInputEvent } from "../spike/input.js";

export type TuiScreen =
  | "test"
  | "result"
  | "settings"
  | "help"
  | "commandPalette";

export type TuiAppState = {
  engine: TypingEngine;
  engineOptions: TypingEngineOptions;
  config: TuiConfig;
  screen: TuiScreen;
  previousScreen: TuiScreen;
};

export function createAppState(
  engineOptions: TypingEngineOptions,
  config: TuiConfig = defaultTuiConfig,
): TuiAppState {
  return {
    engine: new TypingEngine(engineOptions),
    engineOptions,
    config: cloneTuiConfig(config),
    screen: "test",
    previousScreen: "test",
  };
}

export function dispatchTerminalEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (state.screen === "result") {
    return dispatchResultEvent(state, event);
  }
  if (state.screen === "settings") {
    return dispatchSettingsEvent(state, event);
  }
  if (state.screen === "help") {
    return dispatchHelpEvent(state, event);
  }
  if (state.screen === "commandPalette") {
    return dispatchCommandPaletteEvent(state, event);
  }

  switch (event.type) {
    case "insert":
      state.engine.insertText(event.text, event.now);
      break;
    case "deleteBackward":
      if (event.granularity === "word") {
        state.engine.deleteBackwardWord(event.now);
      } else {
        state.engine.deleteBackward(event.now);
      }
      break;
    case "restart":
      restartAppState(state, event.now);
      break;
    case "openHelp":
      openOverlay(state, "help");
      break;
    case "openSettings":
      openOverlay(state, "settings");
      break;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      break;
    case "submit":
      state.engine.finish(event.now);
      break;
    case "quit":
      return true;
    case "noop":
      break;
    default:
      break;
  }

  syncScreen(state);
  return false;
}

export function tickAppState(state: TuiAppState, now: number): void {
  state.engine.tick(now);
  syncScreen(state);
}

export function restartAppState(state: TuiAppState, now: number): void {
  const snapshot = state.engine.getState();
  const config = coreConfigFromTui(state.config, snapshot.config);
  state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  state.engine.restart(state.engineOptions, now);
  state.screen = "test";
}

function dispatchResultEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "restart":
    case "submit":
      restartAppState(state, event.now);
      return false;
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "quit":
      return true;
    default:
      return false;
  }
}

function dispatchHelpEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "quit":
    case "submit":
      closeOverlay(state);
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    default:
      return false;
  }
}

function dispatchSettingsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type === "quit" || event.type === "submit") {
    closeOverlay(state);
    return false;
  }
  if (event.type === "openHelp") {
    openOverlay(state, "help");
    return false;
  }
  if (event.type === "openCommandPalette") {
    openOverlay(state, "commandPalette");
    return false;
  }
  if (event.type !== "insert") return false;

  applySettingsKey(state, event.text, event.now);
  return false;
}

function dispatchCommandPaletteEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type === "quit" || event.type === "submit") {
    closeOverlay(state);
    return false;
  }
  if (event.type === "openHelp") {
    openOverlay(state, "help");
    return false;
  }
  if (event.type !== "insert") return false;

  applyPaletteCommand(state, event.text, event.now);
  return false;
}

function syncScreen(state: TuiAppState): void {
  if (
    state.screen !== "settings" &&
    state.screen !== "help" &&
    state.screen !== "commandPalette" &&
    state.engine.getState().status === "complete"
  ) {
    state.screen = "result";
  }
}

function openOverlay(state: TuiAppState, screen: TuiScreen): void {
  state.previousScreen =
    state.screen === screen || isOverlay(state.screen)
      ? state.previousScreen
      : state.screen;
  state.screen = screen;
}

function closeOverlay(state: TuiAppState): void {
  state.screen =
    state.previousScreen === "settings" ||
    state.previousScreen === "help" ||
    state.previousScreen === "commandPalette"
      ? "test"
      : state.previousScreen;
}

function applySettingsKey(state: TuiAppState, text: string, now: number): void {
  switch (text.toLowerCase()) {
    case "w":
      setMode(state, "words", now);
      break;
    case "t":
      setMode(state, "time", now);
      break;
    case "q":
      setMode(state, "quote", now);
      break;
    case "p":
      state.config.punctuation = !state.config.punctuation;
      restartWithConfig(state, now);
      break;
    case "n":
      state.config.numbers = !state.config.numbers;
      restartWithConfig(state, now);
      break;
    case "d":
      state.config.difficulty = nextValue(state.config.difficulty, [
        "normal",
        "expert",
        "master",
      ]);
      restartWithConfig(state, now);
      break;
    case "s":
      state.config.stopOnError = nextValue(state.config.stopOnError, [
        "off",
        "word",
        "letter",
      ]);
      restartWithConfig(state, now);
      break;
    case "r":
      state.config.resultSaving = !state.config.resultSaving;
      break;
    case "c":
      state.config.compactMode = !state.config.compactMode;
      break;
    case "+":
      adjustLimit(state, 1, now);
      break;
    case "-":
      adjustLimit(state, -1, now);
      break;
    default:
      break;
  }
}

function applyPaletteCommand(
  state: TuiAppState,
  text: string,
  now: number,
): void {
  switch (text) {
    case "1":
      state.config.punctuation = !state.config.punctuation;
      restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "2":
      state.config.numbers = !state.config.numbers;
      restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "3":
      state.config.mode = "words";
      state.config.words = 25;
      restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "4":
      state.config.mode = "time";
      state.config.time = 30;
      restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "5":
      restartAppState(state, now);
      closeOverlay(state);
      break;
    case "6":
      openOverlay(state, "settings");
      break;
    case "7":
      openOverlay(state, "help");
      break;
    default:
      break;
  }
}

function setMode(state: TuiAppState, mode: TuiMode, now: number): void {
  state.config.mode = mode;
  restartWithConfig(state, now);
}

function adjustLimit(state: TuiAppState, delta: number, now: number): void {
  if (state.config.mode === "time") {
    state.config.time = clamp(state.config.time + delta * 5, 1, 3600);
  } else {
    state.config.words = clamp(state.config.words + delta * 5, 1, 1000);
  }
  restartWithConfig(state, now);
}

function restartWithConfig(state: TuiAppState, now: number): void {
  const snapshot = state.engine.getState();
  const config = coreConfigFromTui(state.config, snapshot.config);
  state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  state.engine.restart(state.engineOptions, now);
  state.screen = state.screen === "result" ? "test" : state.screen;
}

function restartOptionsFromSnapshot(
  snapshot: EngineSnapshot,
  config: CoreConfigInput,
): TypingEngineOptions {
  if (config.mode === "words" || config.mode === "time") {
    return { words: wordsForRestart(snapshot.words, config), config };
  }
  return { generated: snapshot.generated, config };
}

function wordsForRestart(
  words: readonly string[],
  config: CoreConfigInput,
): string[] {
  const source = words.length > 0 ? words : ["the", "quick", "brown", "fox"];
  const count =
    config.mode === "time"
      ? Math.max(source.length, (config.mode2 ?? 30) * 12, 200)
      : Math.max(config.mode2 ?? source.length, 1);
  const output: string[] = [];
  for (let index = 0; index < count; index++) {
    const word = source[index % source.length];
    if (word !== undefined) output.push(word);
  }
  return output;
}

function coreConfigFromTui(
  config: TuiConfig,
  fallback: CoreConfigInput,
): CoreConfigInput {
  return {
    ...fallback,
    mode: config.mode,
    mode2:
      config.mode === "time"
        ? config.time
        : config.mode === "words"
          ? config.words
          : fallback.mode2,
    language: config.language,
    punctuation: config.punctuation,
    numbers: config.numbers,
    difficulty: config.difficulty,
    stopOnError: config.stopOnError,
    blindMode: config.blindMode,
    lazyMode: config.lazyMode,
    funboxes: config.funboxes,
  };
}

function nextValue<const T>(current: T, values: readonly T[]): T {
  const index = values.indexOf(current);
  return values[(index + 1) % values.length] as T;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function isOverlay(screen: TuiScreen): boolean {
  return (
    screen === "settings" || screen === "help" || screen === "commandPalette"
  );
}
