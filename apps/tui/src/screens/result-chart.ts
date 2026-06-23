import type { ChartData } from "@monkeytype/typing-core";
import { colorize } from "../spike/ansi.js";
import type { RenderOptions } from "./test.js";

const SPARK_CHARS = " .:-=+*#%@";

export function renderResultChart(
  chartData: ChartData,
  options: RenderOptions,
): string {
  const width = chartWidth(options.columns);
  if (chartData.wpm.length === 0) return "chart n/a";
  const wpm = downsampleSeries(chartData.wpm, width);
  const raw = downsampleSeries(chartData.raw, width);
  const errors = downsampleSeries(chartData.errors, width);
  const stats = seriesStats(chartData.wpm);
  return [
    `wpm ${colorize(renderSparkline(wpm), "main", options)}`,
    `raw ${colorize(renderSparkline(raw), "sub", options)}`,
    `err ${colorize(renderErrorMarks(errors), "error", options)}`,
    `min ${stats.min.toFixed(0)}  avg ${stats.avg.toFixed(0)}  max ${stats.max.toFixed(0)}`,
  ].join("\n");
}

export function renderSparkline(values: readonly number[]): string {
  if (values.length === 0) return "";
  const { min, max } = seriesStats(values);
  if (max === min) return SPARK_CHARS.at(-1)?.repeat(values.length) ?? "";
  return values
    .map((value) => {
      const index = Math.round(
        ((value - min) / (max - min)) * (SPARK_CHARS.length - 1),
      );
      return SPARK_CHARS[index] ?? SPARK_CHARS[0];
    })
    .join("");
}

export function renderErrorMarks(values: readonly number[]): string {
  return values.map((value) => (value > 0 ? "^" : " ")).join("");
}

export function downsampleSeries(
  values: readonly number[],
  width: number,
): number[] {
  if (values.length <= width) return [...values];
  const output: number[] = [];
  for (let index = 0; index < width; index++) {
    const start = Math.floor((index / width) * values.length);
    const end = Math.max(
      start + 1,
      Math.floor(((index + 1) / width) * values.length),
    );
    const bucket = values.slice(start, end);
    output.push(
      bucket.reduce((total, value) => total + value, 0) / bucket.length,
    );
  }
  return output;
}

export function seriesStats(values: readonly number[]): {
  min: number;
  avg: number;
  max: number;
} {
  if (values.length === 0) return { min: 0, avg: 0, max: 0 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const avg = values.reduce((total, value) => total + value, 0) / values.length;
  return { min, avg, max };
}

function chartWidth(columns: number): number {
  return Math.max(Math.min(Math.floor(columns) - 4, 72), 8);
}
