import type { EngineSnapshot } from "@monkeytype/typing-core";
import { renderCommandPaletteScreen } from "../screens/command-palette.js";
import { renderDashboardScreen } from "../screens/dashboard.js";
import { renderHelpScreen } from "../screens/help.js";
import {
  renderHistoryScreen,
  renderResultDetailScreen,
} from "../screens/history.js";
import { renderLibraryScreen } from "../screens/library.js";
import { renderResultScreen } from "../screens/result.js";
import { renderReplayScreen } from "../screens/replay.js";
import { renderSessionsScreen } from "../screens/sessions.js";
import { renderSettingsScreen } from "../screens/settings.js";
import { renderTagEditorScreen, renderTagsScreen } from "../screens/tags.js";
import { renderStatsScreen } from "../screens/stats.js";
import { renderTestScreen, renderWords } from "../screens/test.js";
import type { RenderOptions } from "../screens/types.js";
import { commandPaletteItems } from "../state/app-state.js";
import type { TuiAppState } from "../state/contracts.js";

export type { RenderOptions };

export function renderSpike(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  if (snapshot.result !== null) {
    return renderResultScreen(snapshot, options);
  }
  return renderTestScreen(snapshot, options);
}

export function renderApp(state: TuiAppState, options: RenderOptions): string {
  const snapshot = state.engine.getState();
  switch (state.screen) {
    case "dashboard":
    case "menu":
      return renderDashboardScreen(
        state.config,
        state.stats,
        state.lastResult ?? snapshot.result,
        state.lists.dashboardRecent,
        options,
        state.historyStore !== undefined,
        state.persistenceStatus,
      );
    case "stats":
      return renderStatsScreen(
        state.stats,
        state.lastResult ?? snapshot.result,
        state.statsChartMode,
        state.statsTab,
        state.config,
        state.statsStatus,
        options,
      );
    case "history":
      return renderHistoryScreen(state.history, options);
    case "resultDetail":
      return renderResultDetailScreen(state.history, options);
    case "replay":
      return renderReplayScreen(state.replay, options);
    case "tags":
      return renderTagsScreen(state.tags, state.config, options);
    case "tagEditor":
      return renderTagEditorScreen(state.tags, options);
    case "library":
      return renderLibraryScreen(state.library, options, {
        currentQuoteAvailable:
          state.contentStore !== undefined &&
          (snapshot.result?.mode === "quote" ||
            state.lastResult?.mode === "quote"),
      });
    case "sessions":
      return renderSessionsScreen(state.session, options);
    case "settings":
      return renderSettingsScreen(
        state.config,
        state.settings,
        options,
        state.stats?.storagePath ?? null,
      );
    case "help":
      return renderHelpScreen(state.config, options);
    case "commandPalette":
      return renderCommandPaletteScreen(
        {
          palette: state.commandPalette,
          items: commandPaletteItems(state),
        },
        options,
      );
    case "result":
      return renderResultScreen(snapshot, options, {
        tagsAvailable: state.savedResult !== null,
        tagStatus: state.resultStatus,
        sessionActive: state.session.active !== null,
        sessionSummary: state.session.summary,
        quoteFavoriteAvailable:
          snapshot.result?.mode === "quote" && state.contentStore !== undefined,
        quoteFavorited:
          snapshot.result?.mode === "quote" &&
          state.contentStore !== undefined &&
          state.contentStore.isFavoriteQuote(
            snapshot.result.language,
            Number(snapshot.result.mode2),
          ),
      });
    case "test":
      return renderSpike(snapshot, options);
    default:
      return renderSpike(snapshot, options);
  }
}

export { renderWords };
