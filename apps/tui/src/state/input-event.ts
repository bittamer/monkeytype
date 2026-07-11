export type TerminalInputEvent =
  | { type: "insert"; text: string; now: number }
  | { type: "deleteBackward"; granularity: "char" | "word"; now: number }
  | { type: "move"; delta: number; now: number }
  | { type: "restart"; now: number }
  | { type: "openHelp"; now: number }
  | { type: "openSettings"; now: number }
  | { type: "openCommandPalette"; now: number }
  | { type: "submit"; now: number }
  | { type: "cancel"; now: number }
  | { type: "quit"; now: number }
  | { type: "noop"; now: number };
