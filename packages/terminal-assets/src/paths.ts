import { access } from "node:fs/promises";
import path from "node:path";

export type AssetPaths = {
  repoRoot: string;
  assetRoot: string;
  languages: string;
  quotes: string;
  themes: string;
};

let cachedPaths: AssetPaths | undefined;

export async function resolveAssetPaths(
  start = process.cwd(),
): Promise<AssetPaths> {
  if (cachedPaths !== undefined) return cachedPaths;
  const overrideRoot = process.env["MONKEYTYPE_TUI_ASSETS_DIR"];
  if (overrideRoot !== undefined) {
    cachedPaths = await packagedAssetPaths(
      path.resolve(overrideRoot),
      "MONKEYTYPE_TUI_ASSETS_DIR",
    );
    return cachedPaths;
  }
  const repoRoot = await findRepoRoot(start);
  cachedPaths = repoAssetPaths(repoRoot);
  return cachedPaths;
}

export function clearAssetPathCacheForTests(): void {
  cachedPaths = undefined;
}

function repoAssetPaths(repoRoot: string): AssetPaths {
  const assetRoot = path.join(
    repoRoot,
    "packages",
    "terminal-assets",
    "assets",
  );
  return {
    repoRoot,
    assetRoot,
    languages: path.join(assetRoot, "languages"),
    quotes: path.join(assetRoot, "quotes"),
    themes: path.join(assetRoot, "themes.json"),
  };
}

async function packagedAssetPaths(
  assetRoot: string,
  label: string,
): Promise<AssetPaths> {
  if (!(await isPackagedAssetRoot(assetRoot))) {
    throw new Error(`${label} does not contain Monkeytype TUI assets`);
  }
  return {
    repoRoot: path.dirname(assetRoot),
    assetRoot,
    languages: path.join(assetRoot, "languages"),
    quotes: path.join(assetRoot, "quotes"),
    themes: path.join(assetRoot, "themes.json"),
  };
}

async function isPackagedAssetRoot(assetRoot: string): Promise<boolean> {
  const checks = await Promise.all([
    exists(path.join(assetRoot, "languages")),
    exists(path.join(assetRoot, "quotes")),
    exists(path.join(assetRoot, "themes.json")),
  ]);
  return checks.every(Boolean);
}

async function findRepoRoot(start: string): Promise<string> {
  let current = path.resolve(start);
  while (true) {
    const candidate = path.join(
      current,
      "packages",
      "terminal-assets",
      "assets",
    );
    if (await exists(candidate)) return current;
    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error(`Unable to find Monkeytype repo root from ${start}`);
    }
    current = parent;
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
