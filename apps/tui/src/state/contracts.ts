import type {
  TypingEngine,
  TypingEngineOptions,
  TypingResult,
} from "@monkeytype/typing-core";
import type {
  ActivityDay,
  AggregateStats,
  FavoriteQuote,
  LocalStats,
  PersonalBest,
  ResultExportFormat,
  ResultFilter,
  ResultSearchOptions,
  ResultSort,
  SavedCustomText,
  SavedResult,
  SavedSession,
  SessionSummary,
  TagSummary,
  WeakWord,
  WpmDistributionBucket,
  WpmHistoryPoint,
} from "@monkeytype/local-user-data";
import type { TuiConfig } from "../config.js";
import type { SettingsTab } from "../settings-model.js";
import type { ListNavigationState, NavigationEntry } from "./navigation.js";

export type TuiScreen =
  | "dashboard"
  | "menu"
  | "test"
  | "result"
  | "stats"
  | "history"
  | "resultDetail"
  | "replay"
  | "tags"
  | "tagEditor"
  | "library"
  | "sessions"
  | "settings"
  | "help"
  | "commandPalette";

export type TuiAppState = {
  engine: TypingEngine;
  engineOptions: TypingEngineOptions;
  config: TuiConfig;
  screen: TuiScreen;
  previousScreen: TuiScreen;
  navigationStack: NavigationEntry<TuiScreen>[];
  lists: { dashboardRecent: ListNavigationState };
  lastResult: TypingResult | null;
  stats: TuiStatsSnapshot | null;
  history: TuiHistoryState;
  replay: TuiReplayState;
  tags: TuiTagState;
  library: TuiLibraryState;
  session: TuiSessionState;
  settings: TuiSettingsState;
  commandPalette: TuiCommandPaletteState;
  savedResult: SavedResult | null;
  resultStatus: string | null;
  persistenceStatus: string | null;
  contentSeed: number;
  resolveEngineOptions?: TuiEngineOptionsResolver;
  loadStats?: TuiStatsLoader;
  exportStats?: TuiStatsExporter;
  historyStore?: TuiHistoryStore;
  tagStore?: TuiTagStore;
  contentStore?: TuiContentStore;
  sessionStore?: TuiSessionStore;
  statsChartMode: TuiStatsChartMode;
  statsTab: TuiStatsTab;
  statsStatus: string | null;
};

export type TuiEngineOptionsReason = "continue" | "config";
export type TuiStatsChartMode = "both" | "raw" | "average";
export type TuiStatsTab =
  | "overview"
  | "trends"
  | "distribution"
  | "accuracy"
  | "weak"
  | "calendar"
  | "compare";

export type TuiStatsSnapshot = {
  local: LocalStats;
  aggregate: AggregateStats;
  recentResults: SavedResult[];
  historyResults: SavedResult[];
  personalBests: PersonalBest[];
  activityDays: ActivityDay[];
  weakWords: WeakWord[];
  wpmHistory: WpmHistoryPoint[];
  wpmDistribution: WpmDistributionBucket[];
  tagSummaries: TagSummary[];
  storagePath: string | null;
};

export type TuiStatsLoader = () => TuiStatsSnapshot | null;
export type TuiStatsExporter = () => Promise<TuiHistoryExportResult>;

export type TuiHistoryState = {
  filterText: string;
  appliedFilterText: string;
  filter: ResultFilter;
  sort: ResultSort;
  inputMode: "none" | "filter";
  results: SavedResult[];
  totalCount: number;
  list: ListNavigationState;
  detail: SavedResult | null;
  status: string | null;
  pendingDeleteId: string | null;
  filterErrors: string[];
};

export type TuiHistorySearchResult = {
  results: SavedResult[];
  totalCount: number;
};

export type TuiHistoryStore = {
  search: (options: ResultSearchOptions) => TuiHistorySearchResult;
  getResult: (id: string) => SavedResult | null;
  deleteResult: (id: string) => boolean;
  exportResult: (id: string) => Promise<TuiHistoryExportResult>;
  getReplayEvents?: (id: string) => unknown[];
  getPracticeWords?: (id: string) => string[];
  exportResults?: (
    options: ResultSearchOptions,
    format?: ResultExportFormat,
  ) => Promise<TuiHistoryExportResult>;
};

export type TuiHistoryExportResult =
  | { ok: true; path: string; bytes: number }
  | { ok: false; error: string };

export type TuiTagState = {
  summaries: TagSummary[];
  list: ListNavigationState;
  inputMode: "none" | "resultTags" | "renameTag" | "defaultTags";
  draft: string;
  editingResultId: string | null;
  status: string | null;
  pendingDeleteTag: string | null;
};

export type TuiReplayState = {
  result: SavedResult | null;
  events: unknown[];
  cursor: number;
  status: string | null;
};

export type TuiTagStore = {
  listSummaries: () => TagSummary[];
  getResult: (id: string) => SavedResult | null;
  setResultTags: (id: string, tags: string[]) => string[];
  renameTag: (oldName: string, newName: string) => void;
  deleteTag: (name: string) => void;
};

export type TuiLibraryTab = "custom" | "quotes";

export type TuiFavoriteQuoteSummary = FavoriteQuote & {
  source: string | null;
  length: number | null;
  preview: string | null;
  missing: boolean;
};

export type TuiLibraryPendingDelete =
  | { type: "custom"; name: string }
  | { type: "quote"; language: string; quoteId: number }
  | null;

export type TuiLibraryState = {
  tab: TuiLibraryTab;
  customTexts: SavedCustomText[];
  favoriteQuotes: TuiFavoriteQuoteSummary[];
  customList: ListNavigationState;
  quoteList: ListNavigationState;
  inputMode: "none" | "customName" | "customText";
  draft: string;
  draftName: string;
  editingCustomName: string | null;
  pendingDelete: TuiLibraryPendingDelete;
  status: string | null;
};

export type TuiContentStore = {
  listCustomTexts: (limit?: number) => SavedCustomText[];
  saveCustomText: (input: { name: string; text: string }) => SavedCustomText;
  getCustomText: (idOrName: string) => SavedCustomText | null;
  deleteCustomText: (idOrName: string) => boolean;
  listFavoriteQuotes: (language?: string) => Promise<TuiFavoriteQuoteSummary[]>;
  favoriteQuote: (language: string, quoteId: number) => FavoriteQuote;
  unfavoriteQuote: (language: string, quoteId: number) => void;
  isFavoriteQuote: (language: string, quoteId: number) => boolean;
};

export type TuiSessionState = {
  active: SavedSession | null;
  summary: SessionSummary | null;
  recent: SavedSession[];
  status: string | null;
};

export type TuiSessionStore = {
  getActive: () => SavedSession | null;
  list: () => SavedSession[];
  create: (input: {
    name?: string | null;
    plannedTests?: number | null;
    plannedSeconds?: number | null;
    mode?: SavedSession["mode"];
    tags?: string[];
  }) => SavedSession;
  complete: (id: string) => SavedSession | null;
  getSummary: (id: string) => SessionSummary | null;
};

export type TuiSettingsState = {
  tab: SettingsTab;
  lists: Record<SettingsTab, ListNavigationState>;
  status: string | null;
};

export type TuiCommandPaletteState = {
  query: string;
  cursor: number;
  status: string | null;
};

export type TuiEngineOptionsResolver = (
  config: TuiConfig,
  context: { seed: number; reason: TuiEngineOptionsReason },
) => Promise<TypingEngineOptions>;
