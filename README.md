# Monkeytype TUI

Local terminal Monkeytype for single-user typing tests.

## Requirements

- Node.js `>=24.11.0 <25`
- pnpm `10.28.1`
- UTF-8 terminal with ANSI escape support

Primary platforms:

- Linux x64
- macOS Apple Silicon
- macOS Intel, best effort
- Linux arm64, best effort
- Windows Terminal through WSL, best effort

## Install

After the npm package is published:

```sh
npm i -g @monkeytype/tui
monkeytype-tui
```

From a checkout:

```sh
pnpm install
pnpm build-tui
pnpm dev-tui
```

Useful commands:

```sh
pnpm test-tui
pnpm lint-tui
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

## Features

- Words, timed, quote, custom text, and zen typing modes
- Punctuation, numbers, difficulty, lazy mode, and funbox options
- Terminal themes loaded from local asset data
- Interactive dashboard, stats, history, tags, sessions, library, settings, and command palette
- Local history, personal bests, tags, XP, streaks, activity, weak spots, charts, and replays
- Custom text library and favorite quote pool
- Config import/export, result/history/stats export, and local-only result storage
- Packaged asset fallback for installed npm usage

Non-goals:

- Accounts
- Cloud sync
- Public leaderboards
- Web UI
- Ads or analytics
- Backend services or network-required runtime behavior

## Local Data

Config defaults:

- Linux: `${XDG_CONFIG_HOME:-~/.config}/monkeytype-tui/config.json`
- macOS: `~/Library/Preferences/monkeytype-tui/config.json`
- Windows: `%APPDATA%\monkeytype-tui\config.json`

Result data defaults:

- Linux: `${XDG_DATA_HOME:-~/.local/share}/monkeytype-tui`
- macOS: `~/Library/Application Support/monkeytype-tui`
- Windows: `%APPDATA%\monkeytype-tui`

Results are stored in `monkeytype-tui.sqlite` in that directory. SQLite may also
create `monkeytype-tui.sqlite-wal` and `monkeytype-tui.sqlite-shm`.

Overrides:

```sh
MONKEYTYPE_TUI_CONFIG=/path/to/config.json
MONKEYTYPE_TUI_DATA_DIR=/path/to/data-dir
MONKEYTYPE_TUI_ASSETS_DIR=/path/to/assets
```

`MONKEYTYPE_TUI_ASSETS_DIR` must contain `languages/`, `quotes/`, and
`themes.json`. Packaged installs use `dist/assets`; source runs fall back to
`packages/terminal-assets/assets`.

## Workspace

- `apps/tui`: CLI and interactive terminal UI
- `packages/typing-core`: typing engine and stats
- `packages/terminal-assets`: languages, quotes, and terminal themes
- `packages/local-user-data`: local result storage
- `packages/tsup-config`: shared package build config
- `packages/typescript-config`: shared TypeScript config

## Contributing

Start with [CONTRIBUTING.md](./docs/CONTRIBUTING.md).

Docs:

- [TUI_USER_GUIDE.md](./docs/TUI_USER_GUIDE.md)
- [LANGUAGES.md](./docs/LANGUAGES.md)
- [QUOTES.md](./docs/QUOTES.md)
- [THEMES.md](./docs/THEMES.md)

Before opening a PR, run the checks relevant to your change. For most changes:

```sh
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
```

## Security

Report security issues through [SECURITY.md](./docs/SECURITY.md).
