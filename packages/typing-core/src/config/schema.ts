export type TestMode = "time" | "words" | "quote" | "custom" | "zen";
export type StopOnError = "off" | "word" | "letter";
export type Difficulty = "normal" | "expert" | "master";

export type CoreConfig = {
  mode: TestMode;
  mode2: number;
  language: string;
  punctuation: boolean;
  numbers: boolean;
  difficulty: Difficulty;
  stopOnError: StopOnError;
  blindMode: boolean;
  lazyMode: boolean;
  funboxes: string[];
};

export type CoreConfigInput = Partial<CoreConfig>;
