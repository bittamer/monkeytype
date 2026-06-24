import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveAssetPaths } from "./paths.js";
import {
  assertObject,
  assertOptionalBoolean,
  assertOptionalString,
  assertOptionalStringPairArray,
  assertString,
  assertStringArray,
  AssetValidationError,
} from "./validation.js";

export type LanguageAsset = {
  name: string;
  words: string[];
  noLazyMode: boolean;
  orderedByFrequency: boolean;
  rightToLeft?: boolean;
  joiningScript?: boolean;
  additionalAccents?: [string, string][];
  bcp47?: string;
  originalPunctuation?: boolean;
  _comment?: string;
};

const languageCache = new Map<string, LanguageAsset>();

export async function listLanguages(): Promise<string[]> {
  const paths = await resolveAssetPaths();
  const files = await readdir(paths.languages);
  return files
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.basename(file, ".json"))
    .sort();
}

export async function loadLanguage(name: string): Promise<LanguageAsset> {
  if (languageCache.has(name)) return languageCache.get(name) as LanguageAsset;
  const paths = await resolveAssetPaths();
  const filePath = path.join(paths.languages, `${name}.json`);
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (isNotFoundError(error)) {
      throw new AssetValidationError(`Unknown language: ${name}`);
    }
    throw error;
  }
  const data = assertObject(JSON.parse(raw), name);
  const asset: LanguageAsset = {
    name: assertString(data["name"], `${name}.name`),
    words: assertStringArray(data["words"], `${name}.words`),
    noLazyMode: data["noLazyMode"] === true,
    orderedByFrequency: data["orderedByFrequency"] === true,
  };
  copyOptionalBoolean(asset, "rightToLeft", data["rightToLeft"], name);
  copyOptionalBoolean(asset, "joiningScript", data["joiningScript"], name);
  copyOptionalBoolean(
    asset,
    "originalPunctuation",
    data["originalPunctuation"],
    name,
  );
  const accents = assertOptionalStringPairArray(
    data["additionalAccents"],
    `${name}.additionalAccents`,
  );
  if (accents !== undefined) asset.additionalAccents = accents;
  const bcp47 = assertOptionalString(data["bcp47"], `${name}.bcp47`);
  if (bcp47 !== undefined) asset.bcp47 = bcp47;
  const comment = assertOptionalString(data["_comment"], `${name}._comment`);
  if (comment !== undefined) asset._comment = comment;
  languageCache.set(name, asset);
  return asset;
}

function copyOptionalBoolean(
  asset: LanguageAsset,
  key: "rightToLeft" | "joiningScript" | "originalPunctuation",
  value: unknown,
  name: string,
): void {
  const parsed = assertOptionalBoolean(value, `${name}.${key}`);
  if (parsed !== undefined) asset[key] = parsed;
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
