import { describe, expect, it } from "vitest";
import { renderReplayScreen } from "../screens/replay.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiReplayState } from "../state/app-state.js";

describe("replay screen", () => {
  it("renders replay events safely in narrow terminals", () => {
    const rendered = stripAnsi(
      renderReplayScreen(replay(), { columns: 34, rows: 16, color: false }),
    );

    expect(rendered).toContain("Replay");
    expect(rendered).toContain("20ms  inputAccepted a ok");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 34)).toBe(
      true,
    );
  });
});

function replay(): TuiReplayState {
  return {
    result: {
      id: "result-a",
      createdAt: "2026-06-23T00:00:00.000Z",
      result: {
        wpm: 70,
        rawWpm: 72,
        accuracy: 98,
        consistency: 90,
        keyConsistency: null,
        durationSeconds: 30,
        charStats: {
          correct: 10,
          incorrect: 0,
          extra: 0,
          missed: 0,
        },
        charTotal: 10,
        chartData: { wpm: [70], raw: [72], errors: [0] },
        mode: "words",
        mode2: 10,
        language: "english",
        punctuation: false,
        numbers: false,
        difficulty: "normal",
        stopOnError: "off",
        blindMode: false,
        lazyMode: false,
        bailedOut: false,
        invalidReason: null,
        funboxes: [],
      },
      isPb: false,
      terminal: null,
      terminalColumns: null,
      terminalRows: null,
      tags: [],
      xp: 70,
    },
    events: [
      { type: "testStarted", at: 100 },
      { type: "inputAccepted", at: 120, text: "a", correct: true },
    ],
    cursor: 1,
    status: null,
  };
}
