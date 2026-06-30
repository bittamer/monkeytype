import {
  TypingEngine,
  type CoreConfigInput,
  type EngineSnapshot,
  type TypingResult,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import type {
  ActivityDay,
  LocalStats,
  PersonalBest,
  SavedResult,
  WeakWord,
  WpmHistoryPoint,
} from "@monkeytype/local-user-data";
import {
  cloneTuiConfig,
  defaultTuiConfig,
  type TuiConfig,
  type TuiMode,
} from "../config.js";
import type { TerminalInputEvent } from "../spike/input.js";
import {
  moveListCursor,
  popNavigationEntry,
  pushNavigationEntry,
  type ListNavigationState,
  type NavigationEntry,
} from "./navigation.js";

export type TuiScreen =
  | "dashboard"
  | "menu"
  | "test"
  | "result"
  | "stats"
  | "settings"
  | "help"
  | "commandPalette";

export type TuiAppState = {
  engine: TypingEngine;
  engineOptions: TypingEngineOptions;
  config: TuiConfig;
  screen: TuiScreen;
  previousScreen: TuiScreen;
  navigationStack: NavigationEntry<TuiScreen>[];
  lists: {
    dashboardRecent: ListNavigationState;
  };
  lastResult: TypingResult | null;
  stats: TuiStatsSnapshot | null;
  contentSeed: number;
  resolveEngineOptions?: TuiEngineOptionsResolver;
  loadStats?: TuiStatsLoader;
  statsChartMode: TuiStatsChartMode;
};

export type TuiEngineOptionsReason = "continue" | "config";
export type TuiStatsChartMode = "both" | "raw" | "average";

export type TuiStatsSnapshot = {
  local: LocalStats;
  recentResults: SavedResult[];
  personalBests: PersonalBest[];
  activityDays: ActivityDay[];
  weakWords: WeakWord[];
  wpmHistory: WpmHistoryPoint[];
  storagePath: string | null;
};

export type TuiStatsLoader = () => TuiStatsSnapshot | null;

export type TuiEngineOptionsResolver = (
  config: TuiConfig,
  context: { seed: number; reason: TuiEngineOptionsReason },
) => Promise<TypingEngineOptions>;

export function createAppState(
  engineOptions: TypingEngineOptions,
  config: TuiConfig = defaultTuiConfig,
  options: {
    resolveEngineOptions?: TuiEngineOptionsResolver;
    loadStats?: TuiStatsLoader;
  } = {},
): TuiAppState {
  return {
    engine: new TypingEngine(engineOptions),
    engineOptions,
    config: cloneTuiConfig(config),
    screen: "dashboard",
    previousScreen: "dashboard",
    navigationStack: [],
    lists: {
      dashboardRecent: { cursor: 0, offset: 0 },
    },
    lastResult: null,
    stats: options.loadStats?.() ?? null,
    contentSeed: 0,
    resolveEngineOptions: options.resolveEngineOptions,
    loadStats: options.loadStats,
    statsChartMode: "both",
  };
}

export async function dispatchTerminalEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (isHomeScreen(state.screen)) {
    return await dispatchDashboardEvent(state, event);
  }
  if (state.screen === "result") {
    return await dispatchResultEvent(state, event);
  }
  if (state.screen === "stats") {
    return await dispatchStatsEvent(state, event);
  }
  if (state.screen === "settings") {
    return await dispatchSettingsEvent(state, event);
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
    case "move":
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
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  state.engine.restart(state.engineOptions, now);
  state.screen = "test";
  state.previousScreen = "test";
  state.navigationStack = [];
}

export function refreshAppStats(state: TuiAppState): void {
  if (state.loadStats === undefined) return;
  state.stats = state.loadStats();
}

export function moveDashboardRecentCursor(
  state: TuiAppState,
  delta: number,
  viewportSize = 4,
): void {
  state.lists.dashboardRecent = moveListCursor(
    state.lists.dashboardRecent,
    state.stats?.recentResults.length ?? 0,
    delta,
    viewportSize,
  );
}

export async function continueAppState(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  state.contentSeed += 1;
  state.engineOptions =
    state.resolveEngineOptions === undefined
      ? continueOptionsFromSnapshot(snapshot, config, state.contentSeed)
      : await state.resolveEngineOptions(cloneTuiConfig(state.config), {
          seed: state.contentSeed,
          reason: "continue",
        });
  state.engine.restart(state.engineOptions, now);
  state.screen = "test";
  state.previousScreen = "test";
  state.navigationStack = [];
}

async function dispatchDashboardEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
      await startTest(state, event.now);
      return false;
    case "insert":
      return await applyDashboardKey(state, event.text, event.now);
    case "move":
      moveDashboardRecentCursor(state, event.delta);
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

async function dispatchResultEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "restart":
    case "submit":
      restartAppState(state, event.now);
      return false;
    case "insert":
      return await applyResultKey(state, event.text, event.now);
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

async function dispatchStatsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
    case "quit":
      goBack(state);
      return false;
    case "insert":
      if (event.text.toLowerCase() === "q") return true;
      return await applyStatsKey(state, event.text, event.now);
    case "openHelp":
      openOverlay(state, "help");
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

function dispatchHelpEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "quit":
    case "submit":
      closeOverlay(state);
      return false;
    case "insert":
      return event.text.toLowerCase() === "q";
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

async function dispatchSettingsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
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
  if (event.text.toLowerCase() === "q") return true;

  await applySettingsKey(state, event.text, event.now);
  return false;
}

