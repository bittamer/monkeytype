export type GeneratedWords = {
  words: string[];
  source: "static" | "quote" | "custom" | "zen" | "practice";
  quoteId?: number;
  targetText?: string;
};

export function targetFromWords(words: string[]): string {
  return words.join(" ");
}

export function wordsFromText(text: string): string[] {
  return text.trim().split(/\s+/u).filter(Boolean);
}
