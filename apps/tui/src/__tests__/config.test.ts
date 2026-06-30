import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  defaultTuiConfig,
  loadTuiConfig,
  normalizeStoredConfig,
  resolveConfigPath,
  saveTuiConfig,
} from "../config.js";

describe("TUI config", () => {
  it("resolves Linux, macOS and env config paths", () => {
    expect(
      resolveConfigPath({
        platform: "linux",
        home: "/home/tester",
        env: {},
      }),
    ).toBe("/home/tester/.config/monkeytype-tui/config.json");
    expect(
      resolveConfigPath({
        platform: "linux",
        home: "/home/tester",
        env: { XDG_CONFIG_HOME: "/tmp/xdg" },
      }),
    ).toBe("/tmp/xdg/monkeytype-tui/config.json");
    expect(
      resolveConfigPath({
        platform: "darwin",
        home: "/Users/tester",
        env: {},
      }),
    ).toBe("/Users/tester/Library/Preferences/monkeytype-tui/config.json");
    expect(
      resolveConfigPath({
        platform: "win32",
        home: "C:\\Users\\tester",
        env: { APPDATA: "C:\\Users\\tester\\AppData\\Roaming" },
      }),
    ).toBe("C:\\Users\\tester\\AppData\\Roaming\\monkeytype-tui\\config.json");
    expect(
      resolveConfigPath({
        env: { MONKEYTYPE_TUI_CONFIG: "/tmp/custom.json" },
      }),
    ).toBe("/tmp/custom.json");
  });

  it("loads defaults, saves atomically, and reloads normalized config", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-"));
    const configPath = path.join(dir, "config.json");

    await expect(loadTuiConfig({ cliPath: configPath })).resolves.toMatchObject(
      {
        config: defaultTuiConfig,
        loaded: false,
        path: configPath,
      },
    );

    await saveTuiConfig(
      { ...defaultTuiConfig, mode: "time", time: 15 },
      configPath,
    );
    await expect(loadTuiConfig({ cliPath: configPath })).resolves.toMatchObject(
      {
        config: {
          mode: "time",
          time: 15,
        },
        loaded: true,
      },
    );

    await expect(readFile(configPath, "utf8")).resolves.toContain(
      '"app": "monkeytype-tui"',
    );
  });

  it("backs up malformed config and falls back to defaults", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "monkeytype-tui-"));
    const configPath = path.join(dir, "config.json");
    await writeFile(configPath, "{ nope", "utf8");

    const loaded = await loadTuiConfig({ cliPath: configPath });

    expect(loaded.config).toEqual(defaultTuiConfig);
    expect(loaded.loaded).toBe(false);
    expect(loaded.corruptPath).toContain("config.json.corrupt.");
  });

  it("normalizes partial and invalid stored config", () => {
    expect(
      normalizeStoredConfig({
        config: {
          mode: "time",
          time: 0,
          words: 25,
          quoteLength: 99,
          language: "english_1k",
          defaultResultTags: ["Daily", "Daily", " warmup ", "##Focus"],
          promptForTagsAfterTest: true,
          replaySaving: false,
          compactMode: true,
          maxWordRows: 99,
          unknown: true,
        },
      }),
    ).toMatchObject({
      mode: "time",
      time: 1,
      words: 25,
      quoteLength: 3,
      language: "english_1k",
      defaultResultTags: ["Daily", "warmup", "Focus"],
      promptForTagsAfterTest: true,
      replaySaving: false,
      compactMode: true,
      maxWordRows: 20,
    });
  });

  it("drops legacy fields without runtime behavior", () => {
    const config = normalizeStoredConfig({
      config: {
        quickRestart: "enter",
        showStatusBar: false,
        confirmQuit: false,
        layout: "dvorak",
      },
    });

    expect("quickRestart" in config).toBe(false);
    expect("showStatusBar" in config).toBe(false);
    expect("confirmQuit" in config).toBe(false);
    expect("layout" in config).toBe(false);
  });

  it("normalizes configurable keybindings", () => {
    expect(
      normalizeStoredConfig({
        config: {
          keybindings: {
            help: "F12",
            settings: "ctrl+g",
            commandPalette: "a",
          },
        },
      }).keybindings,
    ).toEqual({
      help: "f12",
      settings: "ctrl+g",
      commandPalette: defaultTuiConfig.keybindings.commandPalette,
    });
  });
});