async function dispatchCommandPaletteEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "quit" || event.type === "submit") {
    closeOverlay(state);
    return false;
  }
  if (event.type === "openHelp") {
    openOverlay(state, "help");
    return false;
  }
  if (event.type !== "insert") return false;
  if (event.text.toLowerCase() === "q") return true;

  await applyPaletteCommand(state, event.text, event.now);
  return false;
}

function syncScreen(state: TuiAppState): void {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  if (state.screen === "test" && snapshot.status === "complete") {
    state.screen = "result";
  }
}

function goToScreen(
  state: TuiAppState,
  screen: TuiScreen,
  options: { push?: boolean } = {},
): void {
  const current = normalizeHomeScreen(state.screen);
  const target = normalizeHomeScreen(screen);
  if (options.push === true && current !== target) {
    state.navigationStack = pushNavigationEntry(state.navigationStack, current);
  }
  state.previousScreen = current;
  state.screen = target;
}

function goHome(state: TuiAppState): void {
  state.navigationStack = [];
  state.previousScreen = "dashboard";
  state.screen = "dashboard";
}

function goBack(state: TuiAppState): void {
  const next = popNavigationEntry(state.navigationStack, "dashboard");
  state.navigationStack = next.stack;
  state.previousScreen = next.stack.at(-1)?.screen ?? "dashboard";
  state.screen = normalizeHomeScreen(next.screen);
}

function openOverlay(state: TuiAppState, screen: TuiScreen): void {
  goToScreen(state, screen, { push: true });
}

function closeOverlay(state: TuiAppState): void {
  goBack(state);
}

function openStats(state: TuiAppState, previousScreen: TuiScreen): void {
  refreshAppStats(state);
  const backTarget = normalizeHomeScreen(previousScreen);
  if (state.navigationStack.at(-1)?.screen !== backTarget) {
    state.navigationStack = pushNavigationEntry(
      state.navigationStack,
      backTarget,
    );
  }
  state.screen = "stats";
  state.previousScreen = backTarget;
}

async function startTest(state: TuiAppState, now: number): Promise<void> {
  if (state.engine.getState().status === "complete") {
    await continueAppState(state, now);
    return;
  }
  state.screen = "test";
  state.previousScreen = "test";
}

async function applyDashboardKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "1":
    case "t":
      await startTest(state, now);
      return false;
    case "2":
    case "s":
      openStats(state, "dashboard");
      return false;
    case "3":
    case "g":
      openOverlay(state, "settings");
      return false;
    case "4":
    case "h":
      openOverlay(state, "help");
      return false;
    case "5":
      openOverlay(state, "commandPalette");
      return false;
    case "j":
      moveDashboardRecentCursor(state, 1);
      return false;
    case "k":
      moveDashboardRecentCursor(state, -1);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyResultKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "c":
      await continueAppState(state, now);
      return false;
    case "s":
      openStats(state, "result");
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyStatsKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "a":
      state.statsChartMode = nextStatsChartMode(state.statsChartMode);
      return false;
    case "t":
      await startTest(state, now);
      return false;
    case "c":
      await continueAppState(state, now);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

