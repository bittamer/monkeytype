import {
  TypingEngine,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import type { TerminalInputEvent } from "../spike/input.js";

export type TuiScreen = "test" | "result";

export type TuiAppState = {
  engine: TypingEngine;
  engineOptions: TypingEngineOptions;
  screen: TuiScreen;
};

export function createAppState(
  engineOptions: TypingEngineOptions,
): TuiAppState {
  return {
    engine: new TypingEngine(engineOptions),
    engineOptions,
    screen: "test",
  };
}

export function dispatchTerminalEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (state.screen === "result") {
    return dispatchResultEvent(state, event);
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
  state.engine.restart(optionsForRestart(state.engine), now);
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
    case "quit":
      return true;
    default:
      return false;
  }
}

function syncScreen(state: TuiAppState): void {
  if (state.engine.getState().status === "complete") {
    state.screen = "result";
  }
}

function optionsForRestart(engine: TypingEngine): TypingEngineOptions {
  const snapshot = engine.getState();
  return {
    generated: snapshot.generated,
    config: snapshot.config,
  };
}
