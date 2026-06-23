import { extendConfig } from "@monkeytype/tsup-config";

export default extendConfig(() => ({
  entry: ["src/cli.ts", "src/index.ts"],
  format: ["esm"],
  noExternal: [
    "@monkeytype/local-user-data",
    "@monkeytype/terminal-assets",
    "@monkeytype/typing-core",
  ],
  platform: "node",
  target: "node24",
  minify: false,
}));
