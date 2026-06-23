export type CharStats = {
  correct: number;
  incorrect: number;
  extra: number;
  missed: number;
};

export type CharBreakdown = CharStats & {
  allCorrect: number;
};

export type ChartData = {
  wpm: number[];
  raw: number[];
  errors: number[];
};
