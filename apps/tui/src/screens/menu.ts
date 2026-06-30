import type { TuiConfig } from "../config.js";
import { renderDashboardScreen } from "./dashboard.js";
import type { RenderOptions } from "./types.js";

export function renderMenuScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  return renderDashboardScreen(
    config,
    null,
    null,
    { cursor: 0, offset: 0 },
    options,
  );
}
