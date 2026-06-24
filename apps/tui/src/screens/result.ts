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
  const columns = Math.max(options.columns ?? 80, 1);
  const lines =
    result === null
      ? ["Monkeytype TUI", "", "No result yet."]
      : fitLines(
          [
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
            "c continue  enter/tab redo  s stats  m menu  esc/ctrl+c quit",
          ],
          columns,
        );

  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}

function fitLines(lines: string[], columns: number): string[] {
  return lines.flatMap((line) => wrapPlainLine(line, columns));
}

function wrapPlainLine(line: string, columns: number): string[] {
  if (line.length <= columns) return [line];
  const wrapped: string[] = [];
  let current = "";
  for (const word of line.split(" ")) {
    if (word.length > columns) {
      if (current.length > 0) {
        wrapped.push(current);
        current = "";
      }
      for (let index = 0; index < word.length; index += columns) {
        wrapped.push(word.slice(index, index + columns));
      }
      continue;
    }
    const next = current.length === 0 ? word : `${current} ${word}`;
    if (next.length <= columns) {
      current = next;
    } else {
      wrapped.push(current);
      current = word;
    }
  }
  if (current.length > 0) wrapped.push(current);
  return wrapped.length > 0 ? wrapped : [line.slice(0, columns)];
}
