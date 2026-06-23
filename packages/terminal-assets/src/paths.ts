import { access } from "node:fs/promises";
import path from "node:path";

export type AssetPaths = {
  repoRoot: string;
  staticRoot: string;
  languages: string;
  quotes: string;
  themesCss: string;
  themeConstants: string;
  layouts: string;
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
  return {
    repoRoot,
    staticRoot: path.join(repoRoot, "frontend", "static"),
    languages: path.join(repoRoot, "frontend", "static", "languages"),
    quotes: path.join(repoRoot, "frontend", "static", "quotes"),
    themesCss: path.join(repoRoot, "frontend", "static", "themes"),
    themeConstants: path.join(
      repoRoot,
      "frontend",
      "src",
      "ts",
      "constants",
      "themes.ts",
    ),
    layouts: path.join(repoRoot, "frontend", "static", "layouts"),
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
    staticRoot: assetRoot,
    languages: path.join(assetRoot, "languages"),
    quotes: path.join(assetRoot, "quotes"),
    themesCss: path.join(assetRoot, "themes"),
    themeConstants: path.join(assetRoot, "theme-constants", "themes.ts"),
    layouts: path.join(assetRoot, "layouts"),
  };
}

async function isPackagedAssetRoot(assetRoot: string): Promise<boolean> {
  const checks = await Promise.all([
    exists(path.join(assetRoot, "languages")),
    exists(path.join(assetRoot, "quotes")),
    exists(path.join(assetRoot, "themes")),
    exists(path.join(assetRoot, "layouts")),
    exists(path.join(assetRoot, "theme-constants", "themes.ts")),
  ]);
  return checks.every(Boolean);
}

async function findRepoRoot(start: string): Promise<string> {
  let current = path.resolve(start);
  while (true) {
    const candidate = path.join(current, "frontend", "static");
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
