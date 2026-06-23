import type { CoreConfig } from "../config/schema.js";
import type { GeneratedWords } from "./wordset.js";

const FALLBACK_WORDS = [
  "the",
  "quick",
  "brown",
  "fox",
  "jumps",
  "over",
  "lazy",
  "dog",
  "steady",
  "hands",
];

export type WordGeneratorOptions = {
  words?: string[];
};

export function generateWords(
  config: CoreConfig,
  options: WordGeneratorOptions = {},
): GeneratedWords {
  const sourceWords = options.words ?? FALLBACK_WORDS;
  const wordCount = config.mode === "words" ? config.mode2 : sourceWords.length;
  return {
    words: sourceWords.slice(0, Math.max(wordCount, 1)),
    source: "static",
  };
}
