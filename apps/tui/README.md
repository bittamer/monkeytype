# Monkeytype TUI Package

CLI package for the local Monkeytype terminal app.

## Usage

```sh
monkeytype-tui
monkeytype-tui --help
monkeytype-tui --version
monkeytype-tui --time 30
monkeytype-tui --words 25 --language english_1k
monkeytype-tui --mode quote --quote-length short
monkeytype-tui --mode custom --custom-text "one two"
monkeytype-tui --mode zen
monkeytype-tui --funbox capitals,rot13
monkeytype-tui --theme serika_dark --color-mode truecolor
monkeytype-tui --history
monkeytype-tui --history --tag daily,practice --pb-only --min-wpm 80
monkeytype-tui --export-history --export-format csv --export-output history.csv
monkeytype-tui --activity
monkeytype-tui --xp
monkeytype-tui --weak-spots
monkeytype-tui --replay RESULT_ID
monkeytype-tui --result RESULT_ID
monkeytype-tui --export-result RESULT_ID --export-output result.json
monkeytype-tui --export-stats --export-output stats.json
monkeytype-tui --result-tag daily,practice
monkeytype-tui --config config.json
monkeytype-tui --no-config
monkeytype-tui --save-config
monkeytype-tui --show-config
monkeytype-tui --export-config config.json
monkeytype-tui --import-config config.json
monkeytype-tui --custom-text-file text.txt
monkeytype-tui --save-custom-text warmup --custom-text "one two"
monkeytype-tui --list-custom-texts
monkeytype-tui --favorite-quotes
monkeytype-tui --favorite-quote 12
monkeytype-tui --unfavorite-quote 12
monkeytype-tui --practice-missed RESULT_ID
monkeytype-tui --self-test
```

`--result-tag` accepts comma-separated tags when saving a result.
`--history --tag` accepts the same comma-separated form and matches results
that have every requested tag. Use JSON array syntax for tags containing spaces
or commas, for example `--tag '["space tag","needs,escape"]'`.

`--save-config` writes config and exits cleanly in noninteractive shells. Combine
it with `--show-config` to both save and print the resolved config.

Install after publish:

```sh
npm i -g @monkeytype/tui
```

Run from this repo:

```sh
pnpm build-tui
node apps/tui/dist/cli.js --help
pnpm --filter @monkeytype/tui dev --help
pnpm --filter @monkeytype/tui dev --no-config --self-test
```

The interactive app needs a TTY. Use `--self-test`, `--history`, export commands,
or other noninteractive actions in scripts/CI.

## Interactive UI

The app opens to the main menu.

Full usage guide:
<https://github.com/monkeytypegame/monkeytype/blob/master/docs/TUI_USER_GUIDE.md>.

Common keys:

- `enter` or `t`: start test
- `s`: stats
- `g` or `F2`: settings
- `h`: history
- `#`: tags
- `l`: library
- `p`: sessions
- `F1`: help; dashboard also accepts `?`
- `Ctrl-K`: command palette
- `m`: main menu from result/detail screens
- `c`: continue from result
- `enter` or `tab`: redo from result
- `q`: quit from non-text screens
- `esc`: back/cancel; quits typing/dashboard/result
- `Ctrl-C`: quit immediately

Settings keys:

- `w`, `t`, `o`: words, time, quote modes
- `p`: punctuation
- `n`: numbers
- `+` and `-`: adjust current test length

Supported modes:

- words
- time
- quote
- custom text
- zen

Data screens:

- Stats dashboard with trends, distributions, weak words, activity, and comparisons
- History filters, result detail, delete, export, and replay
- Tag management and default tags
- Sessions for focused practice groups
- Custom text and favorite quote library

## Scope

The package is local-only. It has no accounts, cloud sync, public leaderboards,
ads, analytics, web UI, or runtime network requirement.

It stores config and result data on the local machine.

## Data Paths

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

- `MONKEYTYPE_TUI_CONFIG=/path/to/config.json`
- `MONKEYTYPE_TUI_DATA_DIR=/path/to/data-dir`
- `MONKEYTYPE_TUI_ASSETS_DIR=/path/to/assets`

## Assets

Packaged installs load assets from `dist/assets`.

Source runs fall back to `packages/terminal-assets/assets`.

Asset layout:

- `languages/*.json`
- `quotes/*.json`
- `themes.json`

`MONKEYTYPE_TUI_ASSETS_DIR` must point at a directory with that layout.

## Release

Before publishing:

```sh
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
pnpm release-tui-dry
```

Publish:

```sh
pnpm release-tui
```

`smoke-tui-package` packs the npm tarball, installs it into a temporary global
prefix, runs the installed command from outside the repo, verifies packaged
asset loading, and runs `npm publish --dry-run`.
