# TUI CLI Local Path Errors Leak Stack Traces

## Summary

Several noninteractive TUI commands print raw Node.js stack traces when local
config, data, or export paths are invalid.

## Impact

Users get implementation stack traces instead of actionable CLI errors. This
affects common recovery/debug commands such as `--history`, `--export-stats`,
`--save-config`, and `--export-config`.

## Reproduction

From the repo root after `pnpm build-tui`:

```sh
tmp="$(mktemp -d)"
touch "$tmp/not-dir"
MONKEYTYPE_TUI_DATA_DIR="$tmp/not-dir" node apps/tui/dist/cli.js --history
```

Observed before fix:

```text
Error: EEXIST: file already exists, mkdir '.../not-dir'
    at async mkdir ...
    ...
Node.js v24.17.0
```

Additional repros:

```sh
tmp="$(mktemp -d)"
touch "$tmp/not-dir"
node apps/tui/dist/cli.js --config "$tmp/not-dir/config.json" --save-config
```

```sh
tmp="$(mktemp -d)"
node apps/tui/dist/cli.js --export-stats --export-output "$tmp"
```

## Expected

The CLI should exit nonzero and print a concise user-facing error, for example:

```text
Could not open local data store: EEXIST: file already exists, mkdir '.../not-dir'
```

No stack trace should be printed for expected filesystem/path failures.

## Root Cause

`runSpikeTui` only converted `CliArgumentError` into clean CLI output. Known
filesystem errors from config loading/saving, data store opening, and CLI export
writing were allowed to propagate as uncaught exceptions.

## Fix

Wrap local config/data/export filesystem boundaries and convert failures into
`CliRuntimeError` with exit code `1`. Preserve existing behavior for unexpected
interactive/internal failures.
