import {
  TypingEngine,
  type CoreConfigInput,
  type EngineSnapshot,
  type TypingResult,
  type TypingEngineOptions,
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
import { graphemes } from "../spike/unicode.js";
import {
  cloneTuiConfig,
  defaultTuiConfig,
  type TuiConfig,
  type TuiMode,
} from "../config.js";
import type { TerminalInputEvent } from "../spike/input.js";
import {
  formatTagListForEdit,
  normalizeTagList,
  parseTagListInput,
} from "../tag-list.js";
import {
  COMMAND_DEFINITIONS,
  matchCommands,
  type CommandId,
  type CommandMatch,
} from "./commands.js";
import {
  nextFunboxes,
  nextSettingsTab,
  SETTINGS_COLOR_MODE_VALUES,
  SETTINGS_LANGUAGE_VALUES,
  SETTINGS_MODE_VALUES,
  SETTINGS_THEME_VALUES,
  settingsItems,
  settingsTabForKey,
  type SettingsItemId,
  type SettingsTab,
} from "../settings-model.js";
import { parseHistoryFilter } from "./history-filter.js";
import {
  moveListCursor,
  popNavigationEntry,
  pushNavigationEntry,
  type ListNavigationState,
  type NavigationEntry,
} from "./navigation.js";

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
  lists: {
    dashboardRecent: ListNavigationState;
  };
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
  | {
      ok: true;
      path: string;
      bytes: number;
    }
  | {
      ok: false;
      error: string;
    };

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

export function createAppState(
  engineOptions: TypingEngineOptions,
  config: TuiConfig = defaultTuiConfig,
  options: {
    resolveEngineOptions?: TuiEngineOptionsResolver;
    loadStats?: TuiStatsLoader;
    exportStats?: TuiStatsExporter;
    historyStore?: TuiHistoryStore;
    tagStore?: TuiTagStore;
    contentStore?: TuiContentStore;
    sessionStore?: TuiSessionStore;
  } = {},
): TuiAppState {
  return {
    engine: new TypingEngine(engineOptions),
    engineOptions,
    config: cloneTuiConfig(config),
    screen: "dashboard",
    previousScreen: "dashboard",
    navigationStack: [],
    lists: {
      dashboardRecent: { cursor: 0, offset: 0 },
    },
    lastResult: null,
    stats: options.loadStats?.() ?? null,
    history: createHistoryState(),
    replay: createReplayState(),
    tags: createTagState(),
    library: createLibraryState(),
    session: createSessionState(options.sessionStore),
    settings: createSettingsState(),
    commandPalette: createCommandPaletteState(),
    savedResult: null,
    resultStatus: null,
    contentSeed: 0,
    resolveEngineOptions: options.resolveEngineOptions,
    loadStats: options.loadStats,
    exportStats: options.exportStats,
    historyStore: options.historyStore,
    tagStore: options.tagStore,
    contentStore: options.contentStore,
    sessionStore: options.sessionStore,
    statsChartMode: "both",
    statsTab: "overview",
    statsStatus: null,
  };
}

export function commandPaletteItems(state: TuiAppState): CommandMatch[] {
  return matchCommands(
    COMMAND_DEFINITIONS.filter((command) => commandEnabled(state, command.id)),
    state.commandPalette.query,
  );
}

export async function dispatchTerminalEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "quit") return true;

  if (isHomeScreen(state.screen)) {
    return await dispatchDashboardEvent(state, event);
  }
  if (state.screen === "result") {
    return await dispatchResultEvent(state, event);
  }
  if (state.screen === "stats") {
    return await dispatchStatsEvent(state, event);
  }
  if (state.screen === "history") {
    return await dispatchHistoryEvent(state, event);
  }
  if (state.screen === "resultDetail") {
    return await dispatchResultDetailEvent(state, event);
  }
  if (state.screen === "replay") {
    return dispatchReplayEvent(state, event);
  }
  if (state.screen === "tags") {
    return await dispatchTagsEvent(state, event);
  }
  if (state.screen === "tagEditor") {
    return dispatchTagEditorEvent(state, event);
  }
  if (state.screen === "library") {
    return await dispatchLibraryEvent(state, event);
  }
  if (state.screen === "sessions") {
    return await dispatchSessionsEvent(state, event);
  }
  if (state.screen === "settings") {
    return await dispatchSettingsEvent(state, event);
  }
  if (state.screen === "help") {
    return dispatchHelpEvent(state, event);
  }
  if (state.screen === "commandPalette") {
    return dispatchCommandPaletteEvent(state, event);
  }

  switch (event.type) {
    case "insert":
      state.engine.insertText(event.text, event.now);
      break;
    case "deleteBackward":
      if (event.granularity === "word") {
        state.engine.deleteBackwardWord(event.now);
      } else {
        state.engine.deleteBackward(event.now);
      }
      break;
    case "move":
      break;
    case "restart":
      restartAppState(state, event.now);
      break;
    case "openHelp":
      openOverlay(state, "help");
      break;
    case "openSettings":
      openOverlay(state, "settings");
      break;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      break;
    case "submit":
      state.engine.finish(event.now);
      break;
    case "cancel":
      return true;
    case "noop":
      break;
    default:
      break;
  }

  syncScreen(state);
  return false;
}

export function tickAppState(state: TuiAppState, now: number): void {
  state.engine.tick(now);
  syncScreen(state);
}

export function restartAppState(state: TuiAppState, now: number): void {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  state.engine.restart(state.engineOptions, now);
  state.screen = "test";
  state.previousScreen = "test";
  state.navigationStack = [];
  state.savedResult = null;
  state.resultStatus = null;
}

export function refreshAppStats(state: TuiAppState): void {
  if (state.loadStats === undefined) return;
  state.stats = state.loadStats();
}

export function refreshHistory(state: TuiAppState): void {
  if (state.historyStore === undefined) {
    state.history = {
      ...state.history,
      results: [],
      totalCount: 0,
      list: { cursor: 0, offset: 0 },
      detail: null,
      status: "local history unavailable",
    };
    return;
  }

  const search = state.historyStore.search({
    ...state.history.filter,
    sort: state.history.sort,
    limit: 100,
  });
  const list = moveListCursor(
    state.history.list,
    search.results.length,
    0,
    historyViewportSize(),
  );
  state.history = {
    ...state.history,
    results: search.results,
    totalCount: search.totalCount,
    list,
  };
}

export function moveDashboardRecentCursor(
  state: TuiAppState,
  delta: number,
  viewportSize = 4,
): void {
  state.lists.dashboardRecent = moveListCursor(
    state.lists.dashboardRecent,
    state.stats?.recentResults.length ?? 0,
    delta,
    viewportSize,
  );
}

export function moveHistoryCursor(state: TuiAppState, delta: number): void {
  state.history = {
    ...state.history,
    list: moveListCursor(
      state.history.list,
      state.history.results.length,
      delta,
      historyViewportSize(),
    ),
  };
}

export function refreshTags(state: TuiAppState): void {
  if (state.tagStore === undefined) {
    state.tags = {
      ...state.tags,
      summaries: [],
      list: { cursor: 0, offset: 0 },
      status: "local tags unavailable",
    };
    return;
  }
  const summaries = state.tagStore.listSummaries();
  state.tags = {
    ...state.tags,
    summaries,
    list: moveListCursor(
      state.tags.list,
      summaries.length,
      0,
      tagViewportSize(),
    ),
  };
}

export async function refreshLibrary(state: TuiAppState): Promise<void> {
  if (state.contentStore === undefined) {
    state.library = {
      ...state.library,
      customTexts: [],
      favoriteQuotes: [],
      customList: { cursor: 0, offset: 0 },
      quoteList: { cursor: 0, offset: 0 },
      status: "local library unavailable",
    };
    return;
  }

  const customTexts = state.contentStore.listCustomTexts(100);
  const favoriteQuotes = await state.contentStore.listFavoriteQuotes();
  state.library = {
    ...state.library,
    customTexts,
    favoriteQuotes,
    customList: moveListCursor(
      state.library.customList,
      customTexts.length,
      0,
      libraryViewportSize(),
    ),
    quoteList: moveListCursor(
      state.library.quoteList,
      favoriteQuotes.length,
      0,
      libraryViewportSize(),
    ),
  };
}

export function refreshSessions(state: TuiAppState): void {
  if (state.sessionStore === undefined) {
    state.session = {
      ...state.session,
      active: null,
      summary: null,
      recent: [],
      status: "local sessions unavailable",
    };
    return;
  }
  const active = state.sessionStore.getActive();
  const summary =
    active === null
      ? state.session.summary === null
        ? null
        : state.sessionStore.getSummary(state.session.summary.session.id)
      : state.sessionStore.getSummary(active.id);
  state.session = {
    ...state.session,
    active,
    summary,
    recent: state.sessionStore.list(),
  };
}

export function moveTagCursor(state: TuiAppState, delta: number): void {
  state.tags = {
    ...state.tags,
    list: moveListCursor(
      state.tags.list,
      state.tags.summaries.length,
      delta,
      tagViewportSize(),
    ),
  };
}

export function moveLibraryCursor(state: TuiAppState, delta: number): void {
  if (state.library.tab === "custom") {
    state.library = {
      ...state.library,
      customList: moveListCursor(
        state.library.customList,
        state.library.customTexts.length,
        delta,
        libraryViewportSize(),
      ),
      status: null,
    };
    return;
  }
  state.library = {
    ...state.library,
    quoteList: moveListCursor(
      state.library.quoteList,
      state.library.favoriteQuotes.length,
      delta,
      libraryViewportSize(),
    ),
    status: null,
  };
}

export async function continueAppState(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  const previousSeed = state.contentSeed;
  const previousOptions = state.engineOptions;
  state.contentSeed += 1;
  try {
    state.engineOptions =
      state.resolveEngineOptions === undefined
        ? continueOptionsFromSnapshot(snapshot, config, state.contentSeed)
        : await state.resolveEngineOptions(cloneTuiConfig(state.config), {
            seed: state.contentSeed,
            reason: "continue",
          });
    state.engine.restart(state.engineOptions, now);
    state.screen = "test";
    state.previousScreen = "test";
    state.navigationStack = [];
    state.savedResult = null;
    state.resultStatus = null;
  } catch (error) {
    state.contentSeed = previousSeed;
    state.engineOptions = previousOptions;
    setContentActionStatus(
      state,
      error instanceof Error ? error.message : "continue failed",
    );
  }
}

async function dispatchDashboardEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
      await startTest(state, event.now);
      return false;
    case "insert":
      return await applyDashboardKey(state, event.text, event.now);
    case "move":
      moveDashboardRecentCursor(state, event.delta);
      return false;
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      return true;
    default:
      return false;
  }
}

