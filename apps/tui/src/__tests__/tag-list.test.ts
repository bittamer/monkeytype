import { describe, expect, it } from "vitest";
import {
  formatTagListForEdit,
  normalizeTagList,
  parseTagListInput,
} from "../tag-list.js";

describe("tag list helpers", () => {
  it("normalizes tags consistently", () => {
    expect(normalizeTagList([" #Daily ", "Daily", "##Focus"])).toEqual([
      "Daily",
      "Focus",
    ]);
  });

  it("parses simple input and lossless JSON input", () => {
    expect(parseTagListInput("Daily, #Focus warmup")).toEqual([
      "Daily",
      "Focus",
      "warmup",
    ]);
    expect(parseTagListInput('["needs,escape","space tag"]')).toEqual([
      "needs,escape",
      "space tag",
    ]);
  });

  it("formats delimiter tags as JSON for lossless editing", () => {
    expect(formatTagListForEdit(["Daily", "Focus"])).toBe("Daily Focus");
    expect(formatTagListForEdit(["needs,escape", "space tag"])).toBe(
      '["needs,escape","space tag"]',
    );
  });

  it("caps tag count, truncates long names and parses newline input", () => {
    const manyTags = Array.from({ length: 25 }, (_, index) => `tag-${index}`);
    expect(normalizeTagList(manyTags)).toHaveLength(20);
    expect(normalizeTagList(["x".repeat(45)])).toEqual(["x".repeat(40)]);
    expect(parseTagListInput("Daily\nFocus\nDaily")).toEqual([
      "Daily",
      "Focus",
    ]);
  });
});
