# BUG-002: CLI Action Flags Silently Ignore Conflicting Actions

Severity: Medium

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- pnpm `10.28.1`
- Command: `apps/tui/dist/cli.js`

## Steps To Reproduce

```sh
MONKEYTYPE_TUI_DATA_DIR=/tmp/mt-data node apps/tui/dist/cli.js --activity --xp
MONKEYTYPE_TUI_DATA_DIR=/tmp/mt-data node apps/tui/dist/cli.js --result missing-id --history
MONKEYTYPE_TUI_DATA_DIR=/tmp/mt-data node apps/tui/dist/cli.js --export-history --history
```

## Expected

Stored-result view actions and data export actions should reject conflicting action flags with a concise CLI argument error.

## Actual

The CLI selected the first action in implementation order and silently ignored the rest. `--export-history --history` also succeeded despite help text saying data exports cannot be combined with other action commands.

## Fix

`parseTuiArgs` now validates stored-result action exclusivity and treats explicit `--history`/`--history-limit` as actions. History filters such as `--tag`, `--pb-only`, `--min-wpm`, `--mode`, and `--language` remain valid with history/export flows.

## Regression Coverage

`apps/tui/src/__tests__/spike.test.ts` covers conflicting result actions, export/action conflicts, and valid history/export filters.

