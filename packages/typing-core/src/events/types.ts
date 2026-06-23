import type { CoreConfig } from "../config/schema.js";
import type { TypingResult } from "../test/result-types.js";

export type EngineEvent =
  | { type: "testStarted"; at: number }
  | {
      type: "inputAccepted";
      at: number;
      text: string;
      inputValue: string;
      charIndex: number;
      expected: string | undefined;
      correct: boolean;
    }
  | {
      type: "inputRejected";
      at: number;
      text: string;
      inputValue: string;
      reason: "stopOnLetter" | "stopOnWord" | "finished";
    }
  | {
      type: "delete";
      at: number;
      inputValue: string;
      granularity: "char" | "word";
    }
  | { type: "wordChanged"; at: number; wordIndex: number }
  | { type: "wordCommitted"; at: number; wordIndex: number; correct: boolean }
  | { type: "testFinished"; at: number }
  | { type: "testFailed"; at: number; reason: string }
  | { type: "resultBuilt"; at: number; result: TypingResult }
  | { type: "configChanged"; at: number; config: CoreConfig };

export type EventLog = EngineEvent[];
