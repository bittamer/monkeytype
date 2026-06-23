import type { EngineSnapshot } from "@monkeytype/typing-core";
import { ansi, rgbBackground, serikaDarkTheme } from "../spike/ansi.js";

export type ResultRenderOptions = {
  color: boolean;
};

export function renderResultScreen(
  snapshot: EngineSnapshot,
  options: ResultRenderOptions,
): string {
  const result = snapshot.result;
  const lines =
    result === null
      ? ["Monkeytype TUI", "", "No result yet."]
      : [
          "Monkeytype TUI",
          "Result",
          "",
          `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
          `consistency ${result.consistency.toFixed(2)}%  duration ${result.durationSeconds.toFixed(2)}s`,
          `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
          `mode ${result.mode} ${result.mode2}  ${result.language}`,
          "",
          "enter/tab restart  esc/ctrl+c quit",
        ];

  const background = options.color ? rgbBackground(serikaDarkTheme.bg) : "";
  return `${ansi.clear}${background}${lines.join("\n")}${ansi.reset}`;
}
