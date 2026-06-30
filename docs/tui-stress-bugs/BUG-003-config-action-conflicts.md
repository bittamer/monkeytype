# BUG-003: Config Action Combinations Silently Skip Requested Actions

Severity: Medium

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- pnpm `10.28.1`
- Command: `apps/tui/dist/cli.js`

## Steps To Reproduce

```sh
tmp="$(mktemp -d)"
cat > "$tmp/import.json" <<'JSON'
{"app":"monkeytype-tui","schemaVersion":1,"config":{"mode":"time","time":33,"theme":"9009"}}
JSON

node apps/tui/dist/cli.js \
  --config "$tmp/config.json" \
  --import-config "$tmp/import.json" \
  --export-config "$tmp/export.json" \
  --show-config
```

## Expected

Config actions should either all run in a documented order or reject conflicting requests.

## Actual

The CLI performed only the first matching config action and silently skipped later requested actions.

## Fix

Config actions are now mutually exclusive. `--no-config --import-config` is rejected like `--no-config --save-config`.

## Regression Coverage

`apps/tui/src/__tests__/spike.test.ts` covers config action conflicts, valid single config actions, and `--no-config --import-config`.

