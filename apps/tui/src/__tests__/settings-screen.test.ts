import { describe, expect, it } from "vitest";
import { defaultTuiConfig } from "../config.js";
import { renderSettingsScreen } from "../screens/settings.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiSettingsState } from "../state/app-state.js";

describe("settings screen", () => {
  it("renders all tabs and keeps the active tab visible", () => {
    for (const tab of [
      "test",
      "appearance",
      "saving",
      "tags",
      "keys",
    ] as const) {
      const rendered = stripAnsi(
        renderSettingsScreen(
          defaultTuiConfig,
          settings(tab),
          { columns: 34, rows: 12, color: false },
          "/tmp/monkeytype-tui.sqlite",
        ),
      );

      expect(rendered).toContain(
        `[${tab === "keys" ? "5 keys" : tabLabel(tab)}]`,
      );
      expect(rendered).toContain("Settings");
      expect(rendered.split("\n").some((line) => line.includes("esc"))).toBe(
        true,
      );
      expect(rendered.split("\n").every((line) => cellWidth(line) <= 34)).toBe(
        true,
      );
    }
  });

  it("renders selected rows, statuses and long values in narrow terminals", () => {
    const rendered = stripAnsi(
      renderSettingsScreen(
        {
          ...defaultTuiConfig,
          defaultResultTags: ["daily", "very-long-focus-tag-name"],
        },
        { ...settings("saving"), status: "save replays off" },
        { columns: 28, rows: 9, color: false },
        "/very/long/path/to/monkeytype-tui.sqlite",
      ),
    );

    expect(rendered).toContain("save replays off");
    expect(rendered).toContain(">");
    expect(rendered).toContain("esc");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 28)).toBe(
      true,
    );
  });
});

function settings(tab: TuiSettingsState["tab"]): TuiSettingsState {
  return {
    tab,
    lists: {
      test: { cursor: 0, offset: 0 },
      appearance: { cursor: 0, offset: 0 },
      saving: { cursor: 1, offset: 0 },
      tags: { cursor: 0, offset: 0 },
      keys: { cursor: 0, offset: 0 },
    },
    status: null,
  };
}

function tabLabel(tab: TuiSettingsState["tab"]): string {
  switch (tab) {
    case "test":
      return "1 test";
    case "appearance":
      return "2 appearance";
    case "saving":
      return "3 saving";
    case "tags":
      return "4 tags";
    case "keys":
      return "5 keys";
  }
}