function nextStatsChartMode(mode: TuiStatsChartMode): TuiStatsChartMode {
  if (mode === "both") return "raw";
  if (mode === "raw") return "average";
  return "both";
}

async function applySettingsKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<void> {
  switch (text.toLowerCase()) {
    case "w":
      await setMode(state, "words", now);
      break;
    case "t":
      await setMode(state, "time", now);
      break;
    case "o":
      await setMode(state, "quote", now);
      break;
    case "p":
      state.config.punctuation = !state.config.punctuation;
      await restartWithConfig(state, now);
      break;
    case "n":
      state.config.numbers = !state.config.numbers;
      await restartWithConfig(state, now);
      break;
    case "d":
      state.config.difficulty = nextValue(state.config.difficulty, [
        "normal",
        "expert",
        "master",
      ]);
      await restartWithConfig(state, now);
      break;
    case "s":
      state.config.stopOnError = nextValue(state.config.stopOnError, [
        "off",
        "word",
        "letter",
      ]);
      await restartWithConfig(state, now);
      break;
    case "r":
      state.config.resultSaving = !state.config.resultSaving;
      break;
    case "c":
      state.config.compactMode = !state.config.compactMode;
      break;
    case "+":
      await adjustLimit(state, 1, now);
      break;
    case "-":
      await adjustLimit(state, -1, now);
      break;
    default:
      break;
  }
}

async function applyPaletteCommand(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<void> {
  switch (text) {
    case "1":
      state.config.punctuation = !state.config.punctuation;
      await restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "2":
      state.config.numbers = !state.config.numbers;
      await restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "3":
      state.config.mode = "words";
      state.config.words = 25;
      await restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "4":
      state.config.mode = "time";
      state.config.time = 30;
      await restartWithConfig(state, now);
      closeOverlay(state);
      break;
    case "5":
      restartAppState(state, now);
      break;
    case "6":
      openOverlay(state, "settings");
      break;
    case "7":
      openOverlay(state, "help");
      break;
    case "8":
      goHome(state);
      break;
    case "9":
      openStats(state, "dashboard");
      break;
    default:
      break;
  }
}

async function setMode(
  state: TuiAppState,
  mode: TuiMode,
  now: number,
): Promise<void> {
  state.config.mode = mode;
  await restartWithConfig(state, now);
}

async function adjustLimit(
  state: TuiAppState,
  delta: number,
  now: number,
): Promise<void> {
  if (state.config.mode === "time") {
    state.config.time = clamp(state.config.time + delta * 5, 1, 3600);
  } else {
    state.config.words = clamp(state.config.words + delta * 5, 1, 1000);
  }
  await restartWithConfig(state, now);
}

async function restartWithConfig(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  if (state.resolveEngineOptions === undefined) {
    state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  } else {
    state.contentSeed += 1;
    state.engineOptions = await state.resolveEngineOptions(
      cloneTuiConfig(state.config),
      {
        seed: state.contentSeed,
        reason: "config",
      },
    );
  }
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

function continueOptionsFromSnapshot(
  snapshot: EngineSnapshot,
  config: CoreConfigInput,
  seed: number,
): TypingEngineOptions {
  if (config.mode === "zen") {
    return restartOptionsFromSnapshot(snapshot, config);
  }
  const words = wordsForContinue(snapshot.words, config, seed);
  if (words.length <= 1 && snapshot.words.length <= 1) {
    return restartOptionsFromSnapshot(snapshot, config);
  }
  return {
    generated: {
      ...snapshot.generated,
      words,
      targetText: words.join(" "),
    },
    config,
  };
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

function wordsForContinue(
  words: readonly string[],
  config: CoreConfigInput,
  seed: number,
): string[] {
  const source = words.length > 0 ? words : ["the", "quick", "brown", "fox"];
  if (source.length <= 1) return wordsForRestart(source, config);
  const offset = Math.abs(seed) % source.length;
  const rotated =
    offset === 0
      ? [...source.slice(1), source[0] as string]
      : [...source.slice(offset), ...source.slice(0, offset)];
  return wordsForRestart(rotated, config);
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
          : config.mode === "quote"
            ? (config.quoteId ?? config.quoteLength)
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

function isHomeScreen(screen: TuiScreen): boolean {
  return screen === "dashboard" || screen === "menu";
}

function normalizeHomeScreen(screen: TuiScreen): TuiScreen {
  return screen === "menu" ? "dashboard" : screen;
}