async function dispatchResultEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (state.history.pendingDeleteId !== null) {
    return dispatchSavedResultDeleteConfirmEvent(state, event);
  }

  switch (event.type) {
    case "restart":
    case "submit":
      restartAppState(state, event.now);
      return false;
    case "insert":
      return await applyResultKey(state, event.text, event.now);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      return true;
    default:
      return false;
  }
}

async function dispatchStatsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
    case "cancel":
      goBack(state);
      return false;
    case "insert":
      if (event.text.toLowerCase() === "q") return true;
      return await applyStatsKey(state, event.text, event.now);
    case "move":
      moveStatsTab(state, event.delta);
      return false;
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    default:
      return false;
  }
}

async function dispatchHistoryEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (state.history.inputMode === "filter") {
    return dispatchHistoryFilterInputEvent(state, event);
  }
  if (event.type === "cancel" && state.history.pendingDeleteId !== null) {
    cancelHistoryDelete(state);
    return false;
  }
  if (state.history.pendingDeleteId !== null) {
    return dispatchHistoryDeleteConfirmEvent(state, event);
  }

  switch (event.type) {
    case "submit":
      openSelectedHistoryResult(state);
      return false;
    case "move":
      moveHistoryCursor(state, event.delta);
      return false;
    case "deleteBackward":
      return false;
    case "insert":
      return await applyHistoryKey(state, event.text);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      goBack(state);
      return false;
    default:
      return false;
  }
}

async function dispatchResultDetailEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "cancel" && state.history.pendingDeleteId !== null) {
    cancelHistoryDelete(state);
    return false;
  }
  if (state.history.pendingDeleteId !== null) {
    return dispatchResultDeleteConfirmEvent(state, event);
  }

  switch (event.type) {
    case "submit":
    case "cancel":
      goBack(state);
      return false;
    case "insert":
      return await applyResultDetailKey(state, event.text);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    default:
      return false;
  }
}

async function dispatchTagsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "cancel" && state.tags.pendingDeleteTag !== null) {
    cancelTagDelete(state);
    return false;
  }
  if (state.tags.pendingDeleteTag !== null) {
    return dispatchTagDeleteConfirmEvent(state, event);
  }
  if (
    state.tags.inputMode === "renameTag" ||
    state.tags.inputMode === "defaultTags"
  ) {
    return dispatchTagInputEvent(state, event);
  }

  switch (event.type) {
    case "submit":
      openHistoryForSelectedTag(state);
      return false;
    case "move":
      moveTagCursor(state, event.delta);
      return false;
    case "insert":
      return applyTagsKey(state, event.text);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      goBack(state);
      return false;
    default:
      return false;
  }
}

async function dispatchLibraryEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "cancel" && state.library.pendingDelete !== null) {
    cancelLibraryDelete(state);
    return false;
  }
  if (state.library.pendingDelete !== null) {
    return await dispatchLibraryDeleteConfirmEvent(state, event);
  }
  if (state.library.inputMode !== "none") {
    return await dispatchLibraryInputEvent(state, event);
  }

  switch (event.type) {
    case "submit":
      await startSelectedLibraryItem(state, event.now);
      return false;
    case "restart":
      setLibraryTab(
        state,
        state.library.tab === "custom" ? "quotes" : "custom",
      );
      return false;
    case "move":
      moveLibraryCursor(state, event.delta);
      return false;
    case "insert":
      return await applyLibraryKey(state, event.text, event.now);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      goBack(state);
      return false;
    default:
      return false;
  }
}

async function dispatchSessionsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
      await continueSessionTest(state, event.now);
      return false;
    case "insert":
      return await applySessionsKey(state, event.text, event.now);
    case "openHelp":
      openOverlay(state, "help");
      return false;
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    case "cancel":
      goBack(state);
      return false;
    default:
      return false;
  }
}

function dispatchTagEditorEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "submit":
      saveTagEditor(state);
      return false;
    case "cancel":
      cancelTagEditor(state);
      return false;
    case "deleteBackward":
      state.tags = {
        ...state.tags,
        draft:
          event.granularity === "word"
            ? deleteLastFilterWord(state.tags.draft)
            : deleteLastGrapheme(state.tags.draft),
      };
      return false;
    case "insert":
      state.tags = {
        ...state.tags,
        draft: `${state.tags.draft}${event.text}`,
      };
      return false;
    default:
      return false;
  }
}

function dispatchTagInputEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "submit":
      saveTagInput(state);
      return false;
    case "cancel":
      state.tags = {
        ...state.tags,
        inputMode: "none",
        draft: "",
        status: "cancelled",
      };
      return false;
    case "deleteBackward":
      state.tags = {
        ...state.tags,
        draft:
          event.granularity === "word"
            ? deleteLastFilterWord(state.tags.draft)
            : deleteLastGrapheme(state.tags.draft),
      };
      return false;
    case "insert":
      state.tags = {
        ...state.tags,
        draft: `${state.tags.draft}${event.text}`,
      };
      return false;
    default:
      return false;
  }
}

async function dispatchLibraryInputEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  switch (event.type) {
    case "submit":
      if (state.library.inputMode === "customName") {
        advanceCustomNameInput(state);
      } else {
        await saveCustomTextInput(state);
      }
      return false;
    case "cancel":
      state.library = {
        ...state.library,
        inputMode: "none",
        draft: "",
        draftName: "",
        editingCustomName: null,
        status: "custom text cancelled",
      };
      return false;
    case "deleteBackward":
      state.library = {
        ...state.library,
        draft:
          event.granularity === "word"
            ? deleteLastFilterWord(state.library.draft)
            : deleteLastGrapheme(state.library.draft),
      };
      return false;
    case "insert":
      state.library = {
        ...state.library,
        draft: `${state.library.draft}${event.text}`,
      };
      return false;
    default:
      return false;
  }
}

function dispatchTagDeleteConfirmEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (key === "y") {
    deleteSelectedTag(state);
    return false;
  }
  if (key === "n") {
    cancelTagDelete(state);
    return false;
  }
  if (key === "q") return true;
  return false;
}

async function dispatchLibraryDeleteConfirmEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (key === "y") {
    await deletePendingLibraryItem(state);
    return false;
  }
  if (key === "n") {
    cancelLibraryDelete(state);
    return false;
  }
  if (key === "q") return true;
  return false;
}

function dispatchHistoryDeleteConfirmEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (key === "y") {
    deleteHistoryResult(state, state.history.pendingDeleteId as string);
    return false;
  }
  if (key === "n") {
    cancelHistoryDelete(state);
    return false;
  }
  if (key === "q") return true;
  return false;
}

function dispatchResultDeleteConfirmEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (key === "y") {
    deleteHistoryResult(state, state.history.pendingDeleteId as string);
    goBack(state);
    return false;
  }
  if (key === "n") {
    cancelHistoryDelete(state);
    return false;
  }
  if (key === "q") return true;
  return false;
}

function dispatchReplayEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "cancel":
    case "submit":
      goBack(state);
      return false;
    case "move":
      moveReplayCursor(state, event.delta);
      return false;
    case "insert":
      return applyReplayKey(state, event.text);
    default:
      return false;
  }
}

function dispatchSavedResultDeleteConfirmEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  if (event.type === "cancel") {
    cancelHistoryDelete(state);
    state.resultStatus = "delete cancelled";
    return false;
  }
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (key === "y") {
    const id = state.history.pendingDeleteId as string;
    const deleted = deleteHistoryResult(state, id);
    state.resultStatus = deleted
      ? `deleted ${shortId(id)}`
      : "result not found";
    if (deleted) goHome(state);
    return false;
  }
  if (key === "n") {
    cancelHistoryDelete(state);
    state.resultStatus = "delete cancelled";
    return false;
  }
  if (key === "q") return true;
  return false;
}

function applyReplayKey(state: TuiAppState, text: string): boolean {
  switch (text.toLowerCase()) {
    case "j":
    case "l":
      moveReplayCursor(state, 1);
      return false;
    case "k":
    case "h":
      moveReplayCursor(state, -1);
      return false;
    case "0":
      state.replay = { ...state.replay, cursor: 0 };
      return false;
    case "$":
      state.replay = {
        ...state.replay,
        cursor: Math.max(state.replay.events.length - 1, 0),
      };
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

function moveReplayCursor(state: TuiAppState, delta: number): void {
  state.replay = {
    ...state.replay,
    cursor: moveListCursor(
      { cursor: state.replay.cursor, offset: 0 },
      state.replay.events.length,
      delta,
      state.replay.events.length,
    ).cursor,
  };
}

function dispatchHistoryFilterInputEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "submit":
      applyHistoryFilterText(state);
      return false;
    case "cancel":
      state.history = {
        ...state.history,
        inputMode: "none",
        filterText: state.history.appliedFilterText,
        filterErrors: [],
        status: "filter cancelled",
      };
      return false;
    case "deleteBackward":
      state.history = {
        ...state.history,
        filterText:
          event.granularity === "word"
            ? deleteLastFilterWord(state.history.filterText)
            : deleteLastGrapheme(state.history.filterText),
      };
      return false;
    case "insert":
      state.history = {
        ...state.history,
        filterText: `${state.history.filterText}${event.text}`,
      };
      return false;
    default:
      return false;
  }
}

function dispatchHelpEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): boolean {
  switch (event.type) {
    case "cancel":
    case "submit":
      closeOverlay(state);
      return false;
    case "insert":
      return event.text.toLowerCase() === "q";
    case "openSettings":
      openOverlay(state, "settings");
      return false;
    case "openCommandPalette":
      openOverlay(state, "commandPalette");
      return false;
    default:
      return false;
  }
}

async function dispatchSettingsEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "cancel") {
    closeOverlay(state);
    return false;
  }
  if (event.type === "submit") {
    await applySelectedSettingsItem(state, 1, event.now);
    return false;
  }
  if (event.type === "restart") {
    setSettingsTab(state, nextSettingsTab(state.settings.tab, 1));
    return false;
  }
  if (event.type === "move") {
    moveSettingsCursor(state, event.delta);
    return false;
  }
  if (event.type === "openHelp") {
    openOverlay(state, "help");
    return false;
  }
  if (event.type === "openCommandPalette") {
    openOverlay(state, "commandPalette");
    return false;
  }
  if (event.type !== "insert") return false;
  if (await applySettingsInsertKey(state, event.text, event.now)) return true;
  return false;
}

