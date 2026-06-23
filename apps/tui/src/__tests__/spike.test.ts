import { describe, expect, it } from "vitest";
import { stripAnsi } from "../spike/ansi.js";
import { SpikeTypingEngine } from "../spike/engine.js";
import { normalizeKeypress } from "../spike/input.js";
import { renderSpike } from "../spike/render.js";
import { cellWidth, graphemes } from "../spike/unicode.js";

describe("Phase 0 spike engine", () => {
  it("completes hardcoded words and reports WPM/accuracy", () => {
    const engine = new SpikeTypingEngine(["abc", "de"]);

    engine.insert("abc d", 1_000);
    engine.insert("e", 7_000);
    const snapshot = engine.getSnapshot(7_000);

    expect(snapshot.status).toBe("complete");
    expect(snapshot.stats).toEqual({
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
    const engine = new SpikeTypingEngine(["abc"]);

    engine.insert("axc", 0);
    const stats = engine.getSnapshot(6_000).stats;

    expect(stats?.accuracy).toBe(66.67);
    expect(stats?.charStats).toEqual({
      correct: 2,
      incorrect: 1,
      extra: 0,
      missed: 0,
    });
  });

  it("deletes by grapheme", () => {
    const engine = new SpikeTypingEngine(["caféx"]);

    engine.insert("cafe\u0301", 0);
    engine.deleteBackward();

    expect(engine.getSnapshot(0).input).toBe("caf");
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
    const engine = new SpikeTypingEngine(["abc"]);
    engine.insert("ab", 0);
    engine.insert("c", 3_000);

    const rendered = renderSpike(engine.getSnapshot(3_000), {
      columns: 20,
      color: false,
    });

    expect(stripAnsi(rendered)).toContain("Monkeytype TUI spike");
    expect(stripAnsi(rendered)).toContain("wpm 12.00");
  });
});
