import readline from "node:readline";
import { TypingEngine } from "@monkeytype/typing-core";
import type { ReadStream, WriteStream } from "node:tty";
import { ansi } from "./ansi.js";
import { normalizeKeypress, type TerminalInputEvent } from "./input.js";
import { renderSpike } from "./render.js";

export type SpikeTuiOptions = {
  argv: string[];
  stdin: NodeJS.ReadStream;
  stdout: NodeJS.WriteStream;
  stderr: NodeJS.WriteStream;
  now: () => number;
};

export async function runSpikeTui(options: SpikeTuiOptions): Promise<void> {
  if (options.argv.includes("--help")) {
    options.stdout.write(helpText());
    return;
  }

  if (options.argv.includes("--self-test")) {
    const engine = createDefaultEngine();
    engine.insertText("the quick brown fo", 0);
    engine.insertText("x", 12_000);
    options.stdout.write(
      `${renderSpike(engine.getState(), {
        columns: 80,
        color: false,
      })}\n`,
    );
    return;
  }

  if (!isInteractive(options.stdin, options.stdout)) {
    options.stderr.write(
      "monkeytype-tui needs an interactive TTY. Try --self-test for a non-interactive smoke test.\n",
    );
    process.exitCode = 1;
    return;
  }

  await runInteractive({
    ...options,
    stdin: options.stdin,
    stdout: options.stdout,
  });
}

function helpText(): string {
  return [
    "monkeytype-tui",
    "",
    "A Phase 0 terminal spike for Monkeytype.",
    "",
    "Usage:",
    "  monkeytype-tui              Start the interactive hardcoded words test",
    "  monkeytype-tui --self-test  Render a completed non-interactive smoke test",
    "",
  ].join("\n");
}

async function runInteractive(
  options: SpikeTuiOptions & { stdin: ReadStream; stdout: WriteStream },
): Promise<void> {
  const engine = createDefaultEngine();
  const render = (): void => {
    options.stdout.write(ansi.hideCursor);
    options.stdout.write(
      renderSpike(engine.getState(), {
        columns: options.stdout.columns ?? 80,
        color: options.stdout.hasColors(),
      }),
    );
  };
  const cleanup = (): void => {
    options.stdin.setRawMode(false);
    options.stdout.write(`${ansi.reset}${ansi.showCursor}\n`);
  };

  readline.emitKeypressEvents(options.stdin);
  options.stdin.setRawMode(true);
  options.stdin.resume();
  render();

  await new Promise<void>((resolve) => {
    const handleKeypress = (
      sequence: string | undefined,
      key: readline.Key,
    ): void => {
      const event = normalizeKeypress(sequence, key, options.now());
      if (handleEvent(engine, event)) {
        cleanup();
        options.stdin.off("keypress", handleKeypress);
        resolve();
        return;
      }
      render();
    };

    options.stdin.on("keypress", handleKeypress);
  });
}

function handleEvent(engine: TypingEngine, event: TerminalInputEvent): boolean {
  switch (event.type) {
    case "insert":
      engine.insertText(event.text, event.now);
      return false;
    case "deleteBackward":
      engine.deleteBackward(event.now);
      return false;
    case "restart":
      engine.restart(defaultEngineOptions(), event.now);
      return false;
    case "submit":
      engine.finish(event.now);
      return false;
    case "quit":
      return true;
    case "noop":
      return false;
    default:
      return false;
  }
}

function createDefaultEngine(): TypingEngine {
  return new TypingEngine(defaultEngineOptions());
}

function defaultEngineOptions(): ConstructorParameters<typeof TypingEngine>[0] {
  return {
    words: ["the", "quick", "brown", "fox"],
    config: { mode: "words", mode2: 4 },
  };
}

function isInteractive(
  stdin: NodeJS.ReadStream,
  stdout: NodeJS.WriteStream,
): stdin is ReadStream {
  if (stdin.isTTY === undefined || stdout.isTTY === undefined) return false;
  return stdin.isTTY && stdout.isTTY;
}
