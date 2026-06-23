export type GeneratedWords = {
  words: string[];
  source: "static" | "quote" | "custom" | "zen";
  quoteId?: number;
};

export function targetFromWords(words: string[]): string {
  return words.join(" ");
}

export function wordsFromText(text: string): string[] {
  return text.trim().split(/\s+/u).filter(Boolean);
}
