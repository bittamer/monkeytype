import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { openResultStore } from "@monkeytype/local-user-data";
import { loadQuotes } from "@monkeytype/terminal-assets";
import { TypingEngine, type TypingResult } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import { defaultTuiConfig, loadTuiConfig } from "../config.js";
import { CliArgumentError } from "../modes/options.js";
import { resolveColorMode, stripAnsi } from "../spike/ansi.js";
import {
  parseTuiArgs,
  resolveEngineOptions,
  runSpikeTui,
  tuiVersion,
} from "../spike/app.js";
import { normalizeKeypress } from "../spike/input.js";
import { renderSpike } from "../spike/render.js";
import { cellWidth, graphemes } from "../spike/unicode.js";

describe("TUI core integration", () => {
  it("completes hardcoded words and reports WPM/accuracy", () => {
    const engine = new TypingEngine({
      words: ["abc", "de"],
      config: { mode: "words", mode2: 2 },
    });

    engine.insertText("abc d", 1_000);
    engine.insertText("e", 7_000);
    const snapshot = engine.getState();

    expect(snapshot.status).toBe("complete");
    expect(snapshot.result).toMatchObject({
      wpm: 12,
      rawWpm: 12,
      accuracy: 100,
      durationSeconds: 6,
      charStats: {
        correct: 6,
        incorrect: 0,
        extra: 0,
        missed: 0,
      },
    });
  });

  it("tracks incorrect characters", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("axc", 0);
    const stats = engine.getState().result;

    expect(stats?.accuracy).toBe(66.67);
    expect(stats?.charStats).toEqual({
      correct: 0,
      incorrect: 1,
      extra: 0,
      missed: 0,
    });
  });

  it("deletes by grapheme", () => {
    const engine = new TypingEngine({
      words: ["caféx"],
      config: { mode: "words", mode2: 1 },
    });

    engine.insertText("cafe\u0301", 0);
    engine.deleteBackward(1_000);

    expect(engine.getState().input).toBe("caf");
  });
});

describe("Phase 0 terminal helpers", () => {
  it("normalizes printable input and controls", () => {
    expect(normalizeKeypress("a", { name: "a" }, 10)).toEqual({
      type: "insert",
      text: "a",
      now: 10,
    });
    expect(normalizeKeypress(undefined, { name: "backspace" }, 11)).toEqual({
      type: "deleteBackward",
      granularity: "char",
      now: 11,
    });
    expect(normalizeKeypress(undefined, { name: "down" }, 11)).toEqual({
      type: "move",
      delta: 1,
      now: 11,
    });
    expect(normalizeKeypress(undefined, { name: "up" }, 11)).toEqual({
      type: "move",
      delta: -1,
      now: 11,
    });
    expect(normalizeKeypress(undefined, { ctrl: true, name: "r" }, 12)).toEqual(
      { type: "restart", now: 12 },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "w" }, 13)).toEqual(
      {
        type: "deleteBackward",
        granularity: "word",
        now: 13,
      },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "n" }, 13)).toEqual(
      {
        type: "move",
        delta: 1,
        now: 13,
      },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "p" }, 13)).toEqual(
      {
        type: "move",
        delta: -1,
        now: 13,
      },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "j" }, 14)).toEqual(
      { type: "insert", text: "\n", now: 14 },
    );
    expect(normalizeKeypress(undefined, { name: "f1" }, 15)).toEqual({
      type: "openHelp",
      now: 15,
    });
    expect(normalizeKeypress(undefined, { name: "f2" }, 16)).toEqual({
      type: "openSettings",
      now: 16,
    });
    expect(normalizeKeypress(undefined, { name: "escape" }, 16)).toEqual({
      type: "cancel",
      now: 16,
    });
    expect(normalizeKeypress(undefined, { ctrl: true, name: "c" }, 16)).toEqual(
      {
        type: "quit",
        now: 16,
      },
    );
    expect(normalizeKeypress(undefined, { ctrl: true, name: "k" }, 17)).toEqual(
      { type: "openCommandPalette", now: 17 },
    );
    expect(
      normalizeKeypress(undefined, { ctrl: true, name: "g" }, 18, {
        ...defaultTuiConfig.keybindings,
        settings: "ctrl+g",
      }),
    ).toEqual({ type: "openSettings", now: 18 });
  });

  it("resolves terminal color modes from stream capabilities", () => {
    expect(
      resolveColorMode("auto", {
        color: false,
        color256: false,
        colorDepth: 1,
      }),
    ).toBe("none");
    expect(
      resolveColorMode("auto", {
        color: true,
        color256: true,
        colorDepth: 8,
      }),
    ).toBe("256");
    expect(
      resolveColorMode("auto", {
        color: true,
        color256: true,
        colorDepth: 24,
      }),
    ).toBe("truecolor");
    expect(
      resolveColorMode("256", {
        color: true,
        color256: false,
        colorDepth: 8,
      }),
    ).toBe("none");
    expect(
      resolveColorMode("none", {
        color: true,
        color256: true,
        colorDepth: 24,
      }),
    ).toBe("none");
  });

  it("segments and measures common Unicode text", () => {
    expect(graphemes("e\u0301")).toEqual(["é"]);
    expect(cellWidth("abc")).toBe(3);
    expect(cellWidth("界")).toBe(2);
  });

  it("renders a non-blank terminal snapshot without ANSI when disabled", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });
    engine.insertText("ab", 0);
    engine.insertText("c", 3_000);

    const rendered = renderSpike(engine.getState(), {
      columns: 20,
      color: false,
    });

    expect(stripAnsi(rendered)).toContain("Monkeytype TUI");
    expect(stripAnsi(rendered)).toContain("Result");
    expect(stripAnsi(rendered)).toContain("wpm 12.00");
  });

  it("renders invalid too-short results without normal WPM metrics", () => {
    const engine = new TypingEngine({
      words: ["with", "the", "of"],
      config: { mode: "words", mode2: 3 },
    });
    engine.insertText("w", 1_000);
    engine.insertText("ith the of", 1_002);

    const rendered = stripAnsi(
      renderSpike(engine.getState(), {
        columns: 80,
        color: false,
      }),
    );

    expect(rendered).toContain("invalid result  tooShort");
    expect(rendered).not.toContain("66000");
  });
});

