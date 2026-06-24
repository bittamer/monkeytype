/// <reference types="node" />

import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  AssetValidationError,
  clearAssetPathCacheForTests,
  listLanguages,
  listQuoteLanguages,
  listThemes,
  loadLanguage,
  loadQuotes,
  loadTheme,
  pickQuote,
  quoteLanguageFromLanguage,
  resolveAssetPaths,
} from "../src/index.js";

describe("terminal assets", () => {
  afterEach(() => {
    clearAssetPathCacheForTests();
    delete process.env.MONKEYTYPE_TUI_ASSETS_DIR;
  });

  it("resolves repo-local asset paths", async () => {
    const paths = await resolveAssetPaths();

    expect(paths.languages).toContain(
      "packages/terminal-assets/assets/languages",
    );
    expect(paths.themes).toContain(
      "packages/terminal-assets/assets/themes.json",
    );
  });

  it("resolves packaged asset paths", async () => {
    const assetRoot = await mkdtemp(path.join(tmpdir(), "monkeytype-assets-"));
    await Promise.all(
      ["languages", "quotes"].map(
        async (directory) =>
          await mkdir(path.join(assetRoot, directory), { recursive: true }),
      ),
    );
    await writeFile(path.join(assetRoot, "themes.json"), "{}");
    process.env.MONKEYTYPE_TUI_ASSETS_DIR = assetRoot;

    const paths = await resolveAssetPaths();

    expect(paths.assetRoot).toBe(assetRoot);
    expect(paths.languages).toBe(path.join(assetRoot, "languages"));
    expect(paths.themes).toBe(path.join(assetRoot, "themes.json"));
  });

  it("lists and loads language word lists", async () => {
    await expect(listLanguages()).resolves.toContain("english");
    const english = await loadLanguage("english");

    expect(english.name).toBe("english");
    expect(english.words.slice(0, 5)).toEqual(["the", "be", "of", "and", "a"]);
  });

  it("loads all local asset indexes", async () => {
    const [languages, quoteLanguages, themes] = await Promise.all([
      listLanguages(),
      listQuoteLanguages(),
      listThemes(),
    ]);

    await Promise.all(
      languages.map(async (language) => await loadLanguage(language)),
    );
    await Promise.all(
      quoteLanguages.map(async (language) => await loadQuotes(language)),
    );
    await Promise.all(themes.map(async (theme) => await loadTheme(theme)));

    expect(languages.length).toBeGreaterThan(400);
    expect(quoteLanguages.length).toBeGreaterThan(80);
    expect(themes.length).toBe(187);
  });

  it("preserves optional language metadata and unusual filenames", async () => {
    const arabic = await loadLanguage("arabic");
    const german = await loadLanguage("german");
    const cpp = await loadLanguage("code_c++");

    expect(arabic).toMatchObject({
      rightToLeft: true,
      joiningScript: true,
      bcp47: "ar-SA",
    });
    expect(german.additionalAccents?.[0]).toEqual(["ä", "ae"]);
    expect(cpp).toMatchObject({
      name: "code_c++",
      noLazyMode: true,
    });
    expect(cpp.words).toContain("constexpr");
  });

  it("lists and picks quotes by length group", async () => {
    await expect(listQuoteLanguages()).resolves.toContain("english");
    const english = await loadQuotes("english");
    const quote = await pickQuote({ language: "english", lengthGroup: 0 });

    expect(english.groups[0]).toEqual([0, 100]);
    expect(quote.length).toBeLessThanOrEqual(100);
  });

  it("preserves quote metadata and normalizes language variants", async () => {
    const english = await loadQuotes("english_10k");
    const german = await loadQuotes("swiss_german_1k");
    const quote = await pickQuote({
      language: "swiss_german_1k",
      lengthGroup: 0,
    });

    expect(quoteLanguageFromLanguage("english_10k")).toBe("english");
    expect(quoteLanguageFromLanguage("swiss_german_1k")).toBe("german");
    expect(english.language).toBe("english");
    expect(german.language).toBe("german");
    expect(quote.length).toBeLessThanOrEqual(100);
    expect(english.quotes.some((item) => item.britishText !== undefined)).toBe(
      true,
    );
    expect(english.quotes.some((item) => item.approvedBy !== undefined)).toBe(
      true,
    );
  });

  it("loads terminal theme colors", async () => {
    await expect(listThemes()).resolves.toContain("9009");
    const theme = await loadTheme("9009");
    const serika = await loadTheme("serika_dark");
    const slambook = await loadTheme("slambook");
    const aurora = await loadTheme("aurora");

    expect(theme.bg).toBe("#eeebe2");
    expect(serika).toMatchObject({
      bg: "#323437",
      main: "#e2b714",
      sub: "#646669",
      text: "#d1d0c5",
    });
    expect(slambook.sub).toBe("#1c82adc4");
    expect(aurora.text).toBe("#fff");
  });

  it("throws clear validation errors for missing assets", async () => {
    await expect(loadLanguage("not_a_language")).rejects.toBeInstanceOf(
      AssetValidationError,
    );
    await expect(loadQuotes("not_a_quote_language")).rejects.toBeInstanceOf(
      AssetValidationError,
    );
    await expect(loadTheme("not_a_theme")).rejects.toBeInstanceOf(
      AssetValidationError,
    );
  });
});
