import { TypingEngine } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import { stripAnsi } from "../spike/ansi.js";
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
    expect(stripAnsi(rendered)).toContain("wpm 12.00");
  });
});