async function dispatchCommandPaletteEvent(
  state: TuiAppState,
  event: TerminalInputEvent,
): Promise<boolean> {
  if (event.type === "cancel") {
    closeOverlay(state);
    return false;
  }
  if (event.type === "submit") {
    await runSelectedPaletteCommand(state, event.now);
    return false;
  }
  if (event.type === "deleteBackward") {
    state.commandPalette = {
      ...state.commandPalette,
      query:
        event.granularity === "word"
          ? deleteLastFilterWord(state.commandPalette.query)
          : deleteLastGrapheme(state.commandPalette.query),
      cursor: 0,
      status: null,
    };
    return false;
  }
  if (event.type === "move") {
    movePaletteCursor(state, event.delta);
    return false;
  }
  if (event.type === "openHelp") {
    openOverlay(state, "help");
    return false;
  }
  if (event.type === "openCommandPalette") {
    closeOverlay(state);
    return false;
  }
  if (event.type !== "insert") return false;
  const key = event.text.toLowerCase();
  if (state.commandPalette.query.length === 0) {
    if (key === "j") {
      movePaletteCursor(state, 1);
      return false;
    }
    if (key === "k") {
      movePaletteCursor(state, -1);
      return false;
    }
    if (/^[1-9]$/u.test(key)) {
      await runLegacyPaletteNumber(state, key, event.now);
      return false;
    }
  }

  state.commandPalette = {
    ...state.commandPalette,
    query: `${state.commandPalette.query}${event.text}`,
    cursor: 0,
    status: null,
  };
  return false;
}

function syncScreen(state: TuiAppState): void {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  if (state.screen === "test" && snapshot.status === "complete") {
    state.screen = "result";
  }
}

function goToScreen(
  state: TuiAppState,
  screen: TuiScreen,
  options: { push?: boolean } = {},
): void {
  const current = normalizeHomeScreen(state.screen);
  const target = normalizeHomeScreen(screen);
  if (options.push === true && current !== target) {
    state.navigationStack = pushNavigationEntry(state.navigationStack, current);
  }
  state.previousScreen = current;
  state.screen = target;
}

function goHome(state: TuiAppState): void {
  state.navigationStack = [];
  state.previousScreen = "dashboard";
  state.screen = "dashboard";
}

function goBack(state: TuiAppState): void {
  const next = popNavigationEntry(state.navigationStack, "dashboard");
  state.navigationStack = next.stack;
  state.previousScreen = next.stack.at(-1)?.screen ?? "dashboard";
  state.screen = normalizeHomeScreen(next.screen);
}

function openOverlay(state: TuiAppState, screen: TuiScreen): void {
  if (screen === "commandPalette") {
    state.commandPalette = createCommandPaletteState();
  }
  goToScreen(state, screen, { push: true });
}

function closeOverlay(state: TuiAppState): void {
  goBack(state);
}

function openStats(state: TuiAppState, previousScreen: TuiScreen): void {
  refreshAppStats(state);
  const backTarget = normalizeHomeScreen(previousScreen);
  if (state.navigationStack.at(-1)?.screen !== backTarget) {
    state.navigationStack = pushNavigationEntry(
      state.navigationStack,
      backTarget,
    );
  }
  state.screen = "stats";
  state.previousScreen = backTarget;
}

function openHistory(state: TuiAppState): void {
  refreshHistory(state);
  goToScreen(state, "history", { push: true });
}

function openTags(state: TuiAppState): void {
  refreshTags(state);
  goToScreen(state, "tags", { push: true });
}

async function openLibrary(state: TuiAppState): Promise<void> {
  await refreshLibrary(state);
  goToScreen(state, "library", { push: true });
}

function openSessions(state: TuiAppState): void {
  refreshSessions(state);
  goToScreen(state, "sessions", { push: true });
}

function openHistoryForSelectedTag(state: TuiAppState): void {
  const tag = selectedTag(state);
  if (tag === null) {
    state.tags = { ...state.tags, status: "no tag selected" };
    return;
  }
  const filterText = tagFilterText(tag.name);
  state.history = {
    ...state.history,
    filter: { tags: [tag.name], tagMatch: "all" },
    filterText,
    appliedFilterText: filterText,
    sort: "newest",
    list: { cursor: 0, offset: 0 },
    status: null,
  };
  refreshHistory(state);
  goToScreen(state, "history", { push: true });
}

function openSelectedHistoryResult(state: TuiAppState): void {
  const selected = selectedHistoryResult(state);
  if (selected === null) {
    state.history = { ...state.history, status: "no result selected" };
    return;
  }
  const detail =
    state.historyStore === undefined
      ? selected
      : state.historyStore.getResult(selected.id);
  state.history = {
    ...state.history,
    detail,
    pendingDeleteId: null,
    status: detail === null ? "result not found" : null,
  };
  goToScreen(state, "resultDetail", { push: true });
}

function openResultTagEditor(
  state: TuiAppState,
  saved: SavedResult | null,
): void {
  if (saved === null) {
    state.resultStatus = "no saved result to tag";
    return;
  }
  state.tags = {
    ...state.tags,
    inputMode: "resultTags",
    draft: formatTagListForEdit(saved.tags),
    editingResultId: saved.id,
    status: "edit result tags",
  };
  state.resultStatus = null;
  goToScreen(state, "tagEditor", { push: true });
}

export function openSavedResultTagEditor(state: TuiAppState): void {
  openResultTagEditor(state, state.savedResult);
}

function armSavedResultDelete(state: TuiAppState): void {
  if (state.savedResult === null) {
    state.resultStatus = "no saved result to delete";
    return;
  }
  state.history = {
    ...state.history,
    pendingDeleteId: state.savedResult.id,
  };
  state.resultStatus = `delete ${shortId(state.savedResult.id)}? y/n`;
}

async function exportSavedResult(state: TuiAppState): Promise<void> {
  if (state.savedResult === null) {
    state.resultStatus = "no saved result to export";
    return;
  }
  const exported = await exportHistoryResult(state, state.savedResult.id);
  state.resultStatus = exported;
}

function openSavedResultReplay(state: TuiAppState): void {
  if (state.savedResult === null) {
    state.resultStatus = "no saved result to replay";
    return;
  }
  openReplayForResult(state, state.savedResult);
}

function openReplayForResult(state: TuiAppState, saved: SavedResult): void {
  if (state.historyStore?.getReplayEvents === undefined) {
    state.resultStatus = "replay unavailable";
    return;
  }
  const events = state.historyStore.getReplayEvents(saved.id);
  state.replay = {
    result: saved,
    events,
    cursor: 0,
    status: null,
  };
  goToScreen(state, "replay", { push: true });
}

function armHistoryDelete(state: TuiAppState): void {
  const selected = selectedHistoryResult(state);
  if (selected === null) {
    state.history = { ...state.history, status: "no result selected" };
    return;
  }
  state.history = {
    ...state.history,
    pendingDeleteId: selected.id,
    status: `delete ${shortId(selected.id)}? y/n`,
  };
}

function cancelHistoryDelete(state: TuiAppState): void {
  state.history = {
    ...state.history,
    pendingDeleteId: null,
    status: "delete cancelled",
  };
}

function cancelTagDelete(state: TuiAppState): void {
  state.tags = {
    ...state.tags,
    pendingDeleteTag: null,
    status: "delete cancelled",
  };
}

function setLibraryTab(state: TuiAppState, tab: TuiLibraryTab): void {
  state.library = { ...state.library, tab, status: null };
}

function selectedCustomText(state: TuiAppState): SavedCustomText | null {
  return state.library.customTexts[state.library.customList.cursor] ?? null;
}

function selectedFavoriteQuote(
  state: TuiAppState,
): TuiFavoriteQuoteSummary | null {
  return state.library.favoriteQuotes[state.library.quoteList.cursor] ?? null;
}

async function startSelectedLibraryItem(
  state: TuiAppState,
  now: number,
): Promise<void> {
  if (state.library.tab === "custom") {
    await startSelectedCustomText(state, now);
    return;
  }
  await startSelectedFavoriteQuote(state, now);
}

async function startSelectedCustomText(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const selected = selectedCustomText(state);
  if (selected === null) {
    state.library = { ...state.library, status: "no custom text selected" };
    return;
  }
  await restartWithLibraryConfig(state, now, (config) => {
    config.mode = "custom";
    config.customTextName = selected.name;
    config.customText = null;
    config.practiceMissed = false;
    config.practiceResultId = null;
    config.quoteId = null;
    config.favoriteQuotesOnly = false;
  });
}

async function startSelectedFavoriteQuote(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const selected = selectedFavoriteQuote(state);
  if (selected === null) {
    state.library = { ...state.library, status: "no favorite quote selected" };
    return;
  }
  await restartWithLibraryConfig(state, now, (config) => {
    config.mode = "quote";
    config.language = selected.language;
    config.quoteId = selected.quoteId;
    config.favoriteQuotesOnly = false;
    config.practiceMissed = false;
    config.practiceResultId = null;
    config.customText = null;
    config.customTextName = null;
  });
}

async function startFavoriteQuotePool(
  state: TuiAppState,
  now: number,
): Promise<void> {
  if (state.contentStore === undefined) {
    state.library = { ...state.library, status: "local library unavailable" };
    return;
  }
  const selected = selectedFavoriteQuote(state);
  await restartWithLibraryConfig(state, now, (config) => {
    config.mode = "quote";
    if (selected !== null) config.language = selected.language;
    config.quoteId = null;
    config.favoriteQuotesOnly = true;
    config.practiceMissed = false;
    config.practiceResultId = null;
    config.customText = null;
    config.customTextName = null;
  });
}

async function restartWithLibraryConfig(
  state: TuiAppState,
  now: number,
  mutate: (config: TuiConfig) => void,
): Promise<void> {
  const previousConfig = cloneTuiConfig(state.config);
  const previousSeed = state.contentSeed;
  mutate(state.config);
  try {
    await restartWithConfig(state, now);
    state.screen = "test";
    state.previousScreen = "test";
    state.navigationStack = [];
    state.savedResult = null;
    state.resultStatus = null;
    state.library = { ...state.library, status: null };
  } catch (error) {
    state.config = previousConfig;
    state.contentSeed = previousSeed;
    state.library = {
      ...state.library,
      status: error instanceof Error ? error.message : "content unavailable",
    };
  }
}

function beginCustomTextCreate(state: TuiAppState): void {
  if (state.contentStore === undefined) {
    state.library = { ...state.library, status: "local library unavailable" };
    return;
  }
  state.library = {
    ...state.library,
    inputMode: "customName",
    draft: "",
    draftName: "",
    editingCustomName: null,
    pendingDelete: null,
    status: "enter custom text name",
  };
}

function beginCustomTextEdit(state: TuiAppState): void {
  const selected = selectedCustomText(state);
  if (selected === null) {
    state.library = { ...state.library, status: "no custom text selected" };
    return;
  }
  state.library = {
    ...state.library,
    inputMode: "customText",
    draft: selected.text,
    draftName: selected.name,
    editingCustomName: selected.name,
    pendingDelete: null,
    status: `edit ${selected.name}`,
  };
}

function advanceCustomNameInput(state: TuiAppState): void {
  const name = state.library.draft.trim();
  if (name.length === 0) {
    state.library = { ...state.library, status: "custom text name required" };
    return;
  }
  state.library = {
    ...state.library,
    inputMode: "customText",
    draft: "",
    draftName: name,
    status: "enter custom text",
  };
}

