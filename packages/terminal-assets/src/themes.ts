import { readFile } from "node:fs/promises";
import { resolveAssetPaths } from "./paths.js";
import { assertObject, AssetValidationError } from "./validation.js";

export type TerminalTheme = {
  name: string;
  bg: string;
  main: string;
  caret: string;
  sub: string;
  subAlt: string;
  text: string;
  error: string;
  errorExtra: string;
  colorfulError: string;
  colorfulErrorExtra: string;
};

let themeCache: Map<string, TerminalTheme> | undefined;
const colorKeys = [
  "bg",
  "main",
  "caret",
  "sub",
  "subAlt",
  "text",
  "error",
  "errorExtra",
  "colorfulError",
  "colorfulErrorExtra",
] as const;

export async function listThemes(): Promise<string[]> {
  const themes = await loadThemeIndex();
  return [...themes.keys()].sort();
}

export async function loadTheme(name: string): Promise<TerminalTheme> {
  const themes = await loadThemeIndex();
  const theme = themes.get(name);
  if (theme === undefined) {
    throw new AssetValidationError(`Unknown theme: ${name}`);
  }
  return theme;
}

async function loadThemeIndex(): Promise<Map<string, TerminalTheme>> {
  if (themeCache !== undefined) return themeCache;
  const paths = await resolveAssetPaths();
  const data = assertObject(
    JSON.parse(await readFile(paths.themes, "utf8")),
    "themes",
  );
  themeCache = validateThemes(data);
  return themeCache;
}

function validateThemes(
  data: Record<string, unknown>,
): Map<string, TerminalTheme> {
  const themes = new Map<string, TerminalTheme>();
  for (const [name, value] of Object.entries(data)) {
    const rawTheme = assertObject(value, name);
    const theme: TerminalTheme = {
      name,
      bg: readColor(rawTheme, "bg", name),
      main: readColor(rawTheme, "main", name),
      caret: readColor(rawTheme, "caret", name),
      sub: readColor(rawTheme, "sub", name),
      subAlt: readColor(rawTheme, "subAlt", name),
      text: readColor(rawTheme, "text", name),
      error: readColor(rawTheme, "error", name),
      errorExtra: readColor(rawTheme, "errorExtra", name),
      colorfulError: readColor(rawTheme, "colorfulError", name),
      colorfulErrorExtra: readColor(rawTheme, "colorfulErrorExtra", name),
    };
    themes.set(name, theme);
  }
  if (themes.size === 0) {
    throw new AssetValidationError("No themes found");
  }
  return themes;
}

function readColor(
  values: Record<string, unknown>,
  key: (typeof colorKeys)[number],
  themeName: string,
): string {
  const value = values[key];
  if (
    typeof value !== "string" ||
    !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/u.test(
      value,
    )
  ) {
    throw new AssetValidationError(`${themeName}.${key} is not a hex color`);
  }
  return value;
}
