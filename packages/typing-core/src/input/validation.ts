import type { CoreConfig } from "../config/schema.js";
import { graphemes } from "../unicode.js";
import { currentWordInput } from "./word-navigation.js";

export type InputValidationResult =
  | { accepted: true }
  | { accepted: false; reason: "stopOnLetter" | "stopOnWord" | "finished" };

export function validateInsert(
  config: CoreConfig,
  targetText: string,
  inputText: string,
  text: string,
): InputValidationResult {
  const target = graphemes(targetText);
  const input = graphemes(inputText);
  if (
    input.length >= target.length &&
    config.mode !== "zen" &&
    config.mode !== "time"
  ) {
    return { accepted: false, reason: "finished" };
  }

  if (config.stopOnError === "letter") {
    const expected = target[input.length];
    if (expected !== undefined && text !== expected) {
      return { accepted: false, reason: "stopOnLetter" };
    }
  }

  if (config.stopOnError === "word" && text === " ") {
    const targetWord =
      targetText.split(" ")[currentWordIndexFromText(targetText, inputText)];
    if (
      targetWord !== undefined &&
      currentWordInput(inputText) !== targetWord
    ) {
      return { accepted: false, reason: "stopOnWord" };
    }
  }

  return { accepted: true };
}

function currentWordIndexFromText(
  targetText: string,
  inputText: string,
): number {
  const inputLength = graphemes(inputText).length;
  return graphemes(targetText)
    .slice(0, inputLength)
    .filter((part) => part === " ").length;
}
