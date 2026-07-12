import {
  TypingEngine,
  type TypingEngineOptions,
} from "@monkeytype/typing-core";
import { cloneTuiConfig, defaultTuiConfig, type TuiConfig } from "../config.js";
import type {
  TuiAppState,
  TuiCommandPaletteState,
  TuiContentStore,
  TuiEngineOptionsResolver,
  TuiHistoryState,
  TuiHistoryStore,
  TuiLibraryState,
  TuiReplayState,
  TuiSessionState,
  TuiSessionStore,
  TuiSettingsState,
  TuiStatsExporter,
  TuiStatsLoader,
  TuiTagState,
  TuiTagStore,
} from "./contracts.js";

export type CreateAppStateOptions = {
  resolveEngineOptions?: TuiEngineOptionsResolver;
  loadStats?: TuiStatsLoader;
  exportStats?: TuiStatsExporter;
  historyStore?: TuiHistoryStore;
  tagStore?: TuiTagStore;
  contentStore?: TuiContentStore;
  sessionStore?: TuiSessionStore;
};

export function createAppState(
  engineOptions: TypingEngineOptions,
  config: TuiConfig = defaultTuiConfig,
  options: CreateAppStateOptions = {},
): TuiAppState {
  return {
    engine: new TypingEngine(engineOptions),
    engineOptions,
    config: cloneTuiConfig(config),
    screen: "dashboard",
    previousScreen: "dashboard",
    navigationStack: [],
    lists: { dashboardRecent: { cursor: 0, offset: 0 } },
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
    persistenceStatus: null,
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

export function createCommandPaletteState(): TuiCommandPaletteState {
  return { query: "", cursor: 0, status: null };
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
  return { result: null, events: [], cursor: 0, status: null };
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
    return { active: null, summary: null, recent: [], status: null };
  }
  const active = store.getActive();
  return {
    active,
    summary: active === null ? null : store.getSummary(active.id),
    recent: store.list(),
    status: null,
  };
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
