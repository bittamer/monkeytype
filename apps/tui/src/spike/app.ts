import readline from "node:readline";
import {
  loadLanguage,
  pickQuote,
  quoteLanguageFromLanguage,
} from "@monkeytype/terminal-assets";
import {
  TypingEngine,
  graphemes,
  wordsFromText,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import type { ReadStream, WriteStream } from "node:tty";
import { ansi } from "./ansi.js";
import { normalizeKeypress, type TerminalInputEvent } from "./input.js";
import { renderSpike } from "./render.js";

export type TuiArgs = {
  language: string;
  words: number;
  quoteLength: number | null;
};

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

  const engineOptions = await resolveEngineOptions(parseTuiArgs(options.argv));

  if (options.argv.includes("--self-test")) {
    const engine = new TypingEngine(engineOptions);
    const target = graphemes(engine.getState().target);
    engine.insertText(target.slice(0, -1).join(""), 0);
    engine.insertText(target.at(-1) ?? "", 12_000);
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
    engineOptions,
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
    "  monkeytype-tui --language english_1k --words 25",
    "  monkeytype-tui --quote-length short",
    "  monkeytype-tui --self-test  Render a completed non-interactive smoke test",
    "",
  ].join("\n");
}

async function runInteractive(
  options: SpikeTuiOptions & {
    engineOptions: TypingEngineOptions;
    stdin: ReadStream;
    stdout: WriteStream;
  },
): Promise<void> {
  const engine = new TypingEngine(options.engineOptions);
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
      engine.restart(optionsForRestart(engine), event.now);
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

export function parseTuiArgs(argv: string[]): TuiArgs {
  const args: TuiArgs = {
    language: "english",
    words: 4,
    quoteLength: null,
  };

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === "--language" && next !== undefined) {
      args.language = next;
      index++;
    } else if (arg === "--words" && next !== undefined) {
      args.words = parseInteger(next, args.words, 1);
      index++;
    } else if (arg === "--quote-length" && next !== undefined) {
      args.quoteLength = parseQuoteLength(next);
      index++;
    }
  }

  return args;
}

export async function resolveEngineOptions(
  args: TuiArgs,
): Promise<TypingEngineOptions> {
  if (args.quoteLength !== null) {
    const language = quoteLanguageFromLanguage(args.language);
    const quote = await pickQuote({
      language,
      lengthGroup: args.quoteLength,
      seed: 0,
    });
    return {
      generated: {
        words: wordsFromText(quote.text),
        source: "quote",
        quoteId: quote.id,
      },
      config: {
        mode: "quote",
        mode2: quote.id,
        language,
      },
    };
  }

  const language = await loadLanguage(args.language);
  return {
    words: language.words.slice(0, args.words),
    config: {
      mode: "words",
      mode2: args.words,
      language: language.name,
    },
  };
}

function optionsForRestart(engine: TypingEngine): TypingEngineOptions {
  const state = engine.getState();
  return {
    generated: state.generated,
    config: state.config,
  };
}

function parseQuoteLength(value: string): number {
  const named: Record<string, number> = {
    short: 0,
    medium: 1,
    long: 2,
    thicc: 3,
  };
  return named[value] ?? parseInteger(value, 0, 0);
}

function parseInteger(value: string, fallback: number, min: number): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(parsed, min);
}

function isInteractive(
  stdin: NodeJS.ReadStream,
  stdout: NodeJS.WriteStream,
): stdin is ReadStream {
  if (stdin.isTTY === undefined || stdout.isTTY === undefined) return false;
  return stdin.isTTY && stdout.isTTY;
}
