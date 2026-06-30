# BUG-006: Text-Entry Backspace Corrupts Multi-Code-Unit Graphemes

Severity: Medium

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- TUI state text-entry surfaces

## Steps To Reproduce

1. Open command palette, history filter, tag editor, or custom text input.
2. Type an emoji such as `😀` or a combining sequence such as `e\u0301`.
3. Press backspace once.

## Expected

Backspace should delete exactly one user-perceived character.

## Actual

Text-entry state used `slice(0, -1)`, which leaves a lone surrogate for emoji and removes only the combining mark from combining sequences.

## Fix

Text-entry surfaces now delete the final grapheme using the shared `graphemes` helper.

## Regression Coverage

`apps/tui/src/__tests__/app-state.test.ts` covers grapheme backspace in command palette, history filter, and tag input.

