import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadQuotes, type QuoteAsset } from "@monkeytype/terminal-assets";
import type { ResultStore } from "@monkeytype/local-user-data";
import { normalizeTagList } from "../tag-list.js";
import type {
  TuiContentStore,
  TuiFavoriteQuoteSummary,
  TuiHistoryStore,
  TuiSessionStore,
  TuiStatsExporter,
  TuiStatsSnapshot,
  TuiTagStore,
} from "../state/contracts.js";

export function loadStatsSnapshot(
  store: ResultStore | null,
  storagePath: string,
): TuiStatsSnapshot | null {
  if (store === null) return null;
  try {
    return {
      local: store.getLocalStats(),
      aggregate: store.getAggregateStats(),
      recentResults: store.listResults({ limit: 4 }),
      historyResults: store.listStatsResults(),
      personalBests: store.listPersonalBests(),
      activityDays: store.listActivityDays(84),
      weakWords: store.getWeakWords(10),
      wpmHistory: store.listWpmHistory(),
      wpmDistribution: store.getWpmDistribution({}, 10),
      tagSummaries: store.getTagSummaries(),
      storagePath,
    };
  } catch {
    return null;
  }
}

export function createHistoryStore(
  store: ResultStore | null,
  dataDir: string,
): TuiHistoryStore | undefined {
  if (store === null) return undefined;
  return {
    search: (options) => ({
      results: store.searchResults(options),
      totalCount: store.countResults(options),
    }),
    getResult: (id) => store.getResult(id),
    deleteResult: (id) => store.deleteResult(id),
    getReplayEvents: (id) => store.getReplayEvents(id),
    getPracticeWords: (id) => store.getPracticeWords(id),
    exportResult: async (id) => {
      const result = store.getResult(id);
      if (result === null) return { ok: false, error: "result not found" };
      return await writeExport(
        dataDir,
        `result-${safeFilePart(id)}.json`,
        `${JSON.stringify(result, null, 2)}\n`,
      );
    },
    exportResults: async (filter, format = "json") =>
      await writeExport(
        dataDir,
        `history-${safeFilePart(new Date().toISOString())}.${format}`,
        store.exportResults(filter, format),
      ),
  };
}

export function createStatsExporter(
  store: ResultStore | null,
  dataDir: string,
): TuiStatsExporter | undefined {
  if (store === null) return undefined;
  return async () =>
    await writeExport(
      dataDir,
      `stats-${safeFilePart(new Date().toISOString())}.json`,
      `${JSON.stringify(statsSummaryExport(store), null, 2)}\n`,
    );
}

export function statsSummaryExport(
  store: ResultStore,
): Record<string, unknown> {
  return {
    app: "monkeytype-tui",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    local: store.getLocalStats(),
    aggregate: store.getAggregateStats(),
    personalBests: store.listPersonalBests(),
    activityDays: store.listActivityDays(366),
    weakWords: store.getWeakWords(50),
    wpmHistory: store.listWpmHistory(),
    wpmDistribution: store.getWpmDistribution({}, 10),
    tagSummaries: store.getTagSummaries(),
  };
}

export function createTagStore(
  store: ResultStore | null,
): TuiTagStore | undefined {
  if (store === null) return undefined;
  return {
    listSummaries: () => store.getTagSummaries(),
    getResult: (id) => store.getResult(id),
    setResultTags: (id, tags) => store.setResultTags(id, tags),
    renameTag: (oldName, newName) => store.renameTag(oldName, newName),
    deleteTag: (name) => store.deleteTag(name),
  };
}

export function createContentStore(
  store: ResultStore | null,
): TuiContentStore | undefined {
  if (store === null) return undefined;
  return {
    listCustomTexts: (limit) => store.listCustomTexts(limit),
    saveCustomText: (input) => store.saveCustomText(input),
    getCustomText: (idOrName) => store.getCustomText(idOrName),
    deleteCustomText: (idOrName) => store.deleteCustomText(idOrName),
    listFavoriteQuotes: async (language) =>
      await favoriteQuoteSummaries(store, language),
    favoriteQuote: (language, quoteId) =>
      store.favoriteQuote(language, quoteId),
    unfavoriteQuote: (language, quoteId) =>
      store.unfavoriteQuote(language, quoteId),
    isFavoriteQuote: (language, quoteId) =>
      store.isFavoriteQuote(language, quoteId),
  };
}

export function createSessionStore(
  store: ResultStore | null,
): TuiSessionStore | undefined {
  if (store === null) return undefined;
  return {
    getActive: () => store.getActiveSession(),
    list: () => store.listSessions(20),
    create: (input) => store.createSession(input),
    complete: (id) => store.completeSession(id),
    getSummary: (id) => store.getSessionSummary(id),
  };
}

export function mergeTags(...groups: string[][]): string[] {
  return normalizeTagList(groups.flat());
}

export function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/gu, "_").slice(0, 80);
}

async function favoriteQuoteSummaries(
  store: ResultStore,
  language?: string,
): Promise<TuiFavoriteQuoteSummary[]> {
  const favorites = store.listFavoriteQuotes(language);
  const quoteAssets = new Map<string, QuoteAsset[] | null>();
  await Promise.all(
    [...new Set(favorites.map((favorite) => favorite.language))].map(
      async (favoriteLanguage) => {
        try {
          quoteAssets.set(
            favoriteLanguage,
            (await loadQuotes(favoriteLanguage)).quotes,
          );
        } catch {
          quoteAssets.set(favoriteLanguage, null);
        }
      },
    ),
  );
  return favorites.map((favorite) => {
    const quotes = quoteAssets.get(favorite.language) ?? null;
    const quote =
      quotes?.find((candidate) => candidate.id === favorite.quoteId) ?? null;
    return {
      ...favorite,
      source: quote?.source ?? null,
      length: quote?.length ?? null,
      preview: quote?.text ?? null,
      missing: quote === null,
    };
  });
}

async function writeExport(
  dataDir: string,
  filename: string,
  body: string,
): Promise<Awaited<ReturnType<TuiStatsExporter>>> {
  const exportsDir = path.join(dataDir, "exports");
  const exportPath = path.join(exportsDir, filename);
  try {
    await mkdir(exportsDir, { recursive: true });
    await writeFile(exportPath, body, "utf8");
  } catch (error) {
    return {
      ok: false,
      error: `export failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  return { ok: true, path: exportPath, bytes: Buffer.byteLength(body) };
}