describe("TUI asset options", () => {
  it("parses language, word count, time and quote length flags", () => {
    expect(
      parseTuiArgs([
        "--language",
        "english_1k",
        "--words",
        "25",
        "--quote-length",
        "medium",
      ]),
    ).toMatchObject({
      overrides: {
        language: "english_1k",
        words: 25,
        quoteLength: 1,
        mode: "quote",
      },
    });
    expect(
      parseTuiArgs(["--time", "15", "--no-config", "--self-test"]),
    ).toMatchObject({
      noConfig: true,
      selfTest: true,
      overrides: {
        mode: "time",
        time: 15,
      },
    });
    expect(
      parseTuiArgs([
        "--theme",
        "9009",
        "--color-mode",
        "256",
        "--compact",
        "--max-word-rows",
        "3",
      ]),
    ).toMatchObject({
      overrides: {
        theme: "9009",
        colorMode: "256",
        compactMode: true,
        maxWordRows: 3,
      },
    });
    expect(() => parseTuiArgs(["--words", "nope"])).toThrow(
      "--words must be an integer",
    );
    expect(() => parseTuiArgs(["--color-mode", "nope"])).toThrow(
      "Invalid color mode: nope",
    );
    expect(parseTuiArgs(["--version"])).toMatchObject({ version: true });
  });

  it("rejects option tokens as string option values", () => {
    for (const argv of [
      ["--config", "--show-config"],
      ["--export-config", "--show-config"],
      ["--custom-text", "--self-test"],
    ]) {
      expect(() => parseTuiArgs(argv)).toThrow(CliArgumentError);
    }
    expect(parseTuiArgs(["--custom-text", "-dash words"])).toMatchObject({
      overrides: { customText: "-dash words" },
    });
  });

  it("parses local history and result flags", () => {
    expect(parseTuiArgs(["--history", "--history-limit", "5"])).toMatchObject({
      history: true,
      historyLimit: 5,
    });
    expect(parseTuiArgs(["--history-limit", "5"])).toMatchObject({
      history: true,
      historyLimit: 5,
    });
    expect(parseTuiArgs(["--result", "abc123"])).toMatchObject({
      resultId: "abc123",
    });
    expect(() => parseTuiArgs(["--history-limit", "0"])).toThrow(
      "--history-limit must be between 1 and 500",
    );
  });

  it("parses remaining mode flags", () => {
    expect(
      parseTuiArgs([
        "--mode",
        "custom",
        "--custom-text",
        "-dash words",
        "--save-custom-text",
        "daily",
      ]),
    ).toMatchObject({
      saveCustomTextName: "daily",
      overrides: {
        mode: "custom",
        customText: "-dash words",
      },
    });
    expect(parseTuiArgs(["--mode", "zen"])).toMatchObject({
      overrides: { mode: "zen" },
    });
    expect(parseTuiArgs(["--practice-missed", "result-1"])).toMatchObject({
      overrides: {
        mode: "custom",
        practiceMissed: true,
        practiceResultId: "result-1",
      },
    });
    expect(parseTuiArgs(["--favorite-quote", "12"])).toMatchObject({
      favoriteQuoteId: 12,
    });
    expect(parseTuiArgs(["--funbox", "capitals,rot13"])).toMatchObject({
      overrides: { funboxes: ["capitals", "rot13"] },
    });
    expect(parseTuiArgs(["--tag", "daily,practice"])).toMatchObject({
      history: true,
      historyTags: ["daily", "practice"],
      resultTags: [],
    });
    expect(parseTuiArgs(["--result-tag", "#daily,practice"])).toMatchObject({
      resultTags: ["daily", "practice"],
    });
    expect(parseTuiArgs(["--activity"])).toMatchObject({ activity: true });
    expect(parseTuiArgs(["--xp"])).toMatchObject({ xp: true });
    expect(parseTuiArgs(["--weak-spots"])).toMatchObject({ weakSpots: true });
    expect(parseTuiArgs(["--replay", "result-1"])).toMatchObject({
      replayResultId: "result-1",
    });
    expect(
      parseTuiArgs([
        "--export-history",
        "--export-format",
        "csv",
        "--export-output",
        "history.csv",
      ]),
    ).toMatchObject({
      exportHistory: true,
      exportFormat: "csv",
      exportOutputPath: "history.csv",
    });
    expect(parseTuiArgs(["--export-result", "result-1"])).toMatchObject({
      exportResultId: "result-1",
    });
    expect(parseTuiArgs(["--export-stats"])).toMatchObject({
      exportStats: true,
    });
    expect(() => parseTuiArgs(["--export-history", "--export-stats"])).toThrow(
      "Only one data export action can be used",
    );
    expect(() =>
      parseTuiArgs(["--export-history", "--export-config", "out.json"]),
    ).toThrow("Data export actions cannot be combined with other actions");
    expect(() =>
      parseTuiArgs(["--export-history", "--list-custom-texts"]),
    ).toThrow("Data export actions cannot be combined with other actions");
    expect(() => parseTuiArgs(["--export-history", "--history"])).toThrow(
      "Data export actions cannot be combined with other actions",
    );
    expect(parseTuiArgs(["--export-history", "--tag", "daily"])).toMatchObject({
      exportHistory: true,
      historyTags: ["daily"],
    });
    expect(() => parseTuiArgs(["--export-format", "xml"])).toThrow(
      "Invalid export format: xml",
    );
    expect(() => parseTuiArgs(["--funbox", "mirror"])).toThrow(
      "Unsupported terminal funbox: mirror",
    );
  });

  it("rejects mutually exclusive result view actions", () => {
    for (const argv of [
      ["--activity", "--xp"],
      ["--result", "id", "--history"],
      ["--activity", "--history"],
      ["--replay", "id", "--weak-spots"],
    ]) {
      expect(() => parseTuiArgs(argv)).toThrow(
        "Only one result view action can be used",
      );
    }
    expect(parseTuiArgs(["--history", "--tag", "daily"])).toMatchObject({
      history: true,
      historyTags: ["daily"],
    });
    expect(parseTuiArgs(["--history", "--pb-only"])).toMatchObject({
      history: true,
      pbOnly: true,
    });
    expect(parseTuiArgs(["--history", "--min-wpm", "80"])).toMatchObject({
      history: true,
      minWpm: 80,
    });
  });

  it("rejects mutually exclusive config actions", () => {
    expect(parseTuiArgs(["--export-config", "out.json"])).toMatchObject({
      exportConfigPath: "out.json",
    });
    for (const argv of [
      ["--export-config", "out.json", "--import-config", "in.json"],
      ["--export-config", "out.json", "--show-config"],
      ["--save-config", "--show-config"],
    ]) {
      expect(() => parseTuiArgs(argv)).toThrow(
        "Only one config action can be used",
      );
    }
    expect(() =>
      parseTuiArgs(["--no-config", "--import-config", "in.json"]),
    ).toThrow("--no-config cannot be used with --import-config");
  });

  it("resolves language words into core engine options", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "words",
      language: "english_1k",
      words: 3,
    });

    expect(options.words).toHaveLength(3);
    expect(options.config).toMatchObject({
      mode: "words",
      mode2: 3,
      language: "english_1k",
    });
  });

  it("randomizes words, time and quotes with deterministic seeds", async () => {
    const wordsConfig = {
      ...defaultTuiConfig,
      mode: "words" as const,
      language: "english",
      words: 12,
    };
    const firstWords = await resolveEngineOptions(wordsConfig, { seed: 1 });
    const repeatedWords = await resolveEngineOptions(wordsConfig, { seed: 1 });
    const nextWords = await resolveEngineOptions(wordsConfig, { seed: 2 });

    expect(repeatedWords.words).toEqual(firstWords.words);
    expect(nextWords.words).not.toEqual(firstWords.words);

    const timeConfig = {
      ...defaultTuiConfig,
      mode: "time" as const,
      language: "english",
      time: 15,
    };
    const firstTime = await resolveEngineOptions(timeConfig, { seed: 3 });
    const nextTime = await resolveEngineOptions(timeConfig, { seed: 4 });

    expect(firstTime.words?.slice(0, 20)).not.toEqual(
      nextTime.words?.slice(0, 20),
    );

    const quoteConfig = {
      ...defaultTuiConfig,
      mode: "quote" as const,
      language: "english",
      quoteLength: 0 as const,
    };
    const firstQuote = await resolveEngineOptions(quoteConfig, { seed: 1 });
    const nextQuote = await resolveEngineOptions(quoteConfig, { seed: 2 });

    expect(firstQuote.generated?.source).toBe("quote");
    expect(nextQuote.generated?.source).toBe("quote");
    expect(nextQuote.generated?.quoteId).not.toBe(
      firstQuote.generated?.quoteId,
    );
  });

  it("reports missing assets as CLI argument errors", async () => {
    await expect(
      resolveEngineOptions({
        ...defaultTuiConfig,
        mode: "words",
        language: "not_a_language",
      }),
    ).rejects.toThrow("Unknown language: not_a_language");
    await expect(
      resolveEngineOptions({
        ...defaultTuiConfig,
        mode: "quote",
        language: "not_a_language",
      }),
    ).rejects.toThrow("Unknown quote language: not_a_language");
  });

  it("applies terminal funboxes to generated words", async () => {
    const options = await resolveEngineOptions(
      {
        ...defaultTuiConfig,
        mode: "words",
        words: 2,
        language: "english",
        funboxes: ["capitals", "rot13"],
      },
      { seed: 0 },
    );

    expect(options.config?.funboxes).toEqual(["capitals", "rot13"]);
    expect(options.words?.slice(0, 2)).toEqual(["Gur", "Or"]);
  });

  it("updates custom mode word count after nospace funbox", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "custom",
      customText: "alpha beta",
      funboxes: ["nospace"],
    });

    expect(options.config?.mode2).toBe(1);
    expect(options.generated?.targetText).toBe("alphabeta");
  });

  it("resolves time mode into an expanded language word set", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "time",
      time: 15,
      language: "english_1k",
    });

    expect(options.words?.length).toBeGreaterThanOrEqual(200);
    expect(options.config).toMatchObject({
      mode: "time",
      mode2: 15,
      language: "english_1k",
    });
  });

  it("resolves quote length into quote-generated words", async () => {
    const options = await resolveEngineOptions({
      ...defaultTuiConfig,
      mode: "quote",
      language: "english_1k",
      quoteLength: 0,
    });

    expect(options.generated?.source).toBe("quote");
    expect(options.config).toMatchObject({
      mode: "quote",
      language: "english",
    });
  });

  it("resolves custom, zen, favorite quote and practice modes", async () => {
    const quotes = await loadQuotes("english");
    const group = quotes.groups[0] as [number, number];
    const favorite = quotes.quotes.find(
      (quote) => quote.length >= group[0] && quote.length <= group[1],
    ) as (typeof quotes.quotes)[number];
    const store = await openResultStore({
      databasePath: await tempDb(),
      id: fixedIds(["custom-1", "result-1"]),
    });
    store.saveCustomText({ name: "daily", text: "saved custom text" });
    store.favoriteQuote("english", favorite.id);
    const saved = store.saveResult(result(), {
      practiceWords: ["missed", "words"],
    });

    await expect(
      resolveEngineOptions({
        ...defaultTuiConfig,
        mode: "custom",
        customText: "one\ntwo",
      }),
    ).resolves.toMatchObject({
      generated: {
        source: "custom",
        targetText: "one\ntwo",
      },
      config: { mode: "custom" },
    });
    await expect(
      resolveEngineOptions(
        {
          ...defaultTuiConfig,
          mode: "custom",
          customTextName: "daily",
        },
        { resultStore: store },
      ),
    ).resolves.toMatchObject({
      generated: { targetText: "saved custom text" },
    });
    await expect(
      resolveEngineOptions(
        {
          ...defaultTuiConfig,
          mode: "custom",
          practiceMissed: true,
          practiceResultId: saved.id,
        },
        { resultStore: store },
      ),
    ).resolves.toMatchObject({
      generated: {
        source: "practice",
        targetText: "missed words",
      },
    });
    await expect(
      resolveEngineOptions({
        ...defaultTuiConfig,
        mode: "zen",
      }),
    ).resolves.toMatchObject({
      generated: { source: "zen", targetText: "" },
      config: { mode: "zen" },
    });
    await expect(
      resolveEngineOptions(
        {
          ...defaultTuiConfig,
          mode: "quote",
          quoteLength: 0,
          favoriteQuotesOnly: true,
        },
        { resultStore: store },
      ),
    ).resolves.toMatchObject({
      generated: { source: "quote", quoteId: favorite.id },
    });

    store.close();
  });

  it("renders empty local history non-interactively", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdout = createBufferedStream();
    const stderr = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--history"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout,
        stderr,
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toBe("No local results.\n");
    expect(stderr.output()).toBe("");
  });

  it("prints concise CLI errors for missing assets and files", async () => {
    const invalidLanguageErr = createBufferedStream();
    const missingFileErr = createBufferedStream();
    const oldExitCode = process.exitCode;

    try {
      await runSpikeTui({
        argv: ["--no-config", "--self-test", "--language", "not_a_language"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: invalidLanguageErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(2);
      process.exitCode = undefined;
      await runSpikeTui({
        argv: ["--no-config", "--custom-text-file", "/no/such/file.txt"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: missingFileErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(2);
    } finally {
      process.exitCode = oldExitCode;
    }

    expect(invalidLanguageErr.output()).toBe(
      "Unknown language: not_a_language\n",
    );
    expect(missingFileErr.output()).toBe(
      "Custom text file not found: /no/such/file.txt\n",
    );
  });

  it("prints local filesystem errors without a stack trace", async () => {
    const dataDirParent = await mkdtemp(
      path.join(tmpdir(), "monkeytype-tui-data-parent-"),
    );
    const configDirParent = await mkdtemp(
      path.join(tmpdir(), "monkeytype-tui-config-parent-"),
    );
    const exportDir = await mkdtemp(
      path.join(tmpdir(), "monkeytype-tui-export-dir-"),
    );
    const dataFilePath = path.join(dataDirParent, "not-dir");
    const configFilePath = path.join(configDirParent, "not-dir");
    await writeFile(dataFilePath, "", "utf8");
    await writeFile(configFilePath, "", "utf8");

    const oldExitCode = process.exitCode;
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    const historyErr = createBufferedStream();
    const configErr = createBufferedStream();
    const exportErr = createBufferedStream();

    try {
      process.exitCode = undefined;
      process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataFilePath;
      await runSpikeTui({
        argv: ["--history"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: historyErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(1);

      process.exitCode = undefined;
      await runSpikeTui({
        argv: [
          "--config",
          path.join(configFilePath, "config.json"),
          "--save-config",
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: configErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(1);

      process.exitCode = undefined;
      process.env["MONKEYTYPE_TUI_DATA_DIR"] = await mkdtemp(
        path.join(tmpdir(), "monkeytype-tui-data-"),
      );
      await runSpikeTui({
        argv: ["--export-stats", "--export-output", exportDir],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: exportErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = oldExitCode;
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(historyErr.output()).toContain("Could not open local data store:");
    expect(configErr.output()).toContain("Could not load config:");
    expect(exportErr.output()).toContain("Could not write export:");
    for (const output of [
      historyErr.output(),
      configErr.output(),
      exportErr.output(),
    ]) {
      expect(output).not.toContain("Node.js");
      expect(output).not.toContain(" at async ");
    }
  });

  it("prints expanded help for local data and library actions", async () => {
    const helpOut = createBufferedStream();

    await runSpikeTui({
      argv: ["--help"],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: helpOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });

    expect(helpOut.output()).toContain("--export-history --export-format");
    expect(helpOut.output()).toContain("--save-custom-text warmup");
    expect(helpOut.output()).toContain("--practice-missed [RESULT_ID]");
    expect(helpOut.output()).toContain("--history --pb-only --min-wpm 80");
    expect(helpOut.output()).toContain("--result-tag tags newly saved");
    expect(helpOut.output()).toContain("CSV export is only supported");
    expect(helpOut.output()).not.toContain("--no-config --save-config");
  });

  it("prints version and forced self-test color", async () => {
    const versionOut = createBufferedStream();
    const colorOut = createBufferedStream();

    await runSpikeTui({
      argv: ["--version"],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: versionOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });
    await runSpikeTui({
      argv: [
        "--no-config",
        "--self-test",
        "--words",
        "5",
        "--color-mode",
        "truecolor",
      ],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: colorOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });

    expect(versionOut.output()).toBe(`${tuiVersion}\n`);
    expect(colorOut.output()).toContain("[38;2;");
  });

  it("prints plain self-test output without screen controls when stdout is not a TTY", async () => {
    const stdout = createBufferedStream();

    await runSpikeTui({
      argv: [
        "--no-config",
        "--self-test",
        "--words",
        "5",
        "--color-mode",
        "none",
      ],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout,
      stderr: createBufferedStream(),
      now: () => 0,
    });

    expect(stdout.output()).toContain("Monkeytype TUI");
    expect(stdout.output()).not.toContain("\x1b[");
  });

  it("quits interactive app with q and pauses stdin", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdin = createInteractiveInput("q");
    const stdout = createInteractiveOutput();
    const stderr = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--no-config", "--color-mode", "none"],
        stdin,
        stdout,
        stderr,
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdin.rawModes()).toEqual([true, false]);
    expect(stdin.wasPaused()).toBe(true);
    expect(stdout.output()).toContain("Dashboard");
    expect(stderr.output()).toBe("");
  });

  it("falls back when an interactive terminal reports zero dimensions", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdin = createInteractiveInput("q");
    const stdout = createInteractiveOutput();
    stdout.columns = 0;
    stdout.rows = 0;

    try {
      await runSpikeTui({
        argv: ["--no-config", "--color-mode", "none"],
        stdin,
        stdout,
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toContain("Dashboard");
    expect(stdout.output()).toContain("enter test");
  });

  it("cleans up raw mode when interactive startup fails", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdin = createInteractiveInput("", {
      resumeError: new Error("resume failed"),
    });
    const stdout = createInteractiveOutput();

    try {
      await expect(
        runSpikeTui({
          argv: ["--no-config", "--color-mode", "none"],
          stdin,
          stdout,
          stderr: createBufferedStream(),
          now: () => 0,
        }),
      ).rejects.toThrow("resume failed");
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdin.rawModes()).toEqual([true, false]);
    expect(stdin.wasPaused()).toBe(true);
    expect(stdout.output()).toContain("\u001b[?25h");
  });

  it("opens interactive history and quits with q", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdin = createInteractiveInput("hq");
    const stdout = createInteractiveOutput();
    const stderr = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--no-config", "--color-mode", "none"],
        stdin,
        stdout,
        stderr,
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toContain("History  0 results");
    expect(stderr.output()).toBe("");
  });

  it("runs an interactive command palette query and quits", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const stdin = createInteractiveInput("\u000bquote\nq");
    const stdout = createInteractiveOutput();
    const stderr = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--no-config", "--color-mode", "none"],
        stdin,
        stdout,
        stderr,
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toContain("Command Palette");
    expect(stdout.output()).toContain("query quote");
    expect(stdout.output()).toContain("current  quote");
    expect(stderr.output()).toBe("");
  });

  it("saves interactive results with default and CLI tags", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const configPath = path.join(dataDir, "config.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    await writeFile(
      configPath,
      `${JSON.stringify({
        app: "monkeytype-tui",
        schemaVersion: 1,
        config: {
          ...defaultTuiConfig,
          mode: "custom",
          customText: "abc",
          defaultResultTags: ["Default"],
        },
      })}\n`,
      "utf8",
    );

    try {
      let now = 0;
      await runSpikeTui({
        argv: [
          "--config",
          configPath,
          "--custom-text",
          "abc",
          "--result-tag",
          "Cli",
          "--color-mode",
          "none",
        ],
        stdin: createInteractiveInput("\nabcq"),
        stdout: createInteractiveOutput(),
        stderr: createBufferedStream(),
        now: () => {
          now += 1_000;
          return now;
        },
      });

      const store = await openResultStore();
      try {
        expect(store.listResults({ limit: 1 })[0]?.tags.sort()).toEqual([
          "Cli",
          "Default",
        ]);
      } finally {
        store.close();
      }
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }
  });

  it("can disable replay storage for interactive results", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const configPath = path.join(dataDir, "config.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    await writeFile(
      configPath,
      `${JSON.stringify({
        app: "monkeytype-tui",
        schemaVersion: 1,
        config: {
          ...defaultTuiConfig,
          mode: "custom",
          customText: "abc",
          replaySaving: false,
        },
      })}\n`,
      "utf8",
    );

    try {
      let now = 0;
      await runSpikeTui({
        argv: ["--config", configPath, "--color-mode", "none"],
        stdin: createInteractiveInput("\nabcq"),
        stdout: createInteractiveOutput(),
        stderr: createBufferedStream(),
        now: () => {
          now += 1_000;
          return now;
        },
      });

      const store = await openResultStore();
      try {
        const saved = store.listResults({ limit: 1 })[0];
        expect(saved).toBeDefined();
        expect(
          saved === undefined ? [] : store.getReplayEvents(saved.id),
        ).toEqual([]);
      } finally {
        store.close();
      }
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }
  });

  it("updates and persists settings through the interactive UI", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const configPath = path.join(dataDir, "config.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    await writeFile(
      configPath,
      `${JSON.stringify({
        app: "monkeytype-tui",
        schemaVersion: 1,
        config: defaultTuiConfig,
      })}\n`,
      "utf8",
    );
    const stdout = createInteractiveOutput();

    try {
      await runSpikeTui({
        argv: ["--config", configPath, "--color-mode", "none"],
        stdin: createInteractiveInput("g2jjj+\u001bq"),
        stdout,
        stderr: createBufferedStream(),
        now: () => 0,
      });

      await expect(
        loadTuiConfig({ cliPath: configPath }),
      ).resolves.toMatchObject({
        config: {
          maxWordRows: defaultTuiConfig.maxWordRows + 1,
        },
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toContain("Settings");
    expect(stdout.output()).toContain("max word rows 6");
  });

  it("associates interactive results with an active session", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const configPath = path.join(dataDir, "config.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    await writeFile(
      configPath,
      `${JSON.stringify({
        app: "monkeytype-tui",
        schemaVersion: 1,
        config: {
          ...defaultTuiConfig,
          mode: "custom",
          customText: "abc",
        },
      })}\n`,
      "utf8",
    );

    try {
      let now = 0;
      await runSpikeTui({
        argv: ["--config", configPath, "--color-mode", "none"],
        stdin: createInteractiveInput("pnabcxq"),
        stdout: createInteractiveOutput(),
        stderr: createBufferedStream(),
        now: () => {
          now += 1_000;
          return now;
        },
      });

      const store = await openResultStore();
      try {
        const session = store.listSessions(1)[0];
        expect(session).toMatchObject({
          name: "10 test session",
          plannedTests: 10,
        });
        expect(session?.completedAt).not.toBeNull();
        expect(
          session === undefined ? null : store.getSessionSummary(session.id),
        ).toMatchObject({
          resultCount: 1,
          bestWpm: expect.any(Number),
        });
      } finally {
        store.close();
      }
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }
  });

  it("prompts for and saves result tags after a saved test when configured", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const configPath = path.join(dataDir, "config.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    await writeFile(
      configPath,
      `${JSON.stringify({
        app: "monkeytype-tui",
        schemaVersion: 1,
        config: {
          ...defaultTuiConfig,
          mode: "custom",
          customText: "abc",
          promptForTagsAfterTest: true,
        },
      })}\n`,
      "utf8",
    );
    const stdout = createInteractiveOutput();

    try {
      let now = 0;
      await runSpikeTui({
        argv: [
          "--config",
          configPath,
          "--custom-text",
          "abc",
          "--color-mode",
          "none",
        ],
        stdin: createInteractiveInput("\nabcDaily\nsq"),
        stdout,
        stderr: createBufferedStream(),
        now: () => {
          now += 1_000;
          return now;
        },
      });

      const store = await openResultStore();
      try {
        const saved = store.listResults({ limit: 1 })[0];
        expect(saved?.tags).toEqual(["Daily"]);
        expect(store.getTagSummaries().map((tag) => tag.name)).toContain(
          "Daily",
        );
      } finally {
        store.close();
      }
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(stdout.output()).toContain("Tag Editor");
    expect(stdout.output()).toContain("Stats");
  });

  it("renders filtered local history and result detail", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const store = await openResultStore({
      id: fixedIds(["english-words", "spanish-words"]),
      now: fixedDates(),
    });
    store.saveResult(result({ language: "english", wpm: 70 }), {
      terminal: "xterm-256color",
      terminalColumns: 100,
      terminalRows: 40,
      tags: ["daily", "practice"],
    });
    store.saveResult(result({ language: "spanish", wpm: 80 }));
    store.close();
    const historyOut = createBufferedStream();
    const taggedHistoryOut = createBufferedStream();
    const detailOut = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--history", "--mode", "words", "--language", "english"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: historyOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--history", "--tag", "daily,practice"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: taggedHistoryOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--result", "english-words"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: detailOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(historyOut.output()).toContain("english-words");
    expect(historyOut.output()).not.toContain("spanish-words");
    expect(taggedHistoryOut.output()).toContain("english-words");
    expect(taggedHistoryOut.output()).not.toContain("spanish-words");
    expect(detailOut.output()).toContain("pb yes");
    expect(detailOut.output()).toContain("duration 30.00s");
    expect(detailOut.output()).toContain("terminal xterm-256color 100x40");
  });

  it("exports local history, result and stats through the CLI facade", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const exportDir = await mkdtemp(
      path.join(tmpdir(), "monkeytype-tui-export-"),
    );
    const historyJsonPath = path.join(exportDir, "history.json");
    const historyCsvPath = path.join(exportDir, "history.csv");
    const resultPath = path.join(exportDir, "result.json");
    const statsPath = path.join(exportDir, "stats.json");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const store = await openResultStore({
      id: fixedIds(["english-words", "spanish-words"]),
      now: fixedDates(),
    });
    store.saveResult(result({ language: "english", wpm: 70 }), {
      tags: ["daily", "comma,tag"],
    });
    store.saveResult(result({ language: "spanish", wpm: 80 }));
    store.close();

    try {
      await runSpikeTui({
        argv: [
          "--export-history",
          "--mode",
          "words",
          "--language",
          "english",
          "--tag",
          "daily",
          "--export-output",
          historyJsonPath,
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: [
          "--export-history",
          "--export-format",
          "csv",
          "--export-output",
          historyCsvPath,
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: [
          "--export-result",
          "english-words",
          "--export-output",
          resultPath,
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--export-stats", "--export-output", statsPath],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    const historyJson = await readFile(historyJsonPath, "utf8");
    const historyCsv = await readFile(historyCsvPath, "utf8");
    const resultJson = await readFile(resultPath, "utf8");
    const statsJson = await readFile(statsPath, "utf8");

    expect(historyJson).toContain("english-words");
    expect(historyJson).not.toContain("spanish-words");
    expect(historyCsv).toContain("id,createdAt,mode");
    expect(historyCsv).toContain('"comma,tag daily"');
    expect(resultJson).toContain('"id": "english-words"');
    expect(statsJson).toContain('"app": "monkeytype-tui"');
    expect(statsJson).toContain('"totalTests": 2');
  });

  it("renders local activity, XP, weak spots and replay", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const store = await openResultStore({
      id: fixedIds(["activity-result"]),
      now: fixedDates(),
    });
    store.saveResult(result({ accuracy: 100, durationSeconds: 30 }), {
      tags: ["daily"],
      practiceWords: ["missed"],
      eventLog: [{ type: "inputAccepted", at: 10, text: "m", correct: true }],
    });
    store.close();
    const activityOut = createBufferedStream();
    const xpOut = createBufferedStream();
    const weakOut = createBufferedStream();
    const replayOut = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--activity"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: activityOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--xp"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: xpOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--weak-spots"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: weakOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--replay", "activity-result"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: replayOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(activityOut.output()).toContain("Monkeytype TUI Activity");
    expect(activityOut.output()).toContain("streak 1");
    expect(xpOut.output()).toContain("40 xp");
    expect(weakOut.output()).toContain("missed  1");
    expect(replayOut.output()).toContain("0ms  inputAccepted m ok");
  });

  it("distinguishes funbox PB rows and missing replays", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const store = await openResultStore({
      id: fixedIds(["funbox-result"]),
      now: fixedDates(),
    });
    store.saveResult(result({ funboxes: ["rot13"] }));
    store.close();
    const historyOut = createBufferedStream();
    const replayOut = createBufferedStream();

    try {
      await runSpikeTui({
        argv: ["--history", "--pb-only"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: historyOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--replay", "missing-result"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: replayOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(historyOut.output()).toContain("funbox:rot13");
    expect(replayOut.output()).toBe("Result not found.\n");
  });

  it("saves and lists custom text through the CLI facade", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const filePath = path.join(dataDir, "custom.txt");
    await writeFile(filePath, "from file text", "utf8");
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;
    const saveOut = createBufferedStream();
    const dashSaveOut = createBufferedStream();
    const listOut = createBufferedStream();

    try {
      await runSpikeTui({
        argv: [
          "--custom-text-file",
          filePath,
          "--save-custom-text",
          "file-sample",
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: saveOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--custom-text", "-dash words", "--save-custom-text", "dash"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: dashSaveOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
      await runSpikeTui({
        argv: ["--list-custom-texts"],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: listOut,
        stderr: createBufferedStream(),
        now: () => 0,
      });
    } finally {
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(saveOut.output()).toContain("Custom text saved: file-sample");
    expect(dashSaveOut.output()).toContain("Custom text saved: dash");
    expect(listOut.output()).toContain("file-sample");
    expect(listOut.output()).toContain("dash");
    expect(listOut.output()).toContain("3 words");
    expect(listOut.output()).toContain("2 words");
  });

  it("prints concise errors for invalid saved custom text inputs", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-data-"));
    const oldDataDir = process.env["MONKEYTYPE_TUI_DATA_DIR"];
    const oldExitCode = process.exitCode;
    const emptyTextErr = createBufferedStream();
    const emptyNameErr = createBufferedStream();
    process.env["MONKEYTYPE_TUI_DATA_DIR"] = dataDir;

    try {
      process.exitCode = undefined;
      await runSpikeTui({
        argv: [
          "--no-config",
          "--save-custom-text",
          "edge-empty",
          "--custom-text",
          "",
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: emptyTextErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(2);

      process.exitCode = undefined;
      await runSpikeTui({
        argv: [
          "--no-config",
          "--save-custom-text",
          "",
          "--custom-text",
          "abc def",
        ],
        stdin: { isTTY: false } as NodeJS.ReadStream,
        stdout: createBufferedStream(),
        stderr: emptyNameErr,
        now: () => 0,
      });
      expect(process.exitCode).toBe(2);
    } finally {
      process.exitCode = oldExitCode;
      if (oldDataDir === undefined) {
        delete process.env["MONKEYTYPE_TUI_DATA_DIR"];
      } else {
        process.env["MONKEYTYPE_TUI_DATA_DIR"] = oldDataDir;
      }
    }

    expect(emptyTextErr.output()).toBe("Custom text is required\n");
    expect(emptyNameErr.output()).toBe("Custom text name is required\n");
    expect(emptyTextErr.output()).not.toContain("Error:");
    expect(emptyNameErr.output()).not.toContain("Error:");
    expect(emptyTextErr.output()).not.toContain("at ");
    expect(emptyNameErr.output()).not.toContain("at ");
  });

  it("exports, imports and prints normalized config through the CLI facade", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-config-"));
    const exportPath = path.join(dir, "export.json");
    const configPath = path.join(dir, "config.json");
    const savePath = path.join(dir, "save.json");
    const exportOut = createBufferedStream();
    const importOut = createBufferedStream();
    const showOut = createBufferedStream();
    const saveOut = createBufferedStream();

    await runSpikeTui({
      argv: [
        "--no-config",
        "--mode",
        "time",
        "--time",
        "15",
        "--export-config",
        exportPath,
      ],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: exportOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });
    await runSpikeTui({
      argv: ["--config", configPath, "--import-config", exportPath],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: importOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });
    await runSpikeTui({
      argv: ["--config", configPath, "--show-config"],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: showOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });
    await runSpikeTui({
      argv: ["--config", savePath, "--save-config", "--time", "17"],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: saveOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });
    await runSpikeTui({
      argv: [
        "--config",
        saveShowPath,
        "--save-config",
        "--show-config",
        "--time",
        "19",
      ],
      stdin: { isTTY: false } as NodeJS.ReadStream,
      stdout: saveShowOut,
      stderr: createBufferedStream(),
      now: () => 0,
    });

    await expect(readFile(exportPath, "utf8")).resolves.toContain(
      '"app": "monkeytype-tui"',
    );
    await expect(readFile(savePath, "utf8")).resolves.toContain('"time": 17');
    await expect(readFile(saveShowPath, "utf8")).resolves.toContain(
      '"time": 19',
    );
    expect(exportOut.output()).toContain("Config exported:");
    expect(importOut.output()).toContain("Config imported:");
    expect(showOut.output()).toContain('"mode": "time"');
    expect(showOut.output()).toContain('"time": 15');
    expect(showOut.output()).toContain('"commandPalette": "ctrl+k"');
    expect(saveOut.output()).toContain("Config saved:");
    expect(saveShowOut.output()).toContain('"time": 19');
  });
});

function createBufferedStream(): NodeJS.WriteStream & { output: () => string } {
  let output = "";
  return {
    isTTY: false,
    write(chunk: string | Uint8Array): boolean {
      output += chunk.toString();
      return true;
    },
    output: () => output,
  } as NodeJS.WriteStream & { output: () => string };
}

function createInteractiveInput(
  sequence: string,
  options: { resumeError?: Error } = {},
): InteractiveInput {
  const stream = new PassThrough() as unknown as InteractiveInput;
  const rawModes: boolean[] = [];
  let paused = false;
  const resume = stream.resume.bind(stream);
  const pause = stream.pause.bind(stream);
  stream.isTTY = true;
  stream.setRawMode = (enabled: boolean): InteractiveInput => {
    rawModes.push(enabled);
    return stream;
  };
  stream.resume = (): InteractiveInput => {
    if (options.resumeError !== undefined) throw options.resumeError;
    resume();
    setImmediate(() => {
      for (const key of Array.from(sequence)) {
        if (key === "\n") {
          stream.emit("keypress", undefined, { name: "return" });
        } else if (key === "\u001b") {
          stream.emit("keypress", undefined, { name: "escape" });
        } else if (key === "\u000b") {
          stream.emit("keypress", undefined, { ctrl: true, name: "k" });
        } else {
          stream.emit("keypress", key, { name: key });
        }
      }
    });
    return stream;
  };
  stream.pause = (): InteractiveInput => {
    paused = true;
    pause();
    return stream;
  };
  stream.rawModes = () => rawModes;
  stream.wasPaused = () => paused;
  return stream;
}

type InteractiveInput = NodeJS.ReadStream & {
  isTTY: boolean;
  setRawMode: (enabled: boolean) => InteractiveInput;
  rawModes: () => boolean[];
  wasPaused: () => boolean;
};

function createInteractiveOutput(): InteractiveOutput {
  const stream = new PassThrough() as unknown as InteractiveOutput;
  let output = "";
  stream.isTTY = true;
  stream.columns = 80;
  stream.rows = 24;
  stream.hasColors = () => false;
  stream.getColorDepth = () => 1;
  stream.write = (chunk: string | Uint8Array): boolean => {
    output += chunk.toString();
    return true;
  };
  stream.output = () => output;
  return stream;
}

type InteractiveOutput = NodeJS.WriteStream & {
  isTTY: boolean;
  columns: number;
  rows: number;
  hasColors: (count?: number) => boolean;
  getColorDepth: () => number;
  output: () => string;
};

function fixedIds(ids: string[]): () => string {
  let index = 0;
  return () => ids[index++] ?? `result-${index}`;
}

function fixedDates(): () => Date {
  let second = 0;
  return () => new Date(Date.UTC(2026, 5, 23, 0, 0, second++));
}

async function tempDb(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-db-"));
  return path.join(dir, "test.sqlite");
}

function result(overrides: Partial<TypingResult> = {}): TypingResult {
  return {
    wpm: 70,
    rawWpm: 72,
    accuracy: 98,
    consistency: 90,
    keyConsistency: null,
    durationSeconds: 30,
    charStats: {
      correct: 200,
      incorrect: 2,
      extra: 1,
      missed: 0,
    },
    charTotal: 203,
    chartData: {
      wpm: [70],
      raw: [72],
      errors: [2],
    },
    mode: "words",
    mode2: 50,
    language: "english",
    punctuation: false,
    numbers: false,
    difficulty: "normal",
    blindMode: false,
    lazyMode: false,
    funboxes: [],
    stopOnError: "off",
    bailedOut: false,
    invalidReason: null,
    ...overrides,
  };
}