async function saveCustomTextInput(state: TuiAppState): Promise<void> {
  if (state.contentStore === undefined) {
    state.library = { ...state.library, status: "local library unavailable" };
    return;
  }
  try {
    const saved = state.contentStore.saveCustomText({
      name: state.library.draftName,
      text: state.library.draft,
    });
    await refreshLibrary(state);
    state.library = {
      ...state.library,
      inputMode: "none",
      draft: "",
      draftName: "",
      editingCustomName: null,
      status: `saved custom text ${saved.name}`,
    };
  } catch (error) {
    state.library = {
      ...state.library,
      status:
        error instanceof Error ? error.message : "custom text save failed",
    };
  }
}

function armLibraryDelete(state: TuiAppState): void {
  if (state.library.tab === "custom") {
    const selected = selectedCustomText(state);
    if (selected === null) {
      state.library = { ...state.library, status: "no custom text selected" };
      return;
    }
    state.library = {
      ...state.library,
      pendingDelete: { type: "custom", name: selected.name },
      status: `delete custom text ${selected.name}? y/n`,
    };
    return;
  }

  const selected = selectedFavoriteQuote(state);
  if (selected === null) {
    state.library = { ...state.library, status: "no favorite quote selected" };
    return;
  }
  state.library = {
    ...state.library,
    pendingDelete: {
      type: "quote",
      language: selected.language,
      quoteId: selected.quoteId,
    },
    status: `remove favorite ${selected.language} ${selected.quoteId}? y/n`,
  };
}

function cancelLibraryDelete(state: TuiAppState): void {
  state.library = {
    ...state.library,
    pendingDelete: null,
    status: "delete cancelled",
  };
}

async function deletePendingLibraryItem(state: TuiAppState): Promise<void> {
  if (state.contentStore === undefined) {
    state.library = {
      ...state.library,
      pendingDelete: null,
      status: "local library unavailable",
    };
    return;
  }
  const pending = state.library.pendingDelete;
  if (pending === null) {
    state.library = { ...state.library, status: "nothing to delete" };
    return;
  }
  if (pending.type === "custom") {
    const deleted = state.contentStore.deleteCustomText(pending.name);
    const wasActive =
      deleted &&
      state.config.mode === "custom" &&
      state.config.customTextName === pending.name;
    if (wasActive) clearCustomTextConfig(state);
    await refreshLibrary(state);
    state.library = {
      ...state.library,
      pendingDelete: null,
      status: deleted
        ? `deleted ${pending.name}${wasActive ? "; switched to words" : ""}`
        : "custom text not found",
    };
    return;
  }
  state.contentStore.unfavoriteQuote(pending.language, pending.quoteId);
  await refreshLibrary(state);
  const remainingFavorites =
    state.config.mode === "quote" && state.config.favoriteQuotesOnly
      ? await state.contentStore.listFavoriteQuotes(state.config.language)
      : [];
  const disabledPool =
    state.config.mode === "quote" &&
    state.config.favoriteQuotesOnly &&
    remainingFavorites.length === 0;
  if (disabledPool) {
    state.config.favoriteQuotesOnly = false;
    state.config.quoteId = null;
  }
  state.library = {
    ...state.library,
    pendingDelete: null,
    status: `removed favorite ${pending.language} ${pending.quoteId}${disabledPool ? "; favorite pool off" : ""}`,
  };
}

function clearCustomTextConfig(state: TuiAppState): void {
  state.config.mode = "words";
  state.config.customTextName = null;
  state.config.customText = null;
  state.config.practiceMissed = false;
  state.config.practiceResultId = null;
}

async function toggleCurrentQuoteFavorite(state: TuiAppState): Promise<void> {
  if (state.contentStore === undefined) {
    setContentActionStatus(state, "local library unavailable");
    return;
  }
  const target = currentQuoteTarget(state);
  if (target === null) {
    setContentActionStatus(state, "current result is not a quote");
    return;
  }
  const favorited = state.contentStore.isFavoriteQuote(
    target.language,
    target.quoteId,
  );
  if (favorited) {
    state.contentStore.unfavoriteQuote(target.language, target.quoteId);
  } else {
    state.contentStore.favoriteQuote(target.language, target.quoteId);
  }
  await refreshLibrary(state);
  setContentActionStatus(
    state,
    `${favorited ? "removed" : "saved"} favorite ${target.language} ${target.quoteId}`,
  );
}

function currentQuoteTarget(
  state: TuiAppState,
): { language: string; quoteId: number } | null {
  const result = state.engine.getState().result ?? state.lastResult;
  if (result === null || result.mode !== "quote") return null;
  const quoteId = Number(result.mode2);
  if (!Number.isInteger(quoteId)) return null;
  return { language: result.language, quoteId };
}

function setContentActionStatus(state: TuiAppState, status: string): void {
  if (state.screen === "library") {
    state.library = { ...state.library, status };
    return;
  }
  state.resultStatus = status;
}

function selectedTag(state: TuiAppState): TagSummary | null {
  return state.tags.summaries[state.tags.list.cursor] ?? null;
}

function saveTagEditor(state: TuiAppState): void {
  if (state.tags.inputMode === "defaultTags") {
    state.config.defaultResultTags = parseTagListInput(state.tags.draft);
    state.tags = {
      ...state.tags,
      inputMode: "none",
      draft: "",
      editingResultId: null,
      status: `default tags ${state.config.defaultResultTags.join(" ") || "none"}`,
    };
    goBack(state);
    return;
  }

  if (
    state.tags.inputMode !== "resultTags" ||
    state.tags.editingResultId === null ||
    state.tagStore === undefined
  ) {
    state.tags = { ...state.tags, status: "tag editor unavailable" };
    goBack(state);
    return;
  }
  const id = state.tags.editingResultId;
  const tags = state.tagStore.setResultTags(
    id,
    parseTagListInput(state.tags.draft),
  );
  const saved = state.tagStore.getResult(id);
  state.savedResult = state.savedResult?.id === id ? saved : state.savedResult;
  state.history = {
    ...state.history,
    detail: state.history.detail?.id === id ? saved : state.history.detail,
    results: state.history.results.map((result) =>
      result.id === id && saved !== null ? saved : result,
    ),
  };
  refreshHistory(state);
  refreshTags(state);
  state.tags = {
    ...state.tags,
    inputMode: "none",
    draft: "",
    editingResultId: null,
    status: `saved tags ${tags.length > 0 ? tags.join(" ") : "none"}`,
  };
  state.resultStatus = null;
  goBack(state);
}

function cancelTagEditor(state: TuiAppState): void {
  state.tags = {
    ...state.tags,
    inputMode: "none",
    draft: "",
    editingResultId: null,
    status: "tag edit cancelled",
  };
  state.resultStatus = null;
  goBack(state);
}

function saveTagInput(state: TuiAppState): void {
  if (state.tags.inputMode === "defaultTags") {
    state.config.defaultResultTags = parseTagListInput(state.tags.draft);
    state.tags = {
      ...state.tags,
      inputMode: "none",
      draft: "",
      status: `default tags ${state.config.defaultResultTags.join(" ") || "none"}`,
    };
    return;
  }
  if (state.tags.inputMode === "renameTag") {
    const tag = selectedTag(state);
    if (tag === null || state.tagStore === undefined) {
      state.tags = {
        ...state.tags,
        inputMode: "none",
        status: "no tag selected",
      };
      return;
    }
    const [newName] = parseTagListInput(state.tags.draft);
    if (newName === undefined) {
      state.tags = { ...state.tags, status: "tag name required" };
      return;
    }
    state.tagStore.renameTag(tag.name, newName);
    refreshHistory(state);
    refreshTags(state);
    state.tags = {
      ...state.tags,
      inputMode: "none",
      draft: "",
      status: `renamed ${tag.name} to ${newName}`,
    };
  }
}

function deleteSelectedTag(state: TuiAppState): void {
  const tag = state.tags.pendingDeleteTag;
  if (tag === null || state.tagStore === undefined) {
    state.tags = {
      ...state.tags,
      pendingDeleteTag: null,
      status: "no tag selected",
    };
    return;
  }
  state.tagStore.deleteTag(tag);
  refreshHistory(state);
  refreshTags(state);
  state.tags = {
    ...state.tags,
    pendingDeleteTag: null,
    status: `deleted tag ${tag}`,
  };
}

function deleteHistoryResult(state: TuiAppState, id: string): boolean {
  if (state.historyStore === undefined) {
    state.history = { ...state.history, status: "local history unavailable" };
    return false;
  }
  const deleted = state.historyStore.deleteResult(id);
  refreshAppStats(state);
  refreshHistory(state);
  refreshSessions(state);
  if (state.savedResult?.id === id && deleted) {
    state.savedResult = null;
  }
  state.history = {
    ...state.history,
    detail: null,
    pendingDeleteId: null,
    status: deleted ? `deleted ${shortId(id)}` : "result not found",
  };
  return deleted;
}

async function startSession(
  state: TuiAppState,
  now: number,
  input: Parameters<TuiSessionStore["create"]>[0],
): Promise<void> {
  if (state.sessionStore === undefined) {
    state.session = { ...state.session, status: "local sessions unavailable" };
    return;
  }
  if (state.session.active === null) {
    refreshSessions(state);
  }
  if (state.session.active !== null) {
    state.session = {
      ...state.session,
      status: "session already active",
    };
    await continueSessionTest(state, now);
    return;
  }
  const active = state.sessionStore.create(input);
  state.session = {
    ...state.session,
    active,
    summary: state.sessionStore.getSummary(active.id),
    recent: state.sessionStore.list(),
    status: `started ${active.name ?? "session"}`,
  };
  await startTest(state, now);
}

async function continueSessionTest(
  state: TuiAppState,
  now: number,
): Promise<void> {
  if (state.session.active === null) {
    refreshSessions(state);
  }
  if (state.session.active === null) {
    state.session = { ...state.session, status: "no active session" };
    return;
  }
  if (state.engine.getState().status === "complete") {
    await continueAppState(state, now);
    return;
  }
  await startTest(state, now);
}

function endActiveSession(state: TuiAppState): void {
  if (state.sessionStore === undefined) {
    state.session = { ...state.session, status: "local sessions unavailable" };
    return;
  }
  const active = state.session.active ?? state.sessionStore.getActive();
  if (active === null) {
    state.session = { ...state.session, status: "no active session" };
    goToScreen(state, "sessions", { push: true });
    return;
  }
  const completed = state.sessionStore.complete(active.id);
  state.session = {
    ...state.session,
    active: null,
    summary: state.sessionStore.getSummary(active.id),
    recent: state.sessionStore.list(),
    status:
      completed === null
        ? "session not found"
        : `ended ${completed.name ?? "session"}`,
  };
  goToScreen(state, "sessions", { push: true });
}

