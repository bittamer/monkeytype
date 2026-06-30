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
});
