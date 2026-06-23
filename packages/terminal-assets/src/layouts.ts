import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveAssetPaths } from "./paths.js";
import {
  assertObject,
  assertString,
  AssetValidationError,
} from "./validation.js";

export type LayoutAsset = {
  name: string;
  type: string;
  keymapShowTopRow: boolean;
  matrixShowRightColumn: boolean;
  keys: Record<string, string[][]>;
};

const layoutCache = new Map<string, LayoutAsset>();

export async function listLayouts(): Promise<string[]> {
  const paths = await resolveAssetPaths();
  const files = await readdir(paths.layouts);
  return files
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.basename(file, ".json"))
    .sort();
}

export async function loadLayout(name: string): Promise<LayoutAsset> {
  if (layoutCache.has(name)) return layoutCache.get(name) as LayoutAsset;
  const paths = await resolveAssetPaths();
  const filePath = path.join(paths.layouts, `${name}.json`);
  const data = assertObject(JSON.parse(await readFile(filePath, "utf8")), name);
  const keys = validateKeys(data["keys"], name);
  const asset = {
    name,
    type: assertString(data["type"], `${name}.type`),
    keymapShowTopRow: data["keymapShowTopRow"] === true,
    matrixShowRightColumn: data["matrixShowRightColumn"] === true,
    keys,
  };
  layoutCache.set(name, asset);
  return asset;
}

function validateKeys(
  value: unknown,
  name: string,
): Record<string, string[][]> {
  const keys = assertObject(value, `${name}.keys`);
  const out: Record<string, string[][]> = {};
  for (const [row, entries] of Object.entries(keys)) {
    if (
      !Array.isArray(entries) ||
      !entries.every(
        (entry) =>
          Array.isArray(entry) &&
          entry.every((item) => typeof item === "string"),
      )
    ) {
      throw new AssetValidationError(`${name}.keys.${row} must be string[][]`);
    }
    out[row] = entries;
  }
  return out;
}
