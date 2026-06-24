# Monkeytype TUI

Terminal-only Monkeytype for local, single-user typing tests.

## Install

Requires Node.js `>=24.11.0 <25`.

```sh
npm i -g @monkeytype/tui
monkeytype-tui
```

Until the first npm publish, run from a checkout:

```sh
npm run build-tui
node apps/tui/dist/cli.js --help
```

Useful commands:

```sh
monkeytype-tui --help
monkeytype-tui --version
monkeytype-tui --time 30
monkeytype-tui --words 25 --language english_1k
monkeytype-tui --mode quote --quote-length short
monkeytype-tui --history
monkeytype-tui --show-config
monkeytype-tui --export-config config.json
```

The interactive TUI opens to a main menu. Press `enter` or `t` to start a
typing test, `s` for stats, `F1` for help, `F2` for settings, and `Ctrl-K` for
the command palette. From a result, `c` continues with new content and
`enter`/`tab` redoes the same content.

## Scope

The TUI is local-only. It does not use accounts, Firebase, the backend API,
leaderboards, ads, analytics, or a browser. Results, personal bests, tags, XP,
streaks, activity, replays, favorite quotes, custom texts, and config stay on
the local machine.

Primary platforms:

- macOS Apple Silicon
- macOS Intel, best effort
- Linux x64
- Linux arm64, best effort
- Windows Terminal through WSL, best effort

The terminal should support UTF-8 and ANSI escapes. Truecolor is preferred, but
`--color-mode 256` and `--color-mode none` are supported.

Known limitations:

- IME composition preview and terminal bidi rendering are terminal-dependent.
- `--color-mode none` disables color escapes, but full-screen rendering still
  uses basic terminal control escapes.
- Very fast pasted tests are marked too short for saved PB/XP purposes.

## Data

Config defaults:

- Linux: `${XDG_CONFIG_HOME:-~/.config}/monkeytype-tui/config.json`
- macOS: `~/Library/Preferences/monkeytype-tui/config.json`
- Windows: `%APPDATA%\monkeytype-tui\config.json`

Result data defaults:

- Linux: `${XDG_DATA_HOME:-~/.local/share}/monkeytype-tui`
- macOS: `~/Library/Application Support/monkeytype-tui`
- Windows: `%APPDATA%\monkeytype-tui`

Overrides:

- `MONKEYTYPE_TUI_CONFIG=/path/to/config.json`
- `MONKEYTYPE_TUI_DATA_DIR=/path/to/data-dir`
- `MONKEYTYPE_TUI_ASSETS_DIR=/path/to/packaged-assets`

## Maintainer Release

First release target is npm. Homebrew follows after the npm package settles.

Before publishing:

```sh
npm run check-tui
npm run smoke-tui
npm run smoke-tui-package
npm run release-tui-dry
```

`smoke-tui-package` packs the npm tarball, installs it into a temporary global
prefix, then runs installed `monkeytype-tui` from outside the repo to verify the
bin, assets, config, quote loading, and npm publish dry-run metadata.
