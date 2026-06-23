import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@monkeytype/local-user-data": fileURLToPath(
        new URL("../../packages/local-user-data/src/index.ts", import.meta.url),
      ),
      "@monkeytype/terminal-assets": fileURLToPath(
        new URL("../../packages/terminal-assets/src/index.ts", import.meta.url),
      ),
      "@monkeytype/typing-core": fileURLToPath(
        new URL("../../packages/typing-core/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    globals: false,
  },
});
