import type { CoreConfig, CoreConfigInput } from "./schema.js";

export const defaultCoreConfig: CoreConfig = {
  mode: "words",
  mode2: 10,
  language: "english",
  punctuation: false,
  numbers: false,
  difficulty: "normal",
  stopOnError: "off",
  blindMode: false,
  lazyMode: false,
  funboxes: [],
};

export function createCoreConfig(input: CoreConfigInput = {}): CoreConfig {
  return {
    ...defaultCoreConfig,
    ...input,
  };
}
