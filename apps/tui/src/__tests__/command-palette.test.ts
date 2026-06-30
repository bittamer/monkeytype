import { describe, expect, it } from "vitest";
import { renderCommandPaletteScreen } from "../screens/command-palette.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import {
  COMMAND_DEFINITIONS,
  matchCommands,
  type CommandDefinition,
} from "../state/commands.js";

describe("command palette", () => {
  it("ranks command matches by directness", () => {
    const commands: CommandDefinition[] = [
      {
        id: "openStats",
        title: "Alpha",
        group: "test",
        keywords: [],
      },
      {
        id: "startTest",
        title: "Open alpha",
        group: "navigation",
        keywords: [],
      },
    ];

    expect(matchCommands(commands, "alp").map((command) => command.id)).toEqual(
      ["openStats", "startTest"],
    );
    expect(matchCommands(COMMAND_DEFINITIONS, "quote")[0]?.id).toBe("quote");
    expect(matchCommands(COMMAND_DEFINITIONS, "history")[0]?.id).toBe(
      "openHistory",
    );
    expect(matchCommands(COMMAND_DEFINITIONS, "library")[0]?.id).toBe(
      "openLibrary",
    );
  });

  it("filters out non-matching commands", () => {
    expect(matchCommands(COMMAND_DEFINITIONS, "zzzzzz")).toEqual([]);
  });

  it("renders query, selected command and footer within terminal width", () => {
    const rendered = stripAnsi(
      renderCommandPaletteScreen(
        {
          palette: { query: "stat", cursor: 0, status: null },
          items: matchCommands(COMMAND_DEFINITIONS, "stat"),
        },
        { columns: 48, rows: 12, color: false },
      ),
    );

    expect(rendered).toContain("Command Palette");
    expect(rendered).toContain("query stat");
    expect(rendered).toContain("> Open stats");
    expect(rendered).toContain("up/down move");
    expect(rendered).toContain("enter run");
    expect(rendered.split("\n").every((line) => cellWidth(line) <= 48)).toBe(
      true,
    );
  });

  it("only advertises printable j/k movement before filtering", () => {
    const empty = stripAnsi(
      renderCommandPaletteScreen(
        {
          palette: { query: "", cursor: 0, status: null },
          items: COMMAND_DEFINITIONS.slice(0, 3).map((command) => ({
            ...command,
            score: 1,
          })),
        },
        { columns: 48, rows: 12, color: false },
      ),
    );
    const filtered = stripAnsi(
      renderCommandPaletteScreen(
        {
          palette: { query: "stat", cursor: 0, status: null },
          items: matchCommands(COMMAND_DEFINITIONS, "stat"),
        },
        { columns: 48, rows: 12, color: false },
      ),
    );

    expect(empty).toContain("j/k move");
    expect(empty).not.toContain("1-9 run");
    expect(filtered).toContain("up/down move");
    expect(filtered).toContain("bs edit");
    expect(filtered).not.toContain("j/k move");
  });
});