async function exportSelectedHistoryResult(state: TuiAppState): Promise<void> {
  const selected = selectedHistoryResult(state);
  if (selected === null) {
    state.history = { ...state.history, status: "no result selected" };
    return;
  }
  await exportHistoryResult(state, selected.id);
}

async function exportHistoryResult(
  state: TuiAppState,
  id: string,
): Promise<string> {
  if (state.historyStore === undefined) {
    state.history = { ...state.history, status: "local history unavailable" };
    return "local history unavailable";
  }
  const exported = await state.historyStore.exportResult(id);
  if (!exported.ok) {
    state.history = {
      ...state.history,
      status: exported.error,
    };
    return exported.error;
  }
  const status = `exported ${exported.path} ${exported.bytes} bytes`;
  state.history = {
    ...state.history,
    status,
  };
  return status;
}

function applyHistoryFilterText(state: TuiAppState): void {
  const parsed = parseHistoryFilter(state.history.filterText);
  if (parsed.errors.length > 0) {
    state.history = {
      ...state.history,
      filterErrors: parsed.errors,
      status: parsed.errors[0] ?? "invalid filter",
    };
    return;
  }
  state.history = {
    ...state.history,
    filter: parsed.filter,
    sort: parsed.sort ?? state.history.sort,
    inputMode: "none",
    appliedFilterText: state.history.filterText.trim(),
    filterErrors: [],
    list: { cursor: 0, offset: 0 },
    status:
      state.history.filterText.trim().length === 0
        ? "filter cleared"
        : `filter ${state.history.filterText.trim()}`,
  };
  refreshHistory(state);
}

function selectedHistoryResult(state: TuiAppState): SavedResult | null {
  return state.history.results[state.history.list.cursor] ?? null;
}

async function startTest(state: TuiAppState, now: number): Promise<void> {
  if (state.engine.getState().status === "complete") {
    await continueAppState(state, now);
    return;
  }
  state.screen = "test";
  state.previousScreen = "test";
}

async function applyDashboardKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "1":
    case "t":
      await startTest(state, now);
      return false;
    case "2":
    case "s":
      openStats(state, "dashboard");
      return false;
    case "3":
    case "g":
      openOverlay(state, "settings");
      return false;
    case "4":
    case "?":
      openOverlay(state, "help");
      return false;
    case "5":
      openOverlay(state, "commandPalette");
      return false;
    case "h":
      openHistory(state);
      return false;
    case "#":
      openTags(state);
      return false;
    case "l":
      await openLibrary(state);
      return false;
    case "p":
      openSessions(state);
      return false;
    case "j":
      moveDashboardRecentCursor(state, 1);
      return false;
    case "k":
      moveDashboardRecentCursor(state, -1);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyHistoryKey(
  state: TuiAppState,
  text: string,
): Promise<boolean> {
  const key = text.toLowerCase();
  switch (key) {
    case "j":
      moveHistoryCursor(state, 1);
      return false;
    case "k":
      moveHistoryCursor(state, -1);
      return false;
    case "/":
    case "f":
      state.history = {
        ...state.history,
        inputMode: "filter",
        filterText: state.history.appliedFilterText,
        status: "enter filter",
      };
      return false;
    case "x":
      state.history = {
        ...state.history,
        filter: {},
        filterText: "",
        appliedFilterText: "",
        filterErrors: [],
        list: { cursor: 0, offset: 0 },
        status: "filter cleared",
      };
      refreshHistory(state);
      return false;
    case "d":
      armHistoryDelete(state);
      return false;
    case "e":
      await exportSelectedHistoryResult(state);
      return false;
    case "o":
      await exportHistoryResults(state, "json");
      return false;
    case "c":
      await exportHistoryResults(state, "csv");
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

function applyTagsKey(state: TuiAppState, text: string): boolean {
  const key = text.toLowerCase();
  switch (key) {
    case "j":
      moveTagCursor(state, 1);
      return false;
    case "k":
      moveTagCursor(state, -1);
      return false;
    case "r": {
      const tag = selectedTag(state);
      if (tag === null) {
        state.tags = { ...state.tags, status: "no tag selected" };
        return false;
      }
      state.tags = {
        ...state.tags,
        inputMode: "renameTag",
        draft: tag.name,
        status: "rename tag",
      };
      return false;
    }
    case "d": {
      const tag = selectedTag(state);
      if (tag === null) {
        state.tags = { ...state.tags, status: "no tag selected" };
        return false;
      }
      state.tags = {
        ...state.tags,
        pendingDeleteTag: tag.name,
        status: `delete tag ${tag.name}? y/n`,
      };
      return false;
    }
    case "n":
      state.tags = {
        ...state.tags,
        inputMode: "defaultTags",
        draft: formatTagListForEdit(state.config.defaultResultTags),
        status: "edit default tags",
      };
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyLibraryKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  const key = text.toLowerCase();
  switch (key) {
    case "1":
      setLibraryTab(state, "custom");
      return false;
    case "2":
      setLibraryTab(state, "quotes");
      return false;
    case "h":
      setLibraryTab(state, "custom");
      return false;
    case "l":
      setLibraryTab(state, "quotes");
      return false;
    case "j":
      moveLibraryCursor(state, 1);
      return false;
    case "k":
      moveLibraryCursor(state, -1);
      return false;
    case "n":
      if (state.library.tab === "custom") beginCustomTextCreate(state);
      return false;
    case "e":
      if (state.library.tab === "custom") beginCustomTextEdit(state);
      return false;
    case "d":
      armLibraryDelete(state);
      return false;
    case "t":
      if (state.library.tab === "quotes") {
        await startFavoriteQuotePool(state, now);
      } else {
        await startSelectedCustomText(state, now);
      }
      return false;
    case "f":
      await toggleCurrentQuoteFavorite(state);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyResultDetailKey(
  state: TuiAppState,
  text: string,
): Promise<boolean> {
  const key = text.toLowerCase();
  const detail = state.history.detail;
  if (detail === null) {
    if (key === "q") return true;
    goBack(state);
    return false;
  }

  switch (key) {
    case "d":
      state.history = {
        ...state.history,
        pendingDeleteId: detail.id,
        status: `delete ${shortId(detail.id)}? y/n`,
      };
      return false;
    case "#":
    case "t":
      openResultTagEditor(state, detail);
      return false;
    case "e":
      await exportHistoryResult(state, detail.id);
      return false;
    case "v":
      openReplayForResult(state, detail);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyResultKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "c":
      await continueAppState(state, now);
      return false;
    case "s":
      if (state.session.active !== null) {
        refreshSessions(state);
        goToScreen(state, "sessions", { push: true });
        return false;
      }
      openStats(state, "result");
      return false;
    case "p":
      await practiceMissedWords(state, now);
      return false;
    case "f":
      await toggleCurrentQuoteFavorite(state);
      return false;
    case "h":
      openHistory(state);
      return false;
    case "l":
      await openLibrary(state);
      return false;
    case "d":
      armSavedResultDelete(state);
      return false;
    case "e":
      await exportSavedResult(state);
      return false;
    case "v":
      openSavedResultReplay(state);
      return false;
    case "#":
    case "t":
      openResultTagEditor(state, state.savedResult);
      return false;
    case "x":
      if (state.session.active === null) return false;
      endActiveSession(state);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applySessionsKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  switch (text.toLowerCase()) {
    case "n":
      await startSession(state, now, {
        name: "10 test session",
        plannedTests: 10,
        mode: "fixed-tests",
      });
      return false;
    case "f":
      await startSession(state, now, {
        name: "Free session",
        mode: "free",
      });
      return false;
    case "c":
      await continueSessionTest(state, now);
      return false;
    case "x":
      endActiveSession(state);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

async function applyStatsKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  const key = text.toLowerCase();
  const directTab = statsTabForKey(key);
  if (directTab !== null) {
    state.statsTab = directTab;
    return false;
  }

  switch (key) {
    case "a":
      state.statsChartMode = nextStatsChartMode(state.statsChartMode);
      return false;
    case "h":
    case "p":
    case "[":
      moveStatsTab(state, -1);
      return false;
    case "l":
    case "n":
    case "]":
      moveStatsTab(state, 1);
      return false;
    case "t":
      await startTest(state, now);
      return false;
    case "c":
      await continueAppState(state, now);
      return false;
    case "e":
      await exportStatsSummary(state);
      return false;
    case "m":
      goHome(state);
      return false;
    case "q":
      return true;
    default:
      return false;
  }
}

const STATS_TABS: readonly TuiStatsTab[] = [
  "overview",
  "trends",
  "distribution",
  "accuracy",
  "weak",
  "calendar",
  "compare",
];

function statsTabForKey(key: string): TuiStatsTab | null {
  const index = Number.parseInt(key, 10) - 1;
  if (!Number.isInteger(index)) return null;
  return STATS_TABS[index] ?? null;
}

function moveStatsTab(state: TuiAppState, delta: number): void {
  const current = STATS_TABS.indexOf(state.statsTab);
  const next =
    (current + delta + STATS_TABS.length * Math.ceil(Math.abs(delta) + 1)) %
    STATS_TABS.length;
  state.statsTab = STATS_TABS[next] ?? "overview";
}

function nextStatsChartMode(mode: TuiStatsChartMode): TuiStatsChartMode {
  if (mode === "both") return "raw";
  if (mode === "raw") return "average";
  return "both";
}

async function applySettingsKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<void> {
  switch (text.toLowerCase()) {
    case "w":
      if (await setMode(state, "words", now))
        setSettingsStatus(state, "mode words");
      break;
    case "t":
      if (await setMode(state, "time", now))
        setSettingsStatus(state, "mode time");
      break;
    case "o":
      if (await setMode(state, "quote", now))
        setSettingsStatus(state, "mode quote");
      break;
    case "p":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.punctuation = !config.punctuation;
        })
      ) {
        setSettingsStatus(
          state,
          `punctuation ${onOffSetting(state.config.punctuation)}`,
        );
      }
      break;
    case "n":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.numbers = !config.numbers;
        })
      ) {
        setSettingsStatus(
          state,
          `numbers ${onOffSetting(state.config.numbers)}`,
        );
      }
      break;
    case "d":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.difficulty = nextValue(config.difficulty, [
            "normal",
            "expert",
            "master",
          ]);
        })
      ) {
        setSettingsStatus(state, `difficulty ${state.config.difficulty}`);
      }
      break;
    case "s":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.stopOnError = nextValue(config.stopOnError, [
            "off",
            "word",
            "letter",
          ]);
        })
      ) {
        setSettingsStatus(state, `stop on error ${state.config.stopOnError}`);
      }
      break;
    case "r":
      state.config.resultSaving = !state.config.resultSaving;
      setSettingsStatus(
        state,
        `save results ${onOffSetting(state.config.resultSaving)}`,
      );
      break;
    case "c":
      state.config.compactMode = !state.config.compactMode;
      setSettingsStatus(
        state,
        `compact mode ${onOffSetting(state.config.compactMode)}`,
      );
      break;
    case "+":
      await adjustSettingsNumberOrLimit(state, 1, now);
      break;
    case "-":
      await adjustSettingsNumberOrLimit(state, -1, now);
      break;
    default:
      break;
  }
}

