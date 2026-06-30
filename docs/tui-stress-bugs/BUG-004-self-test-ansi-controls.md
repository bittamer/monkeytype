# BUG-004: Non-Interactive Self-Test Emits ANSI Screen Controls

Severity: Low

Status: Fixed

## Environment

- macOS arm64
- Node `v24.17.0`
- pnpm `10.28.1`
- Probe env: `TERM=dumb NO_COLOR=1`

## Steps To Reproduce

```sh
TERM=dumb NO_COLOR=1 \
  node apps/tui/dist/cli.js --no-config --self-test --words 5 --color-mode none \
  > /tmp/monkeytype-dumb.out

LC_ALL=C sed -n '1,8l' /tmp/monkeytype-dumb.out
LC_ALL=C tr -cd '\033' < /tmp/monkeytype-dumb.out | wc -c
```

## Expected

Self-test output redirected to a non-TTY with color disabled should be plain text with no ANSI screen controls.

## Actual

Output contained clear-screen and reset escapes such as `\033[2J\033[H` and `\033[0m`.

## Fix

Render options now support disabling screen controls. Non-interactive self-test disables screen controls when stdout is not a TTY.

## Regression Coverage

`apps/tui/src/__tests__/spike.test.ts` asserts non-TTY self-test output contains no escape sequences.

