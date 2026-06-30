import type { ResultFilter, ResultSort } from "@monkeytype/local-user-data";
import type { TypingResult } from "@monkeytype/typing-core";

export type ParsedHistoryFilter = {
  filter: ResultFilter;
  sort?: ResultSort;
  errors: string[];
};

const modes = new Set<TypingResult["mode"]>([
  "words",
  "time",
  "quote",
  "custom",
  "zen",
]);

const sorts = new Set<ResultSort>([
  "newest",
  "oldest",
  "wpmDesc",
  "wpmAsc",
  "accuracyDesc",
  "durationDesc",
]);

export function parseHistoryFilter(input: string): ParsedHistoryFilter {
  const filter: ResultFilter = {};
  const tags: string[] = [];
  const errors: string[] = [];
  let sort: ResultSort | undefined;

  for (const token of tokenizeFilter(input)) {
    const parsed = parseToken(token);
    if (parsed === null) {
      tags.push(normalizeTag(token));
      continue;
    }

    const [key, value] = parsed;
    switch (key) {
      case "mode":
        if (modes.has(value as TypingResult["mode"])) {
          filter.mode = value as TypingResult["mode"];
        } else {
          errors.push(`unknown mode ${value}`);
        }
        break;
      case "language":
      case "lang":
        filter.language = value;
        break;
      case "tag":
        tags.push(normalizeTag(value));
        break;
      case "min":
      case "minwpm":
      case "wpm":
        readNumber(value, key, errors, (number) => {
          filter.minWpm = number;
        });
        break;
      case "max":
      case "maxwpm":
        readNumber(value, key, errors, (number) => {
          filter.maxWpm = number;
        });
        break;
      case "acc":
      case "minacc":
        readNumber(value, key, errors, (number) => {
          filter.minAccuracy = number;
        });
        break;
      case "from":
        if (isDateLike(value)) {
          filter.dateFrom = value;
        } else {
          errors.push(`invalid from ${value}`);
        }
        break;
      case "to":
        if (isDateLike(value)) {
          filter.dateTo = value;
        } else {
          errors.push(`invalid to ${value}`);
        }
        break;
      case "pb":
        filter.pbOnly = readBoolean(value, key, errors);
        break;
      case "sort":
        if (sorts.has(value as ResultSort)) {
          sort = value as ResultSort;
        } else {
          errors.push(`unknown sort ${value}`);
        }
        break;
      default:
        errors.push(`unknown filter ${key}`);
        break;
    }
  }

  const normalizedTags = tags.map(normalizeTag).filter(Boolean);
  if (normalizedTags.length > 0) {
    filter.tags = [...new Set(normalizedTags)];
    filter.tagMatch = "all";
  }

  return { filter, sort, errors };
}

function parseToken(token: string): [string, string] | null {
  if (token.startsWith("#")) return ["tag", token.slice(1)];
  const separator = token.indexOf(":");
  if (separator === -1) return null;
  return [
    token.slice(0, separator).trim().toLowerCase(),
    unquoteTokenValue(token.slice(separator + 1).trim()),
  ];
}

function tokenizeFilter(input: string): string[] {
  const tokens: string[] = [];
  let token = "";
  let quote: '"' | "'" | null = null;
  let escaped = false;

  for (const char of input.trim()) {
    if (escaped) {
      token += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      token += char;
      escaped = true;
      continue;
    }
    if (quote !== null) {
      token += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      token += char;
      quote = char;
      continue;
    }
    if (/\s/u.test(char)) {
      if (token.length > 0) {
        tokens.push(token);
        token = "";
      }
      continue;
    }
    token += char;
  }

  if (token.length > 0) tokens.push(token);
  return tokens;
}

function unquoteTokenValue(value: string): string {
  if (value.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(value);
      return typeof parsed === "string" ? parsed : value;
    } catch {
      return value.slice(1, value.endsWith('"') ? -1 : undefined);
    }
  }
  if (value.startsWith("'")) {
    return value.slice(1, value.endsWith("'") ? -1 : undefined);
  }
  return value;
}

function readNumber(
  value: string,
  key: string,
  errors: string[],
  set: (value: number) => void,
): void {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    errors.push(`invalid ${key} ${value}`);
    return;
  }
  if (number < 0) {
    errors.push(`invalid ${key} ${value}`);
    return;
  }
  set(number);
}

function readBoolean(value: string, key: string, errors: string[]): boolean {
  const normalized = value.toLowerCase();
  if (["1", "true", "yes", "y", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "n", "off"].includes(normalized)) return false;
  errors.push(`invalid ${key} ${value}`);
  return false;
}

function normalizeTag(value: string): string {
  return value.trim().replace(/^#+/u, "");
}

function isDateLike(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/u.test(value)) return false;
  return !Number.isNaN(new Date(value).valueOf());
}
