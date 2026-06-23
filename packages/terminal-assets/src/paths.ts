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
  const repoRoot = await findRepoRoot(start);
  cachedPaths = {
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
  return cachedPaths;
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
