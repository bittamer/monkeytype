import type { EngineSnapshot } from "@monkeytype/typing-core";
import { renderResultScreen } from "../screens/result.js";
import {
  renderTestScreen,
  renderWords,
  type RenderOptions,
} from "../screens/test.js";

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

export { renderWords };
