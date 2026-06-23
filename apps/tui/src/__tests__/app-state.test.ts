import { TypingEngine } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import {
  createAppState,
  dispatchTerminalEvent,
  tickAppState,
} from "../state/app-state.js";
import { stripAnsi } from "../spike/ansi.js";
import { renderSpike } from "../spike/render.js";

describe("TUI app state", () => {
  it("routes completed tests to result and restarts from result", () => {
    const state = createAppState({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    expect(
      dispatchTerminalEvent(state, { type: "insert", text: "abc", now: 1_000 }),
    ).toBe(false);
    expect(state.screen).toBe("result");

    dispatchTerminalEvent(state, { type: "submit", now: 2_000 });

    expect(state.screen).toBe("test");
    expect(state.engine.getState().status).toBe("idle");
  });

  it("deletes words and quits from result screen", () => {
    const state = createAppState({
      words: ["hello", "world"],
      config: { mode: "words", mode2: 2 },
    });

    dispatchTerminalEvent(state, { type: "insert", text: "hello wor", now: 0 });
    dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "word",
      now: 1_000,
    });

    expect(state.engine.getState().input).toBe("hello ");
    state.engine.finish(2_000);
    tickAppState(state, 2_000);

    expect(dispatchTerminalEvent(state, { type: "quit", now: 3_000 })).toBe(
      true,
    );
  });

  it("ticks time mode to the result screen", () => {
    const state = createAppState({
      words: ["one", "two"],
      config: { mode: "time", mode2: 1 },
    });

    dispatchTerminalEvent(state, { type: "insert", text: "one", now: 1_000 });
    tickAppState(state, 2_000);

    expect(state.screen).toBe("result");
    expect(state.engine.getState().result?.durationSeconds).toBe(1);
  });
});

describe("TUI time rendering", () => {
  it("renders remaining time while running", () => {
    const engine = new TypingEngine({
      words: ["one", "two"],
      config: { mode: "time", mode2: 5 },
    });

    engine.insertText("one", 1_000);
    const snapshot = engine.getState();
    const rendered = renderSpike(snapshot, {
      columns: 40,
      color: false,
      now: 3_000,
    });

    expect(snapshot.status).toBe("running");
    expect(stripAnsi(rendered)).toContain("time 3s");
  });
});
