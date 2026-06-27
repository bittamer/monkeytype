import { describe, expect, it } from "vitest";
import {
  calculateAccuracy,
  calculateCharStats,
  calculateWpm,
  cellWidth,
  graphemes,
  TypingEngine,
} from "../src/index.js";

describe("TypingEngine", () => {
  it("completes a words test with WPM, raw WPM and char stats", () => {
    const engine = new TypingEngine({
      words: ["abc", "de"],
      config: { mode: "words", mode2: 2 },
    });

    engine.insertText("abc d", 1_000);
    const events = engine.insertText("e", 7_000);
    const state = engine.getState();

    expect(events.map((event) => event.type)).toContain("testFinished");
    expect(state.status).toBe("complete");
    expect(state.result).toMatchObject({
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

  it("records incorrect input and keeps final accuracy key-event based", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("axc", 0);
    const result = engine.getState().result;

    expect(result?.accuracy).toBe(66.67);
    expect(result?.wpm).toBe(0);
    expect(result?.charStats).toEqual({
      correct: 0,
      incorrect: 1,
      extra: 0,
      missed: 0,
    });
  });

  it("calculates WPM from correctly typed words, not correct key positions", () => {
    const engine = new TypingEngine({
      words: ["abc", "de"],
      config: { mode: "words", mode2: 2 },
    });

    engine.insertText("axc ", 1_000);
    engine.insertText("de", 7_000);

    expect(engine.getState().result).toMatchObject({
      wpm: 4,
      rawWpm: 12,
      charStats: {
        correct: 2,
        incorrect: 1,
        extra: 0,
        missed: 0,
      },
      charTotal: 6,
      chartData: {
        wpm: [0, 0, 0, 0, 0, 4],
        raw: [48, 24, 16, 12, 9.6, 12],
        errors: [1, 0, 0, 0, 0, 0],
      },
    });
  });

  it("does not let one separator typo discard all later correct words", () => {
    const target = "the quick brown fox jumps";
    const engine = new TypingEngine({
      generated: {
        source: "quote",
        words: target.split(" "),
        targetText: target,
      },
      config: { mode: "quote", mode2: 1 },
    });

    engine.insertText("t", 1_000);
    engine.insertText("he quick brownXfox jumps", 13_000);

    expect(engine.getState().result).toMatchObject({
      wpm: 19,
      rawWpm: 25,
      accuracy: 96,
      charStats: {
        correct: 19,
        incorrect: 1,
        extra: 0,
        missed: 0,
      },
    });
  });

  it("keeps time-mode WPM history decreasing while idle", () => {
    const engine = new TypingEngine({
      words: ["one", "two", "three"],
      config: { mode: "time", mode2: 5 },
    });

    engine.insertText("one", 0);
    engine.tick(5_000);

    expect(engine.getState().result).toMatchObject({
      wpm: 7.2,
      rawWpm: 7.2,
      chartData: {
        wpm: [36, 18, 12, 9, 7.2],
        raw: [36, 18, 12, 9, 7.2],
      },
    });
  });

  it("supports grapheme delete and word delete before finish", () => {
    const engine = new TypingEngine({
      words: ["caféx", "next"],
      config: { mode: "words", mode2: 2 },
    });

    engine.insertText("cafe\u0301", 0);
    engine.deleteBackward(1_000);
    expect(engine.getState().input).toBe("caf");

    engine.insertText("éx next", 2_000);
    engine.restart(
      { words: ["hello", "world"], config: { mode: "words", mode2: 2 } },
      3_000,
    );
    engine.insertText("hello wor", 4_000);
    engine.deleteBackwardWord(5_000);

    expect(engine.getState().input).toBe("hello ");
    expect(engine.getState().currentWordIndex).toBe(1);
  });

  it("rejects incorrect letters in stop-on-error letter mode", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1, stopOnError: "letter" },
    });

    const events = engine.insertText("ax", 0);

    expect(engine.getState().input).toBe("a");
    expect(events.at(-1)).toMatchObject({
      type: "inputRejected",
      reason: "stopOnLetter",
      text: "x",
    });
  });

  it("rejects an incorrect word commit in stop-on-error word mode", () => {
    const engine = new TypingEngine({
      words: ["abc", "de"],
      config: { mode: "words", mode2: 2, stopOnError: "word" },
    });

    const events = engine.insertText("ax ", 0);

    expect(engine.getState().input).toBe("ax");
    expect(events.at(-1)).toMatchObject({
      type: "inputRejected",
      reason: "stopOnWord",
      text: " ",
    });
  });

  it("finishes time mode when the configured duration has elapsed", () => {
    const engine = new TypingEngine({
      words: ["one", "two", "three"],
      config: { mode: "time", mode2: 2 },
    });

    engine.insertText("one", 1_000);
    engine.insertText(" two", 3_000);

    const state = engine.getState();
    expect(state.status).toBe("complete");
    expect(state.result?.durationSeconds).toBe(2);
  });

  it("ticks time mode to completion without extra input", () => {
    const engine = new TypingEngine({
      words: ["one", "two", "three"],
      config: { mode: "time", mode2: 2 },
    });

    expect(engine.tick(2_000)).toEqual([]);
    engine.insertText("one", 1_000);
    expect(engine.tick(2_999)).toEqual([]);
    const events = engine.tick(3_000);
    const state = engine.getState();

    expect(events.map((event) => event.type)).toContain("testFinished");
    expect(state.status).toBe("complete");
    expect(state.result).toMatchObject({
      durationSeconds: 2,
      charStats: {
        correct: 3,
        incorrect: 0,
        extra: 0,
        missed: 0,
      },
    });
  });

  it("allows time mode input beyond the generated target", () => {
    const engine = new TypingEngine({
      words: ["a"],
      config: { mode: "time", mode2: 10 },
    });

    engine.insertText("abc", 1_000);

    expect(engine.getState().input).toBe("abc");
  });

  it("preserves custom target text and finishes it", () => {
    const engine = new TypingEngine({
      generated: {
        source: "custom",
        words: ["one", "two"],
        targetText: "one\ntwo",
      },
      config: { mode: "custom", mode2: 2 },
    });

    engine.insertText("one\ntwo", 1_000);

    expect(engine.getState()).toMatchObject({
      status: "complete",
      target: "one\ntwo",
      result: {
        mode: "custom",
        mode2: 2,
        accuracy: 100,
      },
    });
  });

  it("normalizes decomposed accents for final stats", () => {
    const engine = new TypingEngine({
      generated: {
        source: "custom",
        words: ["Café", "naïve", "coöperate"],
        targetText: "Café naïve coöperate",
      },
      config: { mode: "custom", mode2: 3 },
    });

    engine.insertText("Cafe\u0301 nai\u0308ve coo\u0308perat", 1_000);
    engine.insertText("e", 13_000);

    expect(engine.getState().result).toMatchObject({
      wpm: 20,
      rawWpm: 20,
      charStats: {
        correct: 20,
        incorrect: 0,
        extra: 0,
        missed: 0,
      },
    });
  });

  it("keeps zen mode open until manual finish", () => {
    const engine = new TypingEngine({
      generated: { source: "zen", words: [], targetText: "" },
      config: { mode: "zen", mode2: 0 },
    });

    engine.insertText("free typing", 1_000);
    engine.tick(60_000);
    expect(engine.getState().status).toBe("running");

    engine.finish(13_000);

    expect(engine.getState()).toMatchObject({
      status: "complete",
      result: {
        mode: "zen",
        accuracy: 100,
        durationSeconds: 12,
      },
    });
  });
});

describe("stats helpers", () => {
  it("calculates WPM and final/live accuracy edge cases", () => {
    expect(calculateWpm(10, 12)).toBe(10);
    expect(calculateAccuracy([], false)).toBe(100);
    expect(calculateAccuracy([], true)).toBe(0);
  });

  it("calculates char stats, graphemes and terminal width", () => {
    expect(calculateCharStats("abc", "axcd")).toEqual({
      correct: 0,
      incorrect: 1,
      extra: 1,
      missed: 0,
    });
    expect(graphemes("e\u0301")).toEqual(["é"]);
    expect(cellWidth("界")).toBe(2);
  });

  it("marks sub-second completed results too short for storage", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("ab", 0);
    engine.insertText("c", 100);

    expect(engine.getState().result?.invalidReason).toBe("tooShort");
  });
});
