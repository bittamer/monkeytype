import { describe, expect, it } from "vitest";
import { renderLibraryScreen } from "../screens/library.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiLibraryState } from "../state/app-state.js";

describe("library screen", () => {
  it("renders custom texts and clips narrow terminals", () => {
    const rendered = stripAnsi(
      renderLibraryScreen(
        {
          ...libraryState(),
          customTexts: [
            {
              id: "custom-1",
              name: "VeryLongSavedCustomTextName界",
              text: "alpha beta gamma",
              createdAt: "2026-06-23T00:00:00.000Z",
              updatedAt: "2026-06-23T00:00:00.000Z",
            },
          ],
        },
        { columns: 30, rows: 12, color: false },
      ),
    );

    expect(rendered).toContain("Library");
    expect(rendered).toContain("custom texts");
    expect(rendered).toContain("3w");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 30)).toBe(
      true,
    );
  });

  it("renders favorite quotes, editor and empty states", () => {
    const quotes = stripAnsi(
      renderLibraryScreen(
        {
          ...libraryState(),
          tab: "quotes",
          favoriteQuotes: [
            {
              language: "english",
              quoteId: 42,
              createdAt: "2026-06-23T00:00:00.000Z",
              source: "Test Source",
              length: 17,
              preview: "quote preview text",
              missing: false,
            },
          ],
        },
        { columns: 60, rows: 12, color: false },
      ),
    );

    expect(quotes).toContain("favorite quotes");
    expect(quotes).toContain("english");
    expect(quotes).toContain("Test Source");

    const editor = stripAnsi(
      renderLibraryScreen(
        {
          ...libraryState(),
          inputMode: "customText",
          draftName: "daily",
          draft: "alpha\nvery long beta gamma delta epsilon zeta",
        },
        { columns: 40, rows: 10, color: false },
      ),
    );

    expect(editor).toContain("text daily");
    expect(editor).toContain("ctrl+j newline");
    expect(editor.split("\n").every((line) => cellWidth(line) <= 40)).toBe(
      true,
    );

    const empty = stripAnsi(
      renderLibraryScreen(libraryState(), {
        columns: 40,
        rows: 10,
        color: false,
      }),
    );

    expect(empty).toContain("none saved");
  });
});

function libraryState(): TuiLibraryState {
  return {
    tab: "custom",
    customTexts: [],
    favoriteQuotes: [],
    customList: { cursor: 0, offset: 0 },
    quoteList: { cursor: 0, offset: 0 },
    inputMode: "none",
    draft: "",
    draftName: "",
    editingCustomName: null,
    pendingDelete: null,
    status: null,
  };
}
