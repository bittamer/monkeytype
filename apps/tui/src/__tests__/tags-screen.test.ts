import { describe, expect, it } from "vitest";
import { defaultTuiConfig } from "../config.js";
import { renderTagEditorScreen, renderTagsScreen } from "../screens/tags.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiTagState } from "../state/app-state.js";

describe("tags screens", () => {
  it("renders tags within narrow columns", () => {
    const rendered = stripAnsi(
      renderTagsScreen(
        {
          ...state(),
          summaries: [
            {
              name: "VeryLongDaily界TagName",
              resultCount: 12,
              averageWpm: 70,
              bestWpm: 90,
              averageAccuracy: 98,
              lastUsedAt: "2026-06-23T00:00:00.000Z",
            },
          ],
        },
        defaultTuiConfig,
        { columns: 20, color: false },
      ),
    );

    expect(rendered).toContain("Tags");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 20)).toBe(
      true,
    );
  });

  it("renders tag editor input within narrow columns", () => {
    const rendered = stripAnsi(
      renderTagEditorScreen(
        {
          ...state(),
          draft: "VeryLongDaily界TagName Focus",
          status: "result saved; refresh failed",
        },
        { columns: 16, color: false },
      ),
    );

    expect(rendered).toContain("Tag Editor");
    expect(rendered).toContain("refresh failed");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 16)).toBe(
      true,
    );
  });
});

function state(): TuiTagState {
  return {
    summaries: [],
    list: { cursor: 0, offset: 0 },
    inputMode: "none",
    draft: "",
    editingResultId: null,
    status: null,
    pendingDeleteTag: null,
  };
}
