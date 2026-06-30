# BUG-005: Invalid Custom Text Save Inputs Print Raw Stack Traces

Severity: Medium

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- pnpm `10.28.1`
- Command: `apps/tui/src/cli.ts` or built CLI

## Steps To Reproduce

```sh
MONKEYTYPE_TUI_DATA_DIR=/tmp/mt-data \
  pnpm exec tsx apps/tui/src/cli.ts --no-config --save-custom-text edge-empty --custom-text ""

MONKEYTYPE_TUI_DATA_DIR=/tmp/mt-data \
  pnpm exec tsx apps/tui/src/cli.ts --no-config --save-custom-text "" --custom-text "abc def"
```

## Expected

The CLI should print concise validation errors and exit with a controlled nonzero code, without stack traces.

## Actual

Validation errors from `@monkeytype/local-user-data` escaped as raw stack traces with internal bundled source locations.

## Fix

The CLI custom text save path now validates empty name and empty text before calling the store, returning `CliArgumentError` messages.

## Regression Coverage

`apps/tui/src/__tests__/spike.test.ts` covers empty name/text errors and asserts no stack trace text is emitted.

