import type { Key } from "node:readline";
import { defaultTuiConfig, type TuiKeybindings } from "../config.js";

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

export function normalizeKeypress(
  sequence: string | undefined,
  key: Key,
  now: number,
  keybindings: TuiKeybindings = defaultTuiConfig.keybindings,
): TerminalInputEvent {
  if (key.ctrl === true && key.name === "c") return { type: "quit", now };
  if (key.name === "escape") return { type: "cancel", now };
  if (matchesBinding(sequence, key, keybindings.help)) {
    return { type: "openHelp", now };
  }
  if (matchesBinding(sequence, key, keybindings.settings)) {
    return { type: "openSettings", now };
  }
  if (matchesBinding(sequence, key, keybindings.commandPalette)) {
    return { type: "openCommandPalette", now };
  }
  if (key.ctrl === true && key.name === "r") return { type: "restart", now };
  if (key.ctrl === true && key.name === "w") {
    return { type: "deleteBackward", granularity: "word", now };
  }
  if (key.ctrl === true && key.name === "n") {
    return { type: "move", delta: 1, now };
  }
  if (key.ctrl === true && key.name === "p") {
    return { type: "move", delta: -1, now };
  }
  if (key.ctrl === true && key.name === "j") {
    return { type: "insert", text: "\n", now };
  }
  if (key.name === "tab") return { type: "restart", now };
  if (key.name === "backspace") {
    return { type: "deleteBackward", granularity: "char", now };
  }
  if (key.name === "up") return { type: "move", delta: -1, now };
  if (key.name === "down") return { type: "move", delta: 1, now };
  if (key.name === "return" || key.name === "enter") {
    return { type: "submit", now };
  }
  if (sequence !== undefined && isPrintable(sequence)) {
    return { type: "insert", text: sequence, now };
  }
  return { type: "noop", now };
}

function matchesBinding(
  sequence: string | undefined,
  key: Key,
  binding: string,
): boolean {
  const normalized = binding.toLowerCase();
  if (normalized.startsWith("ctrl+")) {
    return key.ctrl === true && key.name === normalized.slice("ctrl+".length);
  }
  if (/^f(?:[1-9]|1[0-2])$/u.test(normalized)) {
    return key.name === normalized;
  }
  return sequence === normalized;
}

function isPrintable(value: string): boolean {
  if (value.length === 0) return false;
  return Array.from(value).every((char) => {
    const codePoint = char.codePointAt(0);
    return codePoint !== undefined && codePoint > 0x1f && codePoint !== 0x7f;
  });
}
