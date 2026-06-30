import type { EngineSnapshot } from "@monkeytype/typing-core";
import type { SessionSummary } from "@monkeytype/local-user-data";
import { colorize } from "../spike/ansi.js";
import { renderScreen, renderScreenWithFooter } from "./layout.js";
import { renderResultChart } from "./result-chart.js";
import type { RenderOptions } from "./types.js";

export type ResultRenderOptions = RenderOptions;

export type ResultScreenState = {
  tagsAvailable?: boolean;
  tagStatus?: string | null;
  sessionSummary?: SessionSummary | null;
  sessionActive?: boolean;
  quoteFavoriteAvailable?: boolean;
  quoteFavorited?: boolean;
};

export function renderResultScreen(
  snapshot: EngineSnapshot,
  options: ResultRenderOptions,
  state: ResultScreenState = {},
): string {
  const result = snapshot.result;
  if (result === null)
    return renderScreen(["Monkeytype TUI", "", "No result yet."], options);

  const lines = [
    colorize("Monkeytype TUI", "main", options),
    "Result",
    "",
    ...resultLines(snapshot, options),
    "",
    ...sessionLines(state.sessionSummary, state.sessionActive === true),
    ...(state.tagStatus === null || state.tagStatus === undefined
      ? []
      : [colorize(state.tagStatus, "sub", options), ""]),
  ];

  return renderScreenWithFooter(
    lines,
    resultFooter(
      state.tagsAvailable === true,
      state.sessionActive === true,
      state.quoteFavoriteAvailable === true,
      state.quoteFavorited === true,
      options,
    ),
    options,
  );
}

function resultFooter(
  tagsAvailable: boolean,
  sessionActive: boolean,
  quoteFavoriteAvailable: boolean,
  quoteFavorited: boolean,
  options: ResultRenderOptions,
): string {
  if (options.columns < 42) {
    return [
      "c continue",
      "enter redo",
      sessionActive ? "s summary" : "s stats",
      "q quit",
    ].join("  ");
  }
  return [
    "c continue",
    "enter/tab redo",
    sessionActive ? "s summary" : "s stats",
    "h history",
    "l library",
    ...(quoteFavoriteAvailable
      ? [quoteFavorited ? "f unfavorite" : "f favorite"]
      : []),
    ...(tagsAvailable
      ? ["p practice", "# tags", "d delete", "e export", "v replay"]
      : []),
    ...(sessionActive ? ["x end session"] : []),
    "m menu",
    "q quit",
    "esc/ctrl+c quit",
  ].join("  ");
}

function sessionLines(
  summary: SessionSummary | null | undefined,
  active: boolean,
): string[] {
  if (!active || summary === null || summary === undefined) return [];
  const planned = summary.session.plannedTests;
  const progress =
    planned === null
      ? `${summary.resultCount} tests`
      : `${summary.resultCount}/${planned} tests`;
  return [
    `session ${summary.session.name ?? summary.session.mode}  ${progress}  avg ${summary.averageWpm.toFixed(2)}  best ${summary.bestWpm.toFixed(2)}`,
    "",
  ];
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
