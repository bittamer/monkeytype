import { graphemes } from "@monkeytype/typing-core";

export const terminalFunboxes = [
  "capitals",
  "ALL_CAPS",
  "sPoNgEcAsE",
  "rot13",
  "backwards",
  "ddoouubblleedd",
  "nospace",
  "ascii",
  "specials",
  "binary",
  "hexadecimal",
] as const;

export type TerminalFunbox = (typeof terminalFunboxes)[number];

export function parseTerminalFunboxes(value: string): string[] {
  return normalizeTerminalFunboxes(value.split(","));
}

export function normalizeTerminalFunboxes(values: string[]): string[] {
  const allowed = new Set<string>(terminalFunboxes);
  const normalized = [
    ...new Set(values.map((value) => value.trim()).filter(Boolean)),
  ];
  const unsupported = normalized.filter((value) => !allowed.has(value));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported terminal funbox: ${unsupported.join(", ")}`);
  }
  return normalized;
}

export function applyTerminalFunboxes(input: {
  words: string[];
  targetText?: string;
  funboxes: string[];
}): { words: string[]; targetText?: string } {
  const funboxes = normalizeTerminalFunboxes(input.funboxes);
  if (funboxes.length === 0) {
    return {
      words: input.words,
      targetText: input.targetText,
    };
  }

  if (input.targetText !== undefined) {
    return {
      words: input.words.map((word) => transformWord(word, funboxes)),
      targetText: transformText(input.targetText, funboxes),
    };
  }

  const words = input.words.map((word) => transformWord(word, funboxes));
  return {
    words,
    targetText: funboxes.includes("nospace") ? words.join("") : undefined,
  };
}

function transformText(text: string, funboxes: string[]): string {
  const parts = text.split(/(\s+)/u);
  const transformed = parts.map((part) =>
    /^\s+$/u.test(part) ? part : transformWord(part, funboxes),
  );
  return funboxes.includes("nospace")
    ? transformed.join("").replace(/\s+/gu, "")
    : transformed.join("");
}

function transformWord(word: string, funboxes: string[]): string {
  return funboxes.reduce((current, funbox) => {
    switch (funbox) {
      case "capitals":
        return capitalize(current);
      case "ALL_CAPS":
        return current.toUpperCase();
      case "sPoNgEcAsE":
        return spongeCase(current);
      case "rot13":
        return rot13(current);
      case "backwards":
        return graphemes(current).reverse().join("");
      case "ddoouubblleedd":
        return graphemes(current)
          .map((part) => `${part}${part}`)
          .join("");
      case "nospace":
        return current;
      case "ascii":
        return graphemes(current)
          .map((part) => String(part.codePointAt(0) ?? 0))
          .join("-");
      case "specials":
        return current.replace(/[A-Za-z]/gu, (char) => specialFor(char));
      case "binary":
        return graphemes(current)
          .map((part) => (part.codePointAt(0) ?? 0).toString(2))
          .join("");
      case "hexadecimal":
        return graphemes(current)
          .map((part) => (part.codePointAt(0) ?? 0).toString(16))
          .join("");
      default:
        return current;
    }
  }, word);
}

function capitalize(word: string): string {
  const [first, ...rest] = graphemes(word);
  return first === undefined ? word : `${first.toUpperCase()}${rest.join("")}`;
}

function spongeCase(word: string): string {
  return graphemes(word)
    .map((part, index) =>
      index % 2 === 0 ? part.toLowerCase() : part.toUpperCase(),
    )
    .join("");
}

function rot13(word: string): string {
  return word.replace(/[A-Za-z]/gu, (char) => {
    const base = char >= "a" && char <= "z" ? 97 : 65;
    const code = char.charCodeAt(0);
    return String.fromCharCode(((code - base + 13) % 26) + base);
  });
}

function specialFor(char: string): string {
  const map: Record<string, string> = {
    a: "@",
    e: "3",
    i: "!",
    o: "0",
    s: "$",
    t: "+",
  };
  return map[char.toLowerCase()] ?? char;
}
