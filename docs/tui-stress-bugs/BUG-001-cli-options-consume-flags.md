# BUG-001: CLI Options Consume Following Flags As Values

Severity: High

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- pnpm `10.28.1`
- Command: `apps/tui/dist/cli.js`

## Steps To Reproduce

```sh
node apps/tui/dist/cli.js --config --show-config
node apps/tui/dist/cli.js --export-config --show-config
node apps/tui/dist/cli.js --custom-text --self-test
```

## Expected

Missing string values before another known option should produce a concise CLI argument error and exit code `2`.

## Actual

The next flag was consumed as the option value. Examples included writing a config file named `--show-config` and treating `--self-test` as custom text.

## Fix

`parseTuiArgs` now rejects known option tokens when a string-valued option requires a value, while preserving explicit dash-leading non-option values such as `--custom-text "-dash words"`.

## Regression Coverage

`apps/tui/src/__tests__/spike.test.ts` covers flag-token rejection and dash-leading custom text.

