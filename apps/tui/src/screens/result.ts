import type { EngineSnapshot } from "@monkeytype/typing-core";
import { colorize } from "../spike/ansi.js";
import { renderScreen } from "./layout.js";
import { renderResultChart } from "./result-chart.js";
import type { RenderOptions } from "./types.js";

export type ResultRenderOptions = RenderOptions;

export type ResultScreenState = {
  tagsAvailable?: boolean;
  tagStatus?: string | null;
};

export function renderResultScreen(
  snapshot: EngineSnapshot,
  options: ResultRenderOptions,
  state: ResultScreenState = {},
): string {
  const result = snapshot.result;
  const lines =
    result === null
      ? ["Monkeytype TUI", "", "No result yet."]
      : [
          colorize("Monkeytype TUI", "main", options),
          "Result",
          "",
          ...resultLines(snapshot, options),
          "",
          ...(state.tagStatus === null || state.tagStatus === undefined
            ? []
            : [colorize(state.tagStatus, "sub", options), ""]),
          resultFooter(state.tagsAvailable === true),
        ];

  return renderScreen(lines, options);
}

function resultFooter(tagsAvailable: boolean): string {
  return [
    "c continue",
    "enter/tab redo",
    "s stats",
    ...(tagsAvailable ? ["# tags"] : []),
    "m menu",
    "esc/ctrl+c quit",
  ].join("  ");
}

function resultLines(
  snapshot: EngineSnapshot,
  options: ResultRenderOptions,
): string[] {
  const result = snapshot.result;
  if (result === null) return ["No result yet."];

  if (result.bailedOut || result.invalidReason !== null) {
    return [
      `invalid result  ${result.invalidReason ?? "bailedOut"}`,
      `duration ${result.durationSeconds.toFixed(2)}s`,
      `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
      `mode ${result.mode} ${result.mode2}  ${result.language}`,
      `funbox ${result.funboxes.length > 0 ? result.funboxes.join(", ") : "none"}`,
    ];
  }

  return [
    `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
    `consistency ${result.consistency.toFixed(2)}%  duration ${result.durationSeconds.toFixed(2)}s`,
    `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
    `mode ${result.mode} ${result.mode2}  ${result.language}`,
    `funbox ${result.funboxes.length > 0 ? result.funboxes.join(", ") : "none"}`,
    "",
    renderResultChart(result.chartData, options),
  ];
}
