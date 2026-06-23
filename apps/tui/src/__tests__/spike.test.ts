import { TypingEngine } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import { defaultTuiConfig } from "../config.js";
import { stripAnsi } from "../spike/ansi.js";
import { parseTuiArgs, resolveEngineOptions } from "../spike/app.js";
import { normalizeKeypress } from "../spike/input.js";
import { renderSpike } from "../spike/render.js";
import { cellWidth, graphemes } from "../spike/unicode.js";

describe("TUI core integration", () => {
  it("completes hardcoded words and reports WPM/accuracy", () => {
    const engine = new TypingEngine({
      words: ["abc", "de"],
      config: { mode: "words", mode2: 2 },
    });

    engine.insertText("abc d", 1_000);
    engine.insertText("e", 7_000);
    const snapshot = engine.getState();

    expect(snapshot.status).toBe("complete");
    expect(snapshot.result).toMatchObject({
      wpm: 12,
      rawWpm: 12,
      accuracy: 100,
      durationSeconds: 6,
      charStats: {
        correct: 6,
        incorrect: 0,
        extra: 0,
        missed: 0,
      },
    });
  });

  it("tracks incorrect characters", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("axc", 0);
    const stats = engine.getState().result;

    expect(stats?.accuracy).toBe(66.67);
    expect(stats?.charStats).toEqual({
      correct: 0,
      incorrect: 1,
      extra: 0,
      missed: 0,
    });
  });

  it("deletes by grapheme", () => {
    const engine = new TypingEngine({
      words: ["caféx"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("cafe\u0301", 0);
    engine.deleteBackward(1_000);

    expect(engine.getState().input).toBe("caf");
  });
});

describe("Phase 0 terminal helpers", () => {
  it("normalizes printable input and controls", () => {
    expect(normalizeKeypress("a", { name: "a" }, 10)).toEqual({
      type: "insert",
      text: "a",
      now: 10,
    });
    expect(normalizeKeypress(undefined, { name: "backspace" }, 11)).toEqual({
      type: "deleteBackward",
      granularity: "char",
      now: 11,
    });
    expect(normalizeKeypress(undefined, { ctrl: true, name: "r" }, 12)).toEqual(
      { type: "restart", now: 12 },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "w" }, 13)).toEqual(
      {
        type: "deleteBackward",
        granularity: "word",
        now: 13,
      },
    );
  });

  it("segments and measures common Unicode text", () => {
    expect(graphemes("e\u0301")).toEqual(["é"]);
    expect(cellWidth("abc")).toBe(3);
    expect(cellWidth("界")).toBe(2);
  });

  it("renders a non-blank terminal snapshot without ANSI when disabled", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });
    engine.insertText("ab", 0);
    engine.insertText("c", 3_000);

    const rendered = renderSpike(engine.getState(), {
      columns: 20,
      color: false,
    });

    expect(stripAnsi(rendered)).toContain("Monkeytype TUI");
    expect(stripAnsi(rendered)).toContain("Result");
    expect(stripAnsi(rendered)).toContain("wpm 12.00");
  });
});

describe("TUI asset options", () => {
  it("parses language, word count, time and quote length flags", () => {
    expect(
      parseTuiArgs([
        "--language",
        "english_1k",
        "--words",
        "25",
        "--quote-length",
        "medium",
      ]),
    ).toMatchObject({
      overrides: {
        language: "english_1k",
        words: 25,
        quoteLength: 1,
        mode: "quote",
      },
    });
    expect(
      parseTuiArgs(["--time", "15", "--no-config", "--self-test"]),
    ).toMatchObject({
      noConfig: true,
      selfTest: true,
      overrides: {
        mode: "time",
        time: 15,
      },
    });
    expect(() => parseTuiArgs(["--words", "nope"])).toThrow(
      "--words must be an integer",
    );
  });

  it("resolves language words into core engine options", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "words",
      language: "english_1k",
      words: 3,
    });

    expect(options.words).toHaveLength(3);
    expect(options.config).toMatchObject({
      mode: "words",
      mode2: 3,
      language: "english_1k",
    });
  });

  it("resolves time mode into an expanded language word set", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "time",
      time: 15,
      language: "english_1k",
    });

    expect(options.words?.length).toBeGreaterThanOrEqual(200);
    expect(options.config).toMatchObject({
      mode: "time",
      mode2: 15,
      language: "english_1k",
    });
  });

  it("resolves quote length into quote-generated words", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "quote",
      language: "english_1k",
      quoteLength: 0,
    });

    expect(options.generated?.source).toBe("quote");
    expect(options.config).toMatchObject({
      mode: "quote",
      language: "english",
    });
  });
});
