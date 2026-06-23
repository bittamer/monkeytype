import { describe, expect, it } from "vitest";
import {
  applyTerminalFunboxes,
  normalizeTerminalFunboxes,
  parseTerminalFunboxes,
} from "../modes/funbox.js";

describe("terminal funboxes", () => {
  it("normalizes supported funboxes and rejects unsupported ones", () => {
    expect(parseTerminalFunboxes("capitals,rot13,capitals")).toEqual([
      "capitals",
      "rot13",
    ]);
    expect(() => normalizeTerminalFunboxes(["mirror"])).toThrow(
      "Unsupported terminal funbox: mirror",
    );
  });

  it("applies deterministic word transforms", () => {
    expect(
      applyTerminalFunboxes({
        words: ["hello", "world"],
        funboxes: ["capitals", "rot13"],
      }).words,
    ).toEqual(["Uryyb", "Jbeyq"]);
    expect(
      applyTerminalFunboxes({
        words: ["ab"],
        funboxes: ["backwards", "ddoouubblleedd"],
      }).words,
    ).toEqual(["bbaa"]);
  });

  it("supports nospace target text", () => {
    expect(
      applyTerminalFunboxes({
        words: ["one", "two"],
        funboxes: ["nospace"],
      }),
    ).toEqual({
      words: ["one", "two"],
      targetText: "onetwo",
    });
  });
});
