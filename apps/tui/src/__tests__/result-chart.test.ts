import { describe, expect, it } from "vitest";
import {
  downsampleSeries,
  renderErrorMarks,
  renderResultChart,
  renderSparkline,
  seriesStats,
} from "../screens/result-chart.js";
import { stripAnsi } from "../spike/ansi.js";

describe("TUI result chart", () => {
  it("renders sparkline, error marks and stats", () => {
    const chart = renderResultChart(
      {
        wpm: [20, 40, 60, 80],
        raw: [25, 45, 65, 85],
        errors: [0, 1, 0, 2],
      },
      { columns: 20, color: false },
    );

    expect(stripAnsi(chart)).toContain("wpm");
    expect(stripAnsi(chart)).toContain("err  ^ ^");
    expect(stripAnsi(chart)).toContain("min 20  avg 50  max 80");
  });

  it("downsamples wide series to terminal width", () => {
    expect(downsampleSeries([1, 2, 3, 4, 5, 6], 3)).toEqual([1.5, 3.5, 5.5]);
    expect(renderSparkline([1, 2, 3])).toHaveLength(3);
    expect(renderErrorMarks([0, 2, 0])).toBe(" ^ ");
    expect(seriesStats([1, 2, 6])).toEqual({ min: 1, avg: 3, max: 6 });
  });
});
