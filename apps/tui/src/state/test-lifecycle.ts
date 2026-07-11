import type {
  CoreConfigInput,
  EngineSnapshot,
  TypingEngineOptions,
} from "@monkeytype/typing-core";
import { cloneTuiConfig, type TuiConfig } from "../config.js";
import type { TuiAppState } from "./contracts.js";

export function syncScreen(state: TuiAppState): void {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  if (state.screen === "test" && snapshot.status === "complete") {
    state.screen = "result";
  }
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
  state.savedResult = null;
  state.resultStatus = null;
}

export async function continueAppState(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  const previousSeed = state.contentSeed;
  const previousOptions = state.engineOptions;
  state.contentSeed += 1;
  try {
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
    state.savedResult = null;
    state.resultStatus = null;
  } catch (error) {
    state.contentSeed = previousSeed;
    state.engineOptions = previousOptions;
    setContentActionStatus(
      state,
      error instanceof Error ? error.message : "continue failed",
    );
  }
}

export async function restartWithConfig(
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
      { seed: state.contentSeed, reason: "config" },
    );
  }
  state.engine.restart(state.engineOptions, now);
  state.screen = state.screen === "result" ? "test" : state.screen;
}

export function setContentActionStatus(
  state: TuiAppState,
  status: string,
): void {
  if (state.screen === "library") {
    state.library = { ...state.library, status };
    return;
  }
  state.resultStatus = status;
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
    generated: { ...snapshot.generated, words, targetText: words.join(" ") },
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
