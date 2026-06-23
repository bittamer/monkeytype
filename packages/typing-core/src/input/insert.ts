import type { CoreConfig } from "../config/schema.js";
import type { EngineEvent } from "../events/types.js";
import { graphemes } from "../unicode.js";
import { validateInsert } from "./validation.js";

export type InsertResult = {
  input: string;
  events: EngineEvent[];
};

export function insertText(
  config: CoreConfig,
  targetText: string,
  inputText: string,
  text: string,
  now: number,
): InsertResult {
  let input = inputText;
  const events: EngineEvent[] = [];

  for (const part of graphemes(text)) {
    const validation = validateInsert(config, targetText, input, part);
    if (!validation.accepted) {
      events.push({
        type: "inputRejected",
        at: now,
        text: part,
        inputValue: input,
        reason: validation.reason,
      });
      continue;
    }

    const charIndex = graphemes(input).length;
    const expected = graphemes(targetText)[charIndex];
    input += part;
    events.push({
      type: "inputAccepted",
      at: now,
      text: part,
      inputValue: input,
      charIndex,
      expected,
      correct: expected === part,
    });
  }

  return { input, events };
}
