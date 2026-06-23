import type { EngineEvent } from "../events/types.js";
import { graphemes } from "../unicode.js";
import { deleteLastWord } from "./word-navigation.js";

export function deleteBackward(
  inputText: string,
  now: number,
): {
  input: string;
  event: EngineEvent;
} {
  const parts = graphemes(inputText);
  parts.pop();
  const input = parts.join("");
  return {
    input,
    event: { type: "delete", at: now, inputValue: input, granularity: "char" },
  };
}

export function deleteBackwardWord(
  inputText: string,
  now: number,
): {
  input: string;
  event: EngineEvent;
} {
  const input = deleteLastWord(inputText);
  return {
    input,
    event: { type: "delete", at: now, inputValue: input, granularity: "word" },
  };
}
