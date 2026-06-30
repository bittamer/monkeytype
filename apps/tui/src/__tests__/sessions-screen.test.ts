import type { SavedSession, SessionSummary } from "@monkeytype/local-user-data";
import { describe, expect, it } from "vitest";
import { renderSessionsScreen } from "../screens/sessions.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";

describe("TUI sessions screen", () => {
  it("renders empty and active session states", () => {
    expect(
      stripAnsi(
        renderSessionsScreen(
          { active: null, summary: null, recent: [], status: null },
          { columns: 80, color: false },
        ),
      ),
    ).toContain("n fixed 10");

    const active = session();
    const rendered = stripAnsi(
      renderSessionsScreen(
        {
          active,
          summary: summary(active),
          recent: [active],
          status: "started session",
        },
        { columns: 80, color: false },
      ),
    );

    expect(rendered).toContain("started session");
    expect(rendered).toContain("10 tests");
    expect(rendered).toContain("avg");
    expect(rendered).toContain("trend");
  });

  it("fits narrow terminals", () => {
    const active = session();
    const lines = stripAnsi(
      renderSessionsScreen(
        {
          active,
          summary: summary(active),
          recent: [active],
          status: null,
        },
        { columns: 30, color: false },
      ),
    ).split("\n");

    expect(lines.every((line) => cellWidth(line) <= 30)).toBe(true);
  });
});

function session(): SavedSession {
  return {
    id: "session-1",
    name: "Daily",
    createdAt: "2026-06-23T00:00:00.000Z",
    completedAt: null,
    plannedTests: 10,
    plannedSeconds: null,
    mode: "fixed-tests",
    tags: ["daily"],
  };
}

function summary(value: SavedSession): SessionSummary {
  return {
    session: value,
    resultCount: 2,
    totalSeconds: 60,
    averageWpm: 75,
    bestWpm: 80,
    averageAccuracy: 98,
    lastResultAt: "2026-06-23T00:01:00.000Z",
    wpmHistory: [
      {
        resultId: "result-1",
        createdAt: "2026-06-23T00:00:30.000Z",
        wpm: 70,
        rawWpm: 72,
      },
      {
        resultId: "result-2",
        createdAt: "2026-06-23T00:01:00.000Z",
        wpm: 80,
        rawWpm: 82,
      },
    ],
  };
}
