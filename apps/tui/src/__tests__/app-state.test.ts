import { TypingEngine } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import { defaultTuiConfig } from "../config.js";
import {
  createAppState,
  dispatchTerminalEvent,
  tickAppState,
} from "../state/app-state.js";
import { stripAnsi } from "../spike/ansi.js";
import { renderApp, renderSpike, renderWords } from "../spike/render.js";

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

  it("opens settings and applies common toggles in-place", () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    expect(state.screen).toBe("settings");

    dispatchTerminalEvent(state, { type: "insert", text: "p", now: 1_000 });
    expect(state.config.punctuation).toBe(true);
    expect(state.engine.getState().config.punctuation).toBe(true);

    dispatchTerminalEvent(state, { type: "insert", text: "+", now: 2_000 });
    expect(state.config.words).toBe(8);
    expect(state.engine.getState().config.mode2).toBe(8);

    dispatchTerminalEvent(state, { type: "quit", now: 3_000 });
    expect(state.screen).toBe("test");
  });

  it("runs numbered command palette commands", () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    dispatchTerminalEvent(state, { type: "insert", text: "3", now: 1_000 });

    expect(state.screen).toBe("test");
    expect(state.config.mode).toBe("words");
    expect(state.config.words).toBe(25);
    expect(state.engine.getState().config.mode2).toBe(25);
    expect(state.engine.getState().words).toHaveLength(25);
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

  it("wraps words within narrow terminal columns", () => {
    const engine = new TypingEngine({
      words: ["alpha", "beta", "superlongword"],
      config: { mode: "words", mode2: 3 },
    });

    const rendered = stripAnsi(
      renderWords(engine.getState(), {
        columns: 8,
        color: false,
        maxWordRows: 6,
      }),
    );

    for (const line of rendered.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(8);
    }
  });

  it("supports compact and terminal color modes", () => {
    const engine = new TypingEngine({
      words: ["one", "two"],
      config: { mode: "words", mode2: 2 },
    });
    const snapshot = engine.getState();

    expect(
      stripAnsi(
        renderSpike(snapshot, {
          columns: 40,
          rows: 8,
          color: false,
        }),
      ),
    ).not.toContain("Monkeytype TUI");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "truecolor",
      }),
    ).toContain("[38;2;");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "256",
      }),
    ).toContain("[38;5;");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "none",
      }),
    ).not.toContain("[38;");
  });

  it("wraps result summaries within narrow terminal columns", () => {
    const engine = new TypingEngine({
      words: ["one", "two", "three"],
      config: { mode: "words", mode2: 3, language: "chinese_simplified" },
    });
    engine.insertText("one two three", 30_000);

    const rendered = stripAnsi(
      renderSpike(engine.getState(), {
        columns: 20,
        color: false,
      }),
    );

    for (const line of rendered.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(20);
    }
  });

  it("renders settings, help and command palette screens", () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
    );

    dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Settings");

    dispatchTerminalEvent(state, { type: "openHelp", now: 1_000 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("terminal notes");

    dispatchTerminalEvent(state, { type: "openCommandPalette", now: 2_000 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Command Palette");
  });
});
