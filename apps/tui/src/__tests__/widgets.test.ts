import { describe, expect, it } from "vitest";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import { renderScreenWithFooter } from "../screens/layout.js";
import {
  renderCalendarHeatmap,
  renderEmptyState,
  renderFooter,
  renderHistogram,
  renderKeyValueGrid,
  renderParts,
  renderProgressBar,
  renderSection,
  renderTable,
  renderTabs,
  truncateEnd,
  truncateMiddle,
} from "../screens/widgets.js";

describe("TUI widgets", () => {
  it("truncates by terminal cells", () => {
    expect(truncateEnd("abcdef", 4)).toBe("abc.");
    expect(truncateMiddle("abcdefghij", 8)).toBe("abc...ij");
    expect(truncateEnd("界界界", 5)).toBe("界界.");
    expect(truncateEnd("e\u0301clair", 4)).toBe("écl.");
    expect(cellWidth(truncateEnd("e\u0301clair", 4))).toBe(4);
  });

  it("renders colored parts without truncating inside ANSI escapes", () => {
    const rendered = renderParts(
      [
        { text: "enter", slot: "main" },
        " ",
        { text: "open selected", slot: "sub" },
      ],
      options({ color: true, columns: 14 }),
      14,
    );

    expect(stripAnsi(rendered)).toBe("enter open se.");
    expect(cellWidth(stripAnsi(rendered))).toBe(14);
    expect(rendered).toContain("\x1b[0m");
  });

  it("renders sections, empty states and key-value grids", () => {
    expect(
      stripAnsi(renderSection("overview", ["tests 4"], options()).join("\n")),
    ).toContain("overview\n  tests 4");
    expect(
      stripAnsi(renderEmptyState("none", "no data", options()).join("\n")),
    ).toBe("none\n  no data");
    expect(
      stripAnsi(
        renderKeyValueGrid(
          [
            { key: "wpm", value: "72.00" },
            { key: "accuracy", value: "98%" },
          ],
          options({ columns: 18 }),
        ).join("\n"),
      ),
    ).toContain("accuracy");
  });

  it("renders tabs and footers with truncation", () => {
    expect(
      stripAnsi(renderTabs(["overview", "history"], "history", options())),
    ).toBe(" overview  [history]");
    expect(
      stripAnsi(
        renderFooter(
          [
            { key: "enter", label: "open selected" },
            { key: "q", label: "quit" },
          ],
          options({ columns: 14 }),
        ),
      ),
    ).toBe("enter open se.");
    const colored = renderFooter(
      [
        { key: "enter", label: "open selected" },
        { key: "q", label: "quit" },
      ],
      options({ columns: 14, color: true }),
    );
    expect(stripAnsi(colored)).toBe("enter open se.");
    expect(cellWidth(stripAnsi(colored))).toBe(14);
  });

  it("renders tables within narrow columns", () => {
    const table = renderTable(
      [
        { mode: "words", wpm: 72.44 },
        { mode: "quote-long-value", wpm: 101.2 },
      ],
      [
        { key: "mode", header: "mode", render: (row) => row.mode },
        {
          key: "wpm",
          header: "wpm",
          align: "right",
          render: (row) => row.wpm.toFixed(2),
        },
      ],
      options({ columns: 16 }),
    ).map(stripAnsi);

    expect(table[0]).toContain("mode");
    expect(table.join("\n")).toContain("101.20");
    expect(table.every((line) => cellWidth(line) <= 16)).toBe(true);

    const wide = renderTable(
      [{ a: "value" }],
      Array.from({ length: 15 }, (_, index) => ({
        key: String(index),
        header: String(index),
        render: () => "x",
      })),
      options({ columns: 40 }),
    ).map(stripAnsi);
    expect(wide.every((line) => cellWidth(line) <= 40)).toBe(true);
  });

  it("renders progress bars and histograms", () => {
    expect(stripAnsi(renderProgressBar(3, 6, 6, options()))).toBe("###---");
    expect(
      stripAnsi(
        renderHistogram(
          [
            { label: "60-69", count: 1 },
            { label: "70-79", count: 3 },
          ],
          options({ columns: 18 }),
        ).join("\n"),
      ),
    ).toContain("70-79");
    expect(
      renderHistogram(
        [
          { label: "wide界label", count: 1 },
          { label: "70-79", count: 3 },
        ],
        options({ columns: 40, color: true }),
      ).every((line) => cellWidth(stripAnsi(line)) <= 40),
    ).toBe(true);
    expect(renderHistogram([], options())).toEqual(["none yet"]);
  });

  it("renders calendar heatmaps and no-color output", () => {
    expect(
      renderCalendarHeatmap(
        [
          { day: "2026-06-28", value: 0 },
          { day: "2026-06-29", value: 1 },
          { day: "2026-06-30", value: 4 },
        ],
        options({ columns: 12 }),
      ),
    ).toEqual([". - @"]);
    expect(renderCalendarHeatmap([], options())).toEqual(["none yet"]);
    expect(renderFooter([{ key: "q", label: "quit" }], options())).toBe(
      "q quit",
    );
  });

  it("keeps protected footers visible at tiny heights", () => {
    expect(
      stripAnsi(
        renderScreenWithFooter(["body"], "q quit", {
          columns: 20,
          rows: 1,
          color: false,
        }),
      ),
    ).toBe("q quit");
    expect(
      stripAnsi(
        renderScreenWithFooter(["body"], "q quit", {
          columns: 20,
          rows: 2,
          color: false,
        }),
      ),
    ).toBe("body\nq quit");
    expect(
      stripAnsi(
        renderScreenWithFooter(["body"], "q quit", {
          columns: 20,
          rows: 3,
          color: false,
        }),
      ),
    ).toBe("body\n\nq quit");
  });
});

function options(
  overrides: Partial<Parameters<typeof renderFooter>[1]> = {},
): Parameters<typeof renderFooter>[1] {
  return {
    columns: 80,
    color: false,
    ...overrides,
  };
}
