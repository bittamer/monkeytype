import type {
  FavoriteQuote,
  ResultStore,
  SavedCustomText,
  SavedResult,
} from "@monkeytype/local-user-data";
import {
  loadQuotes,
  quoteLanguageFromLanguage,
  type QuoteAsset,
} from "@monkeytype/terminal-assets";
import { replayEventAt, replayLine } from "../replay.js";
import { renderResultChart } from "../screens/result-chart.js";
import { graphemes } from "../spike/unicode.js";

export function renderHistory(results: SavedResult[]): string {
  if (results.length === 0) return "No local results.\n";
  return [
    "Monkeytype TUI History",
    "",
    ...results.map(
      (saved) =>
        `${saved.id}  ${saved.createdAt}  ${saved.result.mode} ${saved.result.mode2}  ${saved.result.language}  ${saved.result.wpm.toFixed(2)} wpm  ${saved.result.accuracy.toFixed(2)}%  ${saved.xp} xp${saved.result.funboxes.length > 0 ? `  funbox:${saved.result.funboxes.join("+")}` : ""}${saved.isPb ? "  PB" : ""}${saved.tags.length > 0 ? `  #${saved.tags.join(" #")}` : ""}`,
    ),
    "",
  ].join("\n");
}

export function renderStoredResult(saved: SavedResult | null): string {
  if (saved === null) return "Result not found.\n";
  const result = saved.result;
  const chart = renderResultChart(result.chartData, {
    columns: saved.terminalColumns ?? 80,
    color: false,
  });
  return [
    "Monkeytype TUI Result",
    "",
    `id ${saved.id}`,
    `created ${saved.createdAt}`,
    `mode ${result.mode} ${result.mode2}  ${result.language}`,
    `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
    `consistency ${result.consistency.toFixed(2)}  key ${result.keyConsistency?.toFixed(2) ?? "n/a"}  duration ${result.durationSeconds.toFixed(2)}s`,
    `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
    `pb ${saved.isPb ? "yes" : "no"}`,
    `xp ${saved.xp}`,
    `tags ${saved.tags.length > 0 ? saved.tags.join(", ") : "none"}`,
    `funbox ${result.funboxes.length > 0 ? result.funboxes.join(", ") : "none"}`,
    `terminal ${saved.terminal ?? "unknown"} ${saved.terminalColumns ?? "?"}x${saved.terminalRows ?? "?"}`,
    "",
    chart,
    "",
  ].join("\n");
}

export function renderActivity(store: ResultStore): string {
  const stats = store.getLocalStats();
  const days = store.listActivityDays(30);
  return [
    "Monkeytype TUI Activity",
    "",
    `tests ${stats.totalTests}  xp ${stats.totalXp}  active days ${stats.activeDays}`,
    `streak ${stats.currentStreak}  best ${stats.bestStreak}  last ${stats.lastActivityDay ?? "none"}`,
    "",
    ...days.map(
      (day) =>
        `${day.day}  ${day.testCount} tests  ${day.seconds.toFixed(0)}s  ${day.xp} xp`,
    ),
    "",
  ].join("\n");
}

export function renderXp(store: ResultStore): string {
  const stats = store.getLocalStats();
  const events = store.listXpEvents(20);
  return [
    "Monkeytype TUI XP",
    "",
    `total ${stats.totalXp}  streak ${stats.currentStreak}/${stats.bestStreak}`,
    "",
    ...events.map(
      (event) =>
        `${event.createdAt}  ${event.resultId}  ${event.xp} xp  ${event.reason}`,
    ),
    "",
  ].join("\n");
}

export function renderWeakSpots(store: ResultStore): string {
  const weak = store.getWeakWords(20);
  if (weak.length === 0) return "No weak spots yet.\n";
  return [
    "Monkeytype TUI Weak Spots",
    "",
    ...weak.map((word) => `${word.word}  ${word.misses}`),
    "",
  ].join("\n");
}

export function renderReplay(store: ResultStore, resultId: string): string {
  if (store.getResult(resultId) === null) return "Result not found.\n";
  const events = store.getReplayEvents(resultId);
  if (events.length === 0) return "No replay events.\n";
  const baseAt = replayEventAt(events[0]);
  return [
    "Monkeytype TUI Replay",
    "",
    ...events.slice(0, 80).map((event) => replayLine(event, baseAt)),
    "",
  ].join("\n");
}

export function renderCustomTexts(texts: SavedCustomText[]): string {
  if (texts.length === 0) return "No saved custom texts.\n";
  return [
    "Monkeytype TUI Custom Texts",
    "",
    ...texts.map(
      (text) =>
        `${text.name}  ${wordCount(text.text)} words  ${graphemes(text.text).length} chars  updated ${text.updatedAt}`,
    ),
    "",
  ].join("\n");
}

export async function renderFavoriteQuotes(
  store: ResultStore,
  language: string,
): Promise<string> {
  const normalizedLanguage = quoteLanguageFromLanguage(language);
  const favorites = store.listFavoriteQuotes(normalizedLanguage);
  if (favorites.length === 0) return "No favorite quotes.\n";
  const quotes = await loadQuotes(normalizedLanguage);
  const lines = favorites.map((favorite) => {
    const quote = quotes.quotes.find(
      (candidate) => candidate.id === favorite.quoteId,
    );
    return renderFavoriteQuote(favorite, quote);
  });
  return ["Monkeytype TUI Favorite Quotes", "", ...lines, ""].join("\n");
}

function renderFavoriteQuote(
  favorite: FavoriteQuote,
  quote: QuoteAsset | undefined,
): string {
  if (quote === undefined) {
    return `${favorite.language} ${favorite.quoteId}  missing asset`;
  }
  return `${favorite.language} ${quote.id}  ${quote.length} chars  ${quote.source}`;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}
