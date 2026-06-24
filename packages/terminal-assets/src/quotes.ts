import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveAssetPaths } from "./paths.js";
import {
  assertNumber,
  assertObject,
  assertOptionalString,
  assertString,
  AssetValidationError,
} from "./validation.js";

export type QuoteAsset = {
  id: number;
  text: string;
  source: string;
  length: number;
  britishText?: string;
  approvedBy?: string;
};

export type QuotesAsset = {
  language: string;
  groups: [number, number][];
  quotes: QuoteAsset[];
};

const quoteCache = new Map<string, QuotesAsset>();

export async function listQuoteLanguages(): Promise<string[]> {
  const paths = await resolveAssetPaths();
  const files = await readdir(paths.quotes);
  return files
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.basename(file, ".json"))
    .sort();
}

export async function loadQuotes(language: string): Promise<QuotesAsset> {
  const normalizedLanguage = quoteLanguageFromLanguage(language);
  if (quoteCache.has(normalizedLanguage)) {
    return quoteCache.get(normalizedLanguage) as QuotesAsset;
  }
  const paths = await resolveAssetPaths();
  const filePath = path.join(paths.quotes, `${normalizedLanguage}.json`);
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (isNotFoundError(error)) {
      throw new AssetValidationError(`Unknown quote language: ${language}`);
    }
    throw error;
  }
  const data = assertObject(JSON.parse(raw), normalizedLanguage);
  const quotesRaw = data["quotes"];
  if (!Array.isArray(quotesRaw)) {
    throw new AssetValidationError(
      `${normalizedLanguage}.quotes must be an array`,
    );
  }
  const groupsRaw = data["groups"];
  if (!Array.isArray(groupsRaw)) {
    throw new AssetValidationError(
      `${normalizedLanguage}.groups must be an array`,
    );
  }
  const fileLanguage = assertString(
    data["language"],
    `${normalizedLanguage}.language`,
  );
  if (fileLanguage !== normalizedLanguage) {
    throw new AssetValidationError(
      `${normalizedLanguage}.language must match filename`,
    );
  }
  const quotes = quotesRaw.map((quote, index) => validateQuote(quote, index));
  validateQuoteIds(quotes, normalizedLanguage);
  const groups = groupsRaw.map((group, index) => validateGroup(group, index));
  validateGroups(groups, normalizedLanguage);
  const asset = {
    language: fileLanguage,
    groups,
    quotes,
  };
  quoteCache.set(normalizedLanguage, asset);
  return asset;
}

export function quoteLanguageFromLanguage(language: string): string {
  const base = language.replace(/_\d+k$/u, "");
  if (base === "swiss_german") return "german";
  return base;
}

export async function pickQuote(input: {
  language: string;
  lengthGroup: number;
  seed?: number;
}): Promise<QuoteAsset> {
  const quotes = await loadQuotes(input.language);
  const group = quotes.groups[input.lengthGroup] ?? quotes.groups[0];
  if (group === undefined) {
    throw new AssetValidationError(`${input.language} has no quote groups`);
  }
  const candidates = quotes.quotes.filter(
    (quote) => quote.length >= group[0] && quote.length <= group[1],
  );
  if (candidates.length === 0) {
    throw new AssetValidationError(
      `${input.language} has no quotes for group ${input.lengthGroup}`,
    );
  }
  const seed = input.seed ?? 0;
  return candidates[Math.abs(seed) % candidates.length] as QuoteAsset;
}

function validateGroup(value: unknown, index: number): [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new AssetValidationError(`groups[${index}] must be [min, max]`);
  }
  const group: [number, number] = [
    assertNumber(value[0], `groups[${index}][0]`),
    assertNumber(value[1], `groups[${index}][1]`),
  ];
  if (group[0] > group[1]) {
    throw new AssetValidationError(`groups[${index}] min must be <= max`);
  }
  return group;
}

function validateQuote(value: unknown, index: number): QuoteAsset {
  const quote = assertObject(value, `quotes[${index}]`);
  const text = assertString(quote["text"], `quotes[${index}].text`);
  const length = assertNumber(quote["length"], `quotes[${index}].length`);
  if (length !== text.length) {
    throw new AssetValidationError(
      `quotes[${index}].length must match text length`,
    );
  }
  const asset: QuoteAsset = {
    id: assertNumber(quote["id"], `quotes[${index}].id`),
    text,
    source: assertString(quote["source"], `quotes[${index}].source`),
    length,
  };
  const britishText = assertOptionalString(
    quote["britishText"],
    `quotes[${index}].britishText`,
  );
  if (britishText !== undefined) asset.britishText = britishText;
  const approvedBy = assertOptionalString(
    quote["approvedBy"],
    `quotes[${index}].approvedBy`,
  );
  if (approvedBy !== undefined) asset.approvedBy = approvedBy;
  return asset;
}

function validateQuoteIds(quotes: QuoteAsset[], language: string): void {
  const ids = new Set<number>();
  for (const quote of quotes) {
    if (ids.has(quote.id)) {
      throw new AssetValidationError(
        `${language} has duplicate quote id ${quote.id}`,
      );
    }
    ids.add(quote.id);
  }
}

function validateGroups(groups: [number, number][], language: string): void {
  if (groups.length !== 4) {
    throw new AssetValidationError(`${language} must define 4 quote groups`);
  }
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index];
    const previous = groups[index - 1];
    if (group === undefined) continue;
    if (index === 0 && group[0] !== 0) {
      throw new AssetValidationError(`${language}.groups[0] must start at 0`);
    }
    if (previous !== undefined && group[0] !== previous[1] + 1) {
      throw new AssetValidationError(`${language}.groups must be contiguous`);
    }
  }
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
