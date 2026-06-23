import type { CoreConfig } from "../config/schema.js";
import type { EventLog } from "../events/types.js";
import type { TypingResult } from "./result-types.js";
import type { GeneratedWords } from "./wordset.js";

export type EngineStatus = "idle" | "running" | "complete" | "failed";

export type EngineState = {
  status: EngineStatus;
  config: CoreConfig;
  words: string[];
  target: string;
  input: string;
  currentWordIndex: number;
  startedAt: number | null;
  endedAt: number | null;
  restartCount: number;
  eventLog: EventLog;
  generated: GeneratedWords;
  result: TypingResult | null;
  invalidReason: string | null;
};

export type EngineSnapshot = EngineState;
