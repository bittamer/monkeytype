import { extendConfig } from "@monkeytype/tsup-config";

export default extendConfig(() => ({
  entry: ["src/cli.ts", "src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node24",
  minify: false,
}));
