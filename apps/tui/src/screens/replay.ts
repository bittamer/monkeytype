import { colorize } from "../spike/ansi.js";
import { replayEventAt, replayLine } from "../replay.js";
import type { TuiReplayState } from "../state/contracts.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import { renderFooter, renderSection, truncateMiddle } from "./widgets.js";

export function renderReplayScreen(
  replay: TuiReplayState,
  options: RenderOptions,
): string {
  const lines = [colorize("Monkeytype TUI", "main", options), "Replay", ""];

  if (replay.result === null) {
    lines.push("No replay selected.");
  } else {
    const result = replay.result.result;
    lines.push(
      ...renderSection(
        "result",
        [
          `id ${replay.result.id}`,
          `mode ${result.mode} ${result.mode2}  ${result.language}`,
          `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
        ],
        options,
      ),
      "",
      ...renderSection("events", replayLines(replay, options), options),
    );
  }

  if (replay.status !== null) {
    lines.push("", colorize(replay.status, "sub", options));
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(
      [
        { key: "j/k", label: "step" },
        { key: "0/$", label: "jump" },
        { key: "esc", label: "back" },
        { key: "q", label: "quit" },
      ],
      options,
    ),
    options,
  );
}

function replayLines(replay: TuiReplayState, options: RenderOptions): string[] {
  if (replay.events.length === 0) return ["No replay events."];
  const cursor = Math.min(
    Math.max(replay.cursor, 0),
    Math.max(replay.events.length - 1, 0),
  );
  const baseAt = replayEventAt(replay.events[0]);
  const start = Math.max(Math.min(cursor - 2, replay.events.length - 5), 0);
  const visible = replay.events.slice(start, start + 5);
  return [
    `${cursor + 1}/${replay.events.length}`,
    ...visible.map((event, index) => {
      const absoluteIndex = start + index;
      const marker = absoluteIndex === cursor ? ">" : " ";
      return `${marker} ${truncateMiddle(replayLine(event, baseAt), Math.max(options.columns - 4, 1))}`;
    }),
  ];
}
