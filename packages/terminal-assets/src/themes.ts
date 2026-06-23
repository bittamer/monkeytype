import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveAssetPaths } from "./paths.js";
import { AssetValidationError } from "./validation.js";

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
  hasCss: boolean;
  cssPath: string | null;
};

let themeCache: Map<string, TerminalTheme> | undefined;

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

export async function loadThemeCss(name: string): Promise<string | null> {
  const theme = await loadTheme(name);
  if (theme.cssPath === null) return null;
  return readFile(theme.cssPath, "utf8");
}

async function loadThemeIndex(): Promise<Map<string, TerminalTheme>> {
  if (themeCache !== undefined) return themeCache;
  const paths = await resolveAssetPaths();
  const constants = await readFile(paths.themeConstants, "utf8");
  const cssNames = new Set(
    (await readdir(paths.themesCss))
      .filter((file) => file.endsWith(".css"))
      .map((file) => path.basename(file, ".css")),
  );
  themeCache = parseThemes(constants, cssNames, paths.themesCss);
  return themeCache;
}

function parseThemes(
  source: string,
  cssNames: Set<string>,
  cssRoot: string,
): Map<string, TerminalTheme> {
  const start = source.indexOf("export const themes");
  const end = source.indexOf("export type ThemeWithName");
  if (start === -1 || end === -1) {
    throw new AssetValidationError("Unable to locate theme constants");
  }
  const body = source.slice(start, end);
  const themes = new Map<string, TerminalTheme>();
  const entryRegex =
    /(?<rawName>"[^"]+"|[A-Za-z0-9_]+):\s*\{(?<body>[\s\S]*?)\n {2}\}/g;
  for (const match of body.matchAll(entryRegex)) {
    const groups = match.groups;
    if (groups === undefined) continue;
    const rawName = groups["rawName"];
    const rawBody = groups["body"];
    if (rawName === undefined || rawBody === undefined) continue;
    const name = normalizeThemeName(rawName);
    const values = parseThemeBody(rawBody);
    const hasCss = values["hasCss"] === "true";
    validateThemeCss(name, hasCss, cssNames);
    themes.set(name, {
      name,
      bg: readColor(values, "bg", name),
      main: readColor(values, "main", name),
      caret: readColor(values, "caret", name),
      sub: readColor(values, "sub", name),
      subAlt: readColor(values, "subAlt", name),
      text: readColor(values, "text", name),
      error: readColor(values, "error", name),
      errorExtra: readColor(values, "errorExtra", name),
      colorfulError: readColor(values, "colorfulError", name),
      colorfulErrorExtra: readColor(values, "colorfulErrorExtra", name),
      hasCss,
      cssPath: cssNames.has(name) ? path.join(cssRoot, `${name}.css`) : null,
    });
  }
  if (themes.size === 0) {
    throw new AssetValidationError("No themes parsed from constants");
  }
  return themes;
}

function validateThemeCss(
  name: string,
  hasCss: boolean,
  cssNames: Set<string>,
): void {
  if (hasCss !== cssNames.has(name)) {
    throw new AssetValidationError(
      `${name}.hasCss does not match static theme css`,
    );
  }
}

function normalizeThemeName(rawName: string): string {
  return rawName.startsWith('"') ? rawName.slice(1, -1) : rawName;
}

function parseThemeBody(body: string): Record<string, string> {
  const values: Record<string, string> = {};
  const valueRegex =
    /(?<key>[A-Za-z]+):\s*(?<value>true|false|"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})")/g;
  for (const match of body.matchAll(valueRegex)) {
    const groups = match.groups;
    if (groups === undefined) continue;
    const key = groups["key"];
    const value = groups["value"];
    if (key === undefined || value === undefined) continue;
    values[key] = value.replaceAll('"', "");
  }
  return values;
}

function readColor(
  values: Record<string, string>,
  key: keyof Omit<TerminalTheme, "name" | "hasCss" | "cssPath">,
  themeName: string,
): string {
  const value = values[key];
  if (
    value === undefined ||
    !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/u.test(
      value,
    )
  ) {
    throw new AssetValidationError(`${themeName}.${key} is not a hex color`);
  }
  return value;
}