async function applySettingsInsertKey(
  state: TuiAppState,
  text: string,
  now: number,
): Promise<boolean> {
  const key = text.toLowerCase();
  if (key === "q") return true;
  if (key === "b") {
    closeOverlay(state);
    return false;
  }
  if (key === "j") {
    moveSettingsCursor(state, 1);
    return false;
  }
  if (key === "k") {
    moveSettingsCursor(state, -1);
    return false;
  }
  if (key === "h" || key === "[") {
    setSettingsTab(state, nextSettingsTab(state.settings.tab, -1));
    return false;
  }
  if (key === "l" || key === "]") {
    setSettingsTab(state, nextSettingsTab(state.settings.tab, 1));
    return false;
  }
  const tab = settingsTabForKey(key);
  if (tab !== null) {
    setSettingsTab(state, tab);
    return false;
  }
  if (key === " ") {
    await applySelectedSettingsItem(state, 1, now);
    return false;
  }

  await applySettingsKey(state, text, now);
  return false;
}

async function applySelectedSettingsItem(
  state: TuiAppState,
  direction: number,
  now: number,
): Promise<void> {
  const item = selectedSettingsItem(state);
  if (item === null) return;
  await applySettingsItem(state, item.id, direction, now);
}

async function applySettingsItem(
  state: TuiAppState,
  id: SettingsItemId,
  direction: number,
  now: number,
): Promise<void> {
  switch (id) {
    case "mode":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.mode = cycleValue(
            config.mode,
            SETTINGS_MODE_VALUES,
            direction,
          );
        })
      ) {
        setSettingsStatus(state, `mode ${state.config.mode}`);
      }
      break;
    case "words":
      if (state.config.mode === "words") {
        if (
          !(await updateConfigWithRestart(state, now, (config) => {
            config.words = clamp(config.words + direction * 5, 1, 1000);
          }))
        ) {
          break;
        }
      } else {
        state.config.words = clamp(state.config.words + direction * 5, 1, 1000);
      }
      setSettingsStatus(state, `words ${state.config.words}`);
      break;
    case "time":
      if (state.config.mode === "time") {
        if (
          !(await updateConfigWithRestart(state, now, (config) => {
            config.time = clamp(config.time + direction * 5, 1, 3600);
          }))
        ) {
          break;
        }
      } else {
        state.config.time = clamp(state.config.time + direction * 5, 1, 3600);
      }
      setSettingsStatus(state, `time ${state.config.time}s`);
      break;
    case "quoteLength":
      if (state.config.mode === "quote") {
        if (
          !(await updateConfigWithRestart(state, now, (config) => {
            config.quoteLength = cycleValue(
              config.quoteLength,
              [0, 1, 2, 3] as const,
              direction,
            );
            config.quoteId = null;
          }))
        ) {
          break;
        }
      } else {
        state.config.quoteLength = cycleValue(
          state.config.quoteLength,
          [0, 1, 2, 3] as const,
          direction,
        );
        state.config.quoteId = null;
      }
      setSettingsStatus(state, `quote length ${state.config.quoteLength}`);
      break;
    case "language":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.language = cycleValue(
            config.language,
            SETTINGS_LANGUAGE_VALUES,
            direction,
          );
        })
      ) {
        setSettingsStatus(state, `language ${state.config.language}`);
      }
      break;
    case "punctuation":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.punctuation = !config.punctuation;
        })
      ) {
        setSettingsStatus(
          state,
          `punctuation ${onOffSetting(state.config.punctuation)}`,
        );
      }
      break;
    case "numbers":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.numbers = !config.numbers;
        })
      ) {
        setSettingsStatus(
          state,
          `numbers ${onOffSetting(state.config.numbers)}`,
        );
      }
      break;
    case "difficulty":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.difficulty = cycleValue(
            config.difficulty,
            ["normal", "expert", "master"] as const,
            direction,
          );
        })
      ) {
        setSettingsStatus(state, `difficulty ${state.config.difficulty}`);
      }
      break;
    case "stopOnError":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.stopOnError = cycleValue(
            config.stopOnError,
            ["off", "word", "letter"] as const,
            direction,
          );
        })
      ) {
        setSettingsStatus(state, `stop on error ${state.config.stopOnError}`);
      }
      break;
    case "blindMode":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.blindMode = !config.blindMode;
        })
      ) {
        setSettingsStatus(
          state,
          `blind mode ${onOffSetting(state.config.blindMode)}`,
        );
      }
      break;
    case "lazyMode":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.lazyMode = !config.lazyMode;
        })
      ) {
        setSettingsStatus(
          state,
          `lazy mode ${onOffSetting(state.config.lazyMode)}`,
        );
      }
      break;
    case "funbox":
      if (
        await updateConfigWithRestart(state, now, (config) => {
          config.funboxes = nextFunboxes(config.funboxes, direction);
        })
      ) {
        setSettingsStatus(
          state,
          `funbox ${state.config.funboxes.join(", ") || "none"}`,
        );
      }
      break;
    case "theme":
      state.config.theme = cycleValue(
        state.config.theme,
        SETTINGS_THEME_VALUES,
        direction,
      );
      setSettingsStatus(state, `theme ${state.config.theme} after restart`);
      break;
    case "colorMode":
      state.config.colorMode = cycleValue(
        state.config.colorMode,
        SETTINGS_COLOR_MODE_VALUES,
        direction,
      );
      setSettingsStatus(state, `color mode ${state.config.colorMode}`);
      break;
    case "compactMode":
      state.config.compactMode = !state.config.compactMode;
      setSettingsStatus(
        state,
        `compact mode ${onOffSetting(state.config.compactMode)}`,
      );
      break;
    case "maxWordRows":
      state.config.maxWordRows = clamp(
        state.config.maxWordRows + direction,
        1,
        20,
      );
      setSettingsStatus(state, `max word rows ${state.config.maxWordRows}`);
      break;
    case "showCommandHints":
      state.config.showCommandHints = !state.config.showCommandHints;
      setSettingsStatus(
        state,
        `command hints ${onOffSetting(state.config.showCommandHints)}`,
      );
      break;
    case "resultSaving":
      state.config.resultSaving = !state.config.resultSaving;
      setSettingsStatus(
        state,
        `save results ${onOffSetting(state.config.resultSaving)}`,
      );
      break;
    case "replaySaving":
      state.config.replaySaving = !state.config.replaySaving;
      setSettingsStatus(
        state,
        `save replays ${onOffSetting(state.config.replaySaving)}`,
      );
      break;
    case "defaultResultTags":
      openDefaultTagsEditor(state);
      break;
    case "promptForTagsAfterTest":
      state.config.promptForTagsAfterTest =
        !state.config.promptForTagsAfterTest;
      setSettingsStatus(
        state,
        `prompt after test ${onOffSetting(state.config.promptForTagsAfterTest)}`,
      );
      break;
    case "openTags":
      openTags(state);
      break;
    default:
      setSettingsStatus(state, "read only");
      break;
  }
}

async function adjustSettingsNumberOrLimit(
  state: TuiAppState,
  direction: number,
  now: number,
): Promise<void> {
  const item = selectedSettingsItem(state);
  if (
    item !== null &&
    (item.id === "words" || item.id === "time" || item.id === "maxWordRows")
  ) {
    await applySettingsItem(state, item.id, direction, now);
    return;
  }
  if (await adjustLimit(state, direction, now)) {
    setSettingsStatus(
      state,
      state.config.mode === "time"
        ? `time ${state.config.time}s`
        : `words ${state.config.words}`,
    );
  }
}

function moveSettingsCursor(state: TuiAppState, delta: number): void {
  const items = settingsItems(state.config, state.settings.tab);
  const current = currentSettingsList(state);
  state.settings = {
    ...state.settings,
    lists: {
      ...state.settings.lists,
      [state.settings.tab]: moveListCursor(
        current,
        items.length,
        delta,
        items.length,
      ),
    },
    status: null,
  };
}

function setSettingsTab(state: TuiAppState, tab: SettingsTab): void {
  state.settings = {
    ...state.settings,
    tab,
    status: null,
  };
}

function selectedSettingsItem(
  state: TuiAppState,
): { id: SettingsItemId } | null {
  const items = settingsItems(state.config, state.settings.tab);
  return items[currentSettingsList(state).cursor] ?? items[0] ?? null;
}

function currentSettingsList(state: TuiAppState): ListNavigationState {
  return state.settings.lists[state.settings.tab];
}

function setSettingsStatus(state: TuiAppState, status: string): void {
  state.settings = { ...state.settings, status };
}

async function updateConfigWithRestart(
  state: TuiAppState,
  now: number,
  mutate: (config: TuiConfig) => void,
): Promise<boolean> {
  const previousConfig = cloneTuiConfig(state.config);
  const previousSeed = state.contentSeed;
  mutate(state.config);
  try {
    await restartWithConfig(state, now);
    return true;
  } catch (error) {
    state.config = previousConfig;
    state.contentSeed = previousSeed;
    setSettingsStatus(
      state,
      error instanceof Error ? error.message : "config update failed",
    );
    return false;
  }
}

function createSettingsState(): TuiSettingsState {
  return {
    tab: "test",
    lists: {
      test: { cursor: 0, offset: 0 },
      appearance: { cursor: 0, offset: 0 },
      saving: { cursor: 0, offset: 0 },
      tags: { cursor: 0, offset: 0 },
      keys: { cursor: 0, offset: 0 },
    },
    status: null,
  };
}

function onOffSetting(value: boolean): string {
  return value ? "on" : "off";
}

function cycleValue<const T>(
  current: T,
  values: readonly T[],
  direction: number,
): T {
  const currentIndex = values.indexOf(current);
  const index = currentIndex === -1 ? 0 : currentIndex;
  const next =
    (index + direction + values.length * Math.ceil(Math.abs(direction) + 1)) %
    values.length;
  return values[next] ?? values[0] ?? current;
}

async function runLegacyPaletteNumber(
  state: TuiAppState,
  key: string,
  now: number,
): Promise<void> {
  const commandByKey: Record<string, CommandId> = {
    "1": "togglePunctuation",
    "2": "toggleNumbers",
    "3": "words25",
    "4": "time30",
    "5": "restart",
    "6": "openSettings",
    "7": "openHelp",
    "8": "goDashboard",
    "9": "openStats",
  };
  const command = commandByKey[key];
  if (command !== undefined) {
    await runCommandById(state, command, now);
  }
}

