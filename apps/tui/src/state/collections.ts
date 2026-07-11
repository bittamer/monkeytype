import type { TuiAppState } from "./contracts.js";
import { moveListCursor } from "./navigation.js";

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
  state.history = {
    ...state.history,
    results: search.results,
    totalCount: search.totalCount,
    list: moveListCursor(
      state.history.list,
      search.results.length,
      0,
      HISTORY_VIEWPORT_SIZE,
    ),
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
      HISTORY_VIEWPORT_SIZE,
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
      TAG_VIEWPORT_SIZE,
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
      LIBRARY_VIEWPORT_SIZE,
    ),
    quoteList: moveListCursor(
      state.library.quoteList,
      favoriteQuotes.length,
      0,
      LIBRARY_VIEWPORT_SIZE,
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
      TAG_VIEWPORT_SIZE,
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
        LIBRARY_VIEWPORT_SIZE,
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
      LIBRARY_VIEWPORT_SIZE,
    ),
    status: null,
  };
}

const HISTORY_VIEWPORT_SIZE = 12;
const TAG_VIEWPORT_SIZE = 12;
const LIBRARY_VIEWPORT_SIZE = 12;
