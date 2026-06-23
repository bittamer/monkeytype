import type { EngineSnapshot } from "@monkeytype/typing-core";
import { ansi, background, colorize } from "../spike/ansi.js";
import { renderResultChart } from "./result-chart.js";
import type { RenderOptions } from "./test.js";

export type ResultRenderOptions = RenderOptions;

export function renderResultScreen(
  snapshot: EngineSnapshot,
  options: ResultRenderOptions,
): string {
  const result = snapshot.result;
  const lines =
    result === null
      ? ["Monkeytype TUI", "", "No result yet."]
      : [
          colorize("Monkeytype TUI", "main", options),
          "Result",
          "",
          `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
          `consistency ${result.consistency.toFixed(2)}%  duration ${result.durationSeconds.toFixed(2)}s`,
          `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
          `mode ${result.mode} ${result.mode2}  ${result.language}`,
          `funbox ${result.funboxes.length > 0 ? result.funboxes.join(", ") : "none"}`,
          "",
          renderResultChart(result.chartData, options),
          "",
          "enter/tab restart  esc/ctrl+c quit",
        ];

  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}