async function runSelectedPaletteCommand(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const items = commandPaletteItems(state);
  const selected = items[state.commandPalette.cursor] ?? items[0];
  if (selected === undefined) {
    state.commandPalette = {
      ...state.commandPalette,
      status: "no matching command",
    };
    return;
  }
  await runCommandById(state, selected.id, now);
}

async function runCommandById(
  state: TuiAppState,
  id: CommandId,
  now: number,
): Promise<void> {
  if (!commandEnabled(state, id)) {
    state.commandPalette = {
      ...state.commandPalette,
      status: "command unavailable",
    };
    return;
  }

  const paletteReturnScreen =
    state.screen === "commandPalette"
      ? (state.navigationStack.at(-1)?.screen ??
        normalizeHomeScreen(state.previousScreen))
      : normalizeHomeScreen(state.previousScreen);

  switch (id) {
    case "startTest":
      closePaletteIfOpen(state);
      await startTest(state, now);
      break;
    case "continueTest":
      closePaletteIfOpen(state);
      await continueAppState(state, now);
      break;
    case "restart":
      closePaletteIfOpen(state);
      restartAppState(state, now);
      break;
    case "openStats":
      closePaletteIfOpen(state);
      openStatsIfNeeded(state, paletteReturnScreen);
      break;
    case "openHistory":
      closePaletteIfOpen(state);
      openHistory(state);
      break;
    case "openTags":
      closePaletteIfOpen(state);
      openTags(state);
      break;
    case "openLibrary":
      closePaletteIfOpen(state);
      await openLibrary(state);
      break;
    case "openSessions":
      closePaletteIfOpen(state);
      openSessions(state);
      break;
    case "openSettings":
      closePaletteIfOpen(state);
      openOverlay(state, "settings");
      break;
    case "openHelp":
      closePaletteIfOpen(state);
      openOverlay(state, "help");
      break;
    case "goDashboard":
      goHome(state);
      break;
    case "togglePunctuation":
      await updateConfigWithRestart(state, now, (config) => {
        config.punctuation = !config.punctuation;
      });
      closePaletteIfOpen(state);
      break;
    case "toggleNumbers":
      await updateConfigWithRestart(state, now, (config) => {
        config.numbers = !config.numbers;
      });
      closePaletteIfOpen(state);
      break;
    case "toggleResultSaving":
      state.config.resultSaving = !state.config.resultSaving;
      closePaletteIfOpen(state);
      break;
    case "toggleCompactMode":
      state.config.compactMode = !state.config.compactMode;
      closePaletteIfOpen(state);
      break;
    case "togglePromptTags":
      state.config.promptForTagsAfterTest =
        !state.config.promptForTagsAfterTest;
      closePaletteIfOpen(state);
      break;
    case "modeWords":
      await setMode(state, "words", now);
      closePaletteIfOpen(state);
      break;
    case "modeTime":
      await setMode(state, "time", now);
      closePaletteIfOpen(state);
      break;
    case "words25":
      await updateConfigWithRestart(state, now, (config) => {
        config.mode = "words";
        config.words = 25;
      });
      closePaletteIfOpen(state);
      break;
    case "time30":
      await updateConfigWithRestart(state, now, (config) => {
        config.mode = "time";
        config.time = 30;
      });
      closePaletteIfOpen(state);
      break;
    case "quote":
      await setMode(state, "quote", now);
      closePaletteIfOpen(state);
      break;
    case "modeCustom":
      await setMode(state, "custom", now);
      closePaletteIfOpen(state);
      break;
    case "modeZen":
      await setMode(state, "zen", now);
      closePaletteIfOpen(state);
      break;
    case "quoteShort":
      await setQuoteLength(state, 0, now);
      break;
    case "quoteMedium":
      await setQuoteLength(state, 1, now);
      break;
    case "quoteLong":
      await setQuoteLength(state, 2, now);
      break;
    case "languageEnglish":
      await setLanguage(state, "english", now);
      break;
    case "languageEnglish1k":
      await setLanguage(state, "english_1k", now);
      break;
    case "themeSerikaDark":
      setTheme(state, "serika_dark");
      break;
    case "theme9009":
      setTheme(state, "9009");
      break;
    case "exportHistory":
      closePaletteIfOpen(state);
      await exportHistoryResults(state, "json");
      break;
    case "exportHistoryCsv":
      closePaletteIfOpen(state);
      await exportHistoryResults(state, "csv");
      break;
    case "exportStatsSummary":
      closePaletteIfOpen(state);
      await exportStatsSummary(state);
      break;
    case "exportSelectedResult":
      closePaletteIfOpen(state);
      await exportCommandTargetResult(state);
      break;
    case "deleteSelectedResult":
      closePaletteIfOpen(state);
      armCommandTargetResultDelete(state);
      break;
    case "createFreeSession":
      closePaletteIfOpen(state);
      await startSession(state, now, {
        name: "Free session",
        mode: "free",
      });
      break;
    case "createTenTestSession":
      closePaletteIfOpen(state);
      await startSession(state, now, {
        name: "10 test session",
        plannedTests: 10,
        mode: "fixed-tests",
      });
      break;
    case "endSession":
      closePaletteIfOpen(state);
      endActiveSession(state);
      break;
    case "editResultTags":
      closePaletteIfOpen(state);
      openResultTagEditor(state, commandTargetResult(state));
      break;
    case "editDefaultTags":
      closePaletteIfOpen(state);
      openDefaultTagsEditor(state);
      break;
    case "createCustomText":
      closePaletteIfOpen(state);
      await openLibrary(state);
      setLibraryTab(state, "custom");
      beginCustomTextCreate(state);
      break;
    case "toggleQuoteFavorite":
      closePaletteIfOpen(state);
      await toggleCurrentQuoteFavorite(state);
      break;
    case "testFavoriteQuotesOnly":
      closePaletteIfOpen(state);
      await openLibrary(state);
      setLibraryTab(state, "quotes");
      await startFavoriteQuotePool(state, now);
      break;
    case "tagResultDaily":
      closePaletteIfOpen(state);
      tagCommandTargetResult(state, "Daily");
      break;
    case "tagResultWarmup":
      closePaletteIfOpen(state);
      tagCommandTargetResult(state, "Warmup");
      break;
    case "filterHistoryWords":
      closePaletteIfOpen(state);
      applyQuickHistoryFilter(state, "mode:words", { mode: "words" });
      break;
    case "filterHistoryTime":
      closePaletteIfOpen(state);
      applyQuickHistoryFilter(state, "mode:time", { mode: "time" });
      break;
    case "filterHistoryQuote":
      closePaletteIfOpen(state);
      applyQuickHistoryFilter(state, "mode:quote", { mode: "quote" });
      break;
    case "clearHistoryFilter":
      closePaletteIfOpen(state);
      applyQuickHistoryFilter(state, "", {});
      break;
    case "sortHistoryBestWpm":
      closePaletteIfOpen(state);
      applyQuickHistoryFilter(
        state,
        state.history.appliedFilterText,
        state.history.filter,
        "wpmDesc",
      );
      break;
    case "filterSelectedTag":
      closePaletteIfOpen(state);
      openHistoryForSelectedTag(state);
      break;
    case "practiceMissedWords":
      closePaletteIfOpen(state);
      await practiceMissedWords(state, now);
      break;
  }
}

function closePaletteIfOpen(state: TuiAppState): void {
  if (state.screen === "commandPalette") {
    closeOverlay(state);
  }
}

function openStatsIfNeeded(state: TuiAppState, previous: TuiScreen): void {
  refreshAppStats(state);
  if (state.screen === "stats") return;
  openStats(state, previous === "stats" ? "dashboard" : previous);
}

async function setQuoteLength(
  state: TuiAppState,
  quoteLength: TuiConfig["quoteLength"],
  now: number,
): Promise<boolean> {
  const updated = await updateConfigWithRestart(state, now, (config) => {
    config.quoteLength = quoteLength;
    config.quoteId = null;
    config.mode = "quote";
  });
  closePaletteIfOpen(state);
  return updated;
}

async function setLanguage(
  state: TuiAppState,
  language: string,
  now: number,
): Promise<boolean> {
  const updated = await updateConfigWithRestart(state, now, (config) => {
    config.language = language;
  });
  closePaletteIfOpen(state);
  return updated;
}

function setTheme(state: TuiAppState, theme: string): void {
  state.config.theme = theme;
  closePaletteIfOpen(state);
}

async function exportHistoryResults(
  state: TuiAppState,
  format: ResultExportFormat = "json",
): Promise<void> {
  if (state.historyStore?.exportResults === undefined) {
    state.history = { ...state.history, status: "history export unavailable" };
    openHistory(state);
    return;
  }
  const exported = await state.historyStore.exportResults(
    {
      ...state.history.filter,
      sort: state.history.sort,
    },
    format,
  );
  state.history = {
    ...state.history,
    status: exported.ok
      ? `exported ${format} ${exported.path} ${exported.bytes} bytes`
      : exported.error,
  };
  openHistory(state);
}

async function exportStatsSummary(state: TuiAppState): Promise<void> {
  if (state.exportStats === undefined) {
    state.statsStatus = "stats export unavailable";
    if (state.screen !== "stats")
      openStats(state, normalizeHomeScreen(state.screen));
    return;
  }
  const exported = await state.exportStats();
  const status = exported.ok
    ? `exported stats ${exported.path} ${exported.bytes} bytes`
    : exported.error;
  state.statsStatus = status;
  if (state.screen !== "stats")
    openStats(state, normalizeHomeScreen(state.screen));
}

async function exportCommandTargetResult(state: TuiAppState): Promise<void> {
  const result = commandTargetResult(state);
  if (result === null) {
    state.history = { ...state.history, status: "no result selected" };
    openHistory(state);
    return;
  }
  await exportHistoryResult(state, result.id);
}

function armCommandTargetResultDelete(state: TuiAppState): void {
  const result = commandTargetResult(state);
  if (result === null) {
    state.history = { ...state.history, status: "no result selected" };
    openHistory(state);
    return;
  }
  state.history = {
    ...state.history,
    pendingDeleteId: result.id,
    detail:
      state.history.detail?.id === result.id ? state.history.detail : null,
    status: `delete ${shortId(result.id)}? y/n`,
  };
  if (state.screen !== "resultDetail" && state.screen !== "history") {
    refreshHistory(state);
    goToScreen(state, "history", { push: true });
  }
}

function openDefaultTagsEditor(state: TuiAppState): void {
  state.tags = {
    ...state.tags,
    inputMode: "defaultTags",
    draft: formatTagListForEdit(state.config.defaultResultTags),
    status: "edit default tags",
  };
  goToScreen(state, "tagEditor", { push: true });
}

