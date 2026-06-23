import { graphemes } from "../unicode.js";

export function currentWordIndex(
  targetText: string,
  inputText: string,
): number {
  const target = graphemes(targetText);
  const inputLength = graphemes(inputText).length;
  const consumed = target.slice(0, Math.min(inputLength, target.length));
  return consumed.filter((part) => part === " ").length;
}

export function currentWordInput(inputText: string): string {
  const words = inputText.split(" ");
  return words[words.length - 1] ?? "";
}

export function deleteLastWord(inputText: string): string {
  const parts = graphemes(inputText);
  while (parts.length > 0 && parts[parts.length - 1] === " ") {
    parts.pop();
  }
  while (parts.length > 0 && parts[parts.length - 1] !== " ") {
    parts.pop();
  }
  return parts.join("");
}
