import type { CoreConfig } from "../config/schema.js";
import type { CharStats, ChartData } from "../events/stat-types.js";

export type TypingResult = {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  keyConsistency: number | null;
  durationSeconds: number;
  charStats: CharStats;
  charTotal: number;
  chartData: ChartData;
  mode: CoreConfig["mode"];
  mode2: number;
  language: string;
  punctuation: boolean;
  numbers: boolean;
  difficulty: CoreConfig["difficulty"];
  blindMode: boolean;
  lazyMode: boolean;
  funboxes: string[];
  stopOnError: CoreConfig["stopOnError"];
  bailedOut: boolean;
  invalidReason: string | null;
};