function tagCommandTargetResult(state: TuiAppState, tag: string): void {
  const result = commandTargetResult(state);
  if (result === null || state.tagStore === undefined) {
    state.resultStatus = "no saved result to tag";
    return;
  }
  const tags = state.tagStore.setResultTags(
    result.id,
    normalizeTagList([...result.tags, tag]),
  );
  const saved = state.tagStore.getResult(result.id);
  state.savedResult =
    state.savedResult?.id === result.id ? saved : state.savedResult;
  state.history = {
    ...state.history,
    detail:
      state.history.detail?.id === result.id ? saved : state.history.detail,
    results: state.history.results.map((historyResult) =>
      historyResult.id === result.id && saved !== null ? saved : historyResult,
    ),
  };
  refreshTags(state);
  state.resultStatus = `saved tags ${tags.join(" ") || "none"}`;
}

function applyQuickHistoryFilter(
  state: TuiAppState,
  filterText: string,
  filter: ResultFilter,
  sort: ResultSort = state.history.sort,
): void {
  state.history = {
    ...state.history,
    filter,
    filterText,
    appliedFilterText: filterText,
    sort,
    inputMode: "none",
    filterErrors: [],
    list: { cursor: 0, offset: 0 },
    status: filterText.length === 0 ? "filter cleared" : `filter ${filterText}`,
  };
  refreshHistory(state);
  goToScreen(state, "history", { push: true });
}

async function practiceMissedWords(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const result = commandTargetResult(state);
  if (result === null) {
    state.resultStatus = "no saved result for practice";
    return;
  }
  if (
    state.historyStore?.getPracticeWords !== undefined &&
    state.historyStore.getPracticeWords(result.id).length === 0
  ) {
    state.resultStatus = "No missed words available for practice";
    return;
  }
  const previousConfig = cloneTuiConfig(state.config);
  state.config.mode = "custom";
  state.config.practiceMissed = true;
  state.config.practiceResultId = result.id;
  try {
    await restartWithConfig(state, now);
    state.screen = "test";
    state.previousScreen = "test";
  } catch (error) {
    state.config = previousConfig;
    state.resultStatus =
      error instanceof Error
        ? error.message
        : "missed-word practice unavailable";
  }
}

function commandTargetResult(state: TuiAppState): SavedResult | null {
  const activeScreen = activeCommandScreen(state);
  if (activeScreen === "resultDetail") return state.history.detail;
  if (activeScreen === "history") return selectedHistoryResult(state);
  if (activeScreen === "result") return state.savedResult;
  return (
    state.savedResult ?? state.history.detail ?? selectedHistoryResult(state)
  );
}

function activeCommandScreen(state: TuiAppState): TuiScreen {
  if (state.screen !== "commandPalette") return state.screen;
  return state.navigationStack.at(-1)?.screen ?? state.previousScreen;
}

function commandEnabled(state: TuiAppState, id: CommandId): boolean {
  switch (id) {
    case "continueTest":
      return state.engine.getState().status === "complete";
    case "modeCustom":
      return (
        state.config.customText !== null ||
        state.config.customTextName !== null ||
        state.config.practiceMissed
      );
    case "exportHistory":
    case "exportHistoryCsv":
      return state.historyStore?.exportResults !== undefined;
    case "exportStatsSummary":
      return state.exportStats !== undefined;
    case "exportSelectedResult":
    case "deleteSelectedResult":
      return (
        state.historyStore !== undefined && commandTargetResult(state) !== null
      );
    case "createFreeSession":
    case "createTenTestSession":
      return state.sessionStore !== undefined && state.session.active === null;
    case "endSession":
      return state.session.active !== null;
    case "editResultTags":
    case "tagResultDaily":
    case "tagResultWarmup":
      return (
        state.tagStore !== undefined && commandTargetResult(state) !== null
      );
    case "createCustomText":
    case "testFavoriteQuotesOnly":
      return state.contentStore !== undefined;
    case "toggleQuoteFavorite":
      return (
        state.contentStore !== undefined && currentQuoteTarget(state) !== null
      );
    case "filterSelectedTag":
      return selectedTag(state) !== null;
    case "practiceMissedWords":
      return (
        state.historyStore !== undefined && commandTargetResult(state) !== null
      );
    default:
      return true;
  }
}

function movePaletteCursor(state: TuiAppState, delta: number): void {
  const itemCount = commandPaletteItems(state).length;
  state.commandPalette = {
    ...state.commandPalette,
    cursor: moveListCursor(
      { cursor: state.commandPalette.cursor, offset: 0 },
      itemCount,
      delta,
      itemCount,
    ).cursor,
    status: null,
  };
}

async function setMode(
  state: TuiAppState,
  mode: TuiMode,
  now: number,
): Promise<boolean> {
  return await updateConfigWithRestart(state, now, (config) => {
    config.mode = mode;
  });
}

async function adjustLimit(
  state: TuiAppState,
  delta: number,
  now: number,
): Promise<boolean> {
  return await updateConfigWithRestart(state, now, (config) => {
    if (config.mode === "time") {
      config.time = clamp(config.time + delta * 5, 1, 3600);
    } else {
      config.words = clamp(config.words + delta * 5, 1, 1000);
    }
  });
}

async function restartWithConfig(
  state: TuiAppState,
  now: number,
): Promise<void> {
  const snapshot = state.engine.getState();
  if (snapshot.result !== null) state.lastResult = snapshot.result;
  const config = coreConfigFromTui(state.config, snapshot.config);
  if (state.resolveEngineOptions === undefined) {
    state.engineOptions = restartOptionsFromSnapshot(snapshot, config);
  } else {
    state.contentSeed += 1;
    state.engineOptions = await state.resolveEngineOptions(
      cloneTuiConfig(state.config),
      {
        seed: state.contentSeed,
        reason: "config",
      },
    );
  }
  state.engine.restart(state.engineOptions, now);
  state.screen = state.screen === "result" ? "test" : state.screen;
}

function restartOptionsFromSnapshot(
  snapshot: EngineSnapshot,
  config: CoreConfigInput,
): TypingEngineOptions {
  if (config.mode === "words" || config.mode === "time") {
    return { words: wordsForRestart(snapshot.words, config), config };
  }
  return { generated: snapshot.generated, config };
}

function continueOptionsFromSnapshot(
  snapshot: EngineSnapshot,
  config: CoreConfigInput,
  seed: number,
): TypingEngineOptions {
  if (config.mode === "zen") {
    return restartOptionsFromSnapshot(snapshot, config);
  }
  const words = wordsForContinue(snapshot.words, config, seed);
  if (words.length <= 1 && snapshot.words.length <= 1) {
    return restartOptionsFromSnapshot(snapshot, config);
  }
  return {
    generated: {
      ...snapshot.generated,
      words,
      targetText: words.join(" "),
    },
    config,
  };
}

function wordsForRestart(
  words: readonly string[],
  config: CoreConfigInput,
): string[] {
  const source = words.length > 0 ? words : ["the", "quick", "brown", "fox"];
  const count =
    config.mode === "time"
      ? Math.max(source.length, (config.mode2 ?? 30) * 12, 200)
      : Math.max(config.mode2 ?? source.length, 1);
  const output: string[] = [];
  for (let index = 0; index < count; index++) {
    const word = source[index % source.length];
    if (word !== undefined) output.push(word);
  }
  return output;
}

function wordsForContinue(
  words: readonly string[],
  config: CoreConfigInput,
  seed: number,
): string[] {
  const source = words.length > 0 ? words : ["the", "quick", "brown", "fox"];
  if (source.length <= 1) return wordsForRestart(source, config);
  const offset = Math.abs(seed) % source.length;
  const rotated =
    offset === 0
      ? [...source.slice(1), source[0] as string]
      : [...source.slice(offset), ...source.slice(0, offset)];
  return wordsForRestart(rotated, config);
}

function coreConfigFromTui(
  config: TuiConfig,
  fallback: CoreConfigInput,
): CoreConfigInput {
  return {
    ...fallback,
    mode: config.mode,
    mode2:
      config.mode === "time"
        ? config.time
        : config.mode === "words"
          ? config.words
          : config.mode === "quote"
            ? (config.quoteId ?? config.quoteLength)
            : fallback.mode2,
    language: config.language,
    punctuation: config.punctuation,
    numbers: config.numbers,
    difficulty: config.difficulty,
    stopOnError: config.stopOnError,
    blindMode: config.blindMode,
    lazyMode: config.lazyMode,
    funboxes: config.funboxes,
  };
}

function nextValue<const T>(current: T, values: readonly T[]): T {
  const index = values.indexOf(current);
  return values[(index + 1) % values.length] as T;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function isHomeScreen(screen: TuiScreen): boolean {
  return screen === "dashboard" || screen === "menu";
}

function normalizeHomeScreen(screen: TuiScreen): TuiScreen {
  return screen === "menu" ? "dashboard" : screen;
}

function createHistoryState(): TuiHistoryState {
  return {
    filterText: "",
    appliedFilterText: "",
    filter: {},
    sort: "newest",
    inputMode: "none",
    results: [],
    totalCount: 0,
    list: { cursor: 0, offset: 0 },
    detail: null,
    status: null,
    pendingDeleteId: null,
    filterErrors: [],
  };
}

function createReplayState(): TuiReplayState {
  return {
    result: null,
    events: [],
    cursor: 0,
    status: null,
  };
}

function createTagState(): TuiTagState {
  return {
    summaries: [],
    list: { cursor: 0, offset: 0 },
    inputMode: "none",
    draft: "",
    editingResultId: null,
    status: null,
    pendingDeleteTag: null,
  };
}

function createLibraryState(): TuiLibraryState {
  return {
    tab: "custom",
    customTexts: [],
    favoriteQuotes: [],
    customList: { cursor: 0, offset: 0 },
    quoteList: { cursor: 0, offset: 0 },
    inputMode: "none",
    draft: "",
    draftName: "",
    editingCustomName: null,
    pendingDelete: null,
    status: null,
  };
}

function createSessionState(store?: TuiSessionStore): TuiSessionState {
  if (store === undefined) {
    return {
      active: null,
      summary: null,
      recent: [],
      status: null,
    };
  }
  const active = store.getActive();
  return {
    active,
    summary: active === null ? null : store.getSummary(active.id),
    recent: store.list(),
    status: null,
  };
}

function createCommandPaletteState(): TuiCommandPaletteState {
  return {
    query: "",
    cursor: 0,
    status: null,
  };
}

function historyViewportSize(): number {
  return 12;
}

function tagViewportSize(): number {
  return 12;
}

function libraryViewportSize(): number {
  return 12;
}

function tagFilterText(tag: string): string {
  return /^[^\s"\\]+$/u.test(tag) ? `tag:${tag}` : `tag:${JSON.stringify(tag)}`;
}

function deleteLastFilterWord(value: string): string {
  return value.trimEnd().replace(/\S+$/u, "");
}

function deleteLastGrapheme(value: string): string {
  const parts = graphemes(value);
  parts.pop();
  return parts.join("");
}

function shortId(id: string): string {
  return id.slice(0, 8);
}
