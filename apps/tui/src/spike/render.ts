import type { EngineSnapshot } from "@monkeytype/typing-core";
import { renderCommandPaletteScreen } from "../screens/command-palette.js";
import { renderHelpScreen } from "../screens/help.js";
import { renderResultScreen } from "../screens/result.js";
import { renderSettingsScreen } from "../screens/settings.js";
import {
  renderTestScreen,
  renderWords,
  type RenderOptions,
} from "../screens/test.js";
import type { TuiAppState } from "../state/app-state.js";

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
  switch (state.screen) {
    case "settings":
      return renderSettingsScreen(state.config, options);
    case "help":
      return renderHelpScreen(state.config, options);
    case "commandPalette":
      return renderCommandPaletteScreen(state.config, options);
    case "result":
    case "test":
      return renderSpike(state.engine.getState(), options);
    default:
      return renderSpike(state.engine.getState(), options);
  }
}

export { renderWords };
