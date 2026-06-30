# Monkeytype TUI User Guide

Monkeytype TUI is a local-only terminal typing app for a single user. It runs on Node.js, stores config and results on your machine, and does not require accounts, cloud sync, backend services, analytics, or runtime network access.

## Install And Run

Install from npm after publish:

```sh
npm i -g @monkeytype/tui
monkeytype-tui
```

Run from a checkout:

```sh
pnpm install
pnpm build-tui
pnpm dev-tui
```

Run the built CLI directly:

```sh
node apps/tui/dist/cli.js
```

Pass arguments through the package dev script:

```sh
pnpm --filter @monkeytype/tui dev --help
pnpm --filter @monkeytype/tui dev --no-config --self-test
```

The interactive app needs a TTY. Use `--self-test`, `--history`, export commands, or other noninteractive actions in scripts/CI.

Useful checks:

```sh
pnpm test-tui
pnpm lint-tui
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
pnpm vitest run path/to/test.ts
```

## Starting Tests

Running `monkeytype-tui` opens the interactive dashboard and stays open until you quit.

Common test options:

```sh
monkeytype-tui --words 25 --language english_1k
monkeytype-tui --time 30
monkeytype-tui --quote-length short
monkeytype-tui --quote-id 12
monkeytype-tui --mode custom --custom-text "one two"
monkeytype-tui --custom-text-file text.txt
monkeytype-tui --mode zen
monkeytype-tui --punctuation --numbers
monkeytype-tui --funbox capitals,rot13
```

After a result:

- `c`: continue with the same options and different content.
- `enter` or `tab`: redo the same content.
- `s`: stats.
- `h`: history.
- `#`: edit tags for the saved result.
- `p`: practice missed words.
- `e`: export the saved result JSON.
- `v`: replay saved input events.
- `q` or `Ctrl-C`: quit.

## Stats

Open stats with `s` from the dashboard or result screen.

Stats include:

- All-time totals and averages.
- Personal bests.
- WPM history with raw and moving-average chart modes.
- WPM distribution.
- Accuracy and consistency summaries.
- Weak words.
- Activity calendar.
- Mode/language/tag comparisons.

Keys:

- `1-7`: jump between stats tabs.
- `h/l`: move between tabs.
- `a`: cycle chart mode.
- `e`: export stats summary JSON.
- `c`: continue test.
- `t`: start test.
- `q`: quit.

## Tags

Tags are local labels attached to saved results.

Open tags with `#`.

Keys:

- `j/k`: move.
- `enter`: open history filtered to the selected tag.
- `r`: rename selected tag.
- `d`: delete selected tag.
- `n`: edit default tags applied to new saved results.
- `q`: quit.

CLI examples:

```sh
monkeytype-tui --result-tag daily,practice
monkeytype-tui --history --tag daily --tag practice
monkeytype-tui --history --tag daily,practice
monkeytype-tui --history --tag '["space tag","needs,escape"]'
```

Repeated `--tag` and comma-separated `--tag` values both work. Use JSON array syntax for tags containing spaces or commas. History/export filters require every requested tag. Deleting a tag removes that label from results; it does not delete the results.

## History

Open history with `h`.

Keys:

- `j/k`: move.
- `enter`: open result detail.
- `/`: edit filter.
- `x`: clear filter.
- `d`: delete selected result.
- `e`: export selected result JSON.
- `o`: export filtered history JSON.
- `c`: export filtered history CSV.
- `v`: replay from result detail.
- `q`: quit.

CLI examples:

```sh
monkeytype-tui --history --mode words --language english
monkeytype-tui --history --pb-only --min-wpm 80 --history-limit 50
monkeytype-tui --result RESULT_ID
monkeytype-tui --replay RESULT_ID
```

History filter text supports tokens such as:

```text
mode:words lang:english language:english tag:daily #warmup min:70 max:110 acc:95 from:2026-06-01 to:2026-06-30 pb:true sort:wpmDesc tag:"space tag"
```

Useful aliases include `minwpm`/`maxwpm` and `minacc`/`maxacc`. Sort values include `newest`, `oldest`, `wpmDesc`, `wpmAsc`, `accuracyDesc`, and `durationDesc`.

## Sessions

Sessions group practice results locally.

Open sessions with `p`.

Only one session can be active at a time. Saved results completed while a session is active are attached to that session.

Keys:

- `n`: start a fixed 10-test session.
- `f`: start a free session.
- `enter` or `c`: continue the active session.
- `x`: end active session.
- `q`: quit.

## Library

The library manages saved custom texts and favorite quotes.

Open it with `l`.

Custom text keys:

- `j/k`: move.
- `enter`: start selected custom text test.
- `n`: create custom text.
- `e`: edit selected custom text.
- `d`: delete selected custom text.
- `tab`: switch to quotes.
- `q`: quit.

Favorite quote keys:

- `j/k`: move.
- `enter`: start selected quote test.
- `t`: start favorite-quote pool.
- `d`: remove favorite.
- `f`: favorite/unfavorite current quote when available.
- `tab`: switch to custom texts.
- `q`: quit.

CLI examples:

```sh
monkeytype-tui --save-custom-text warmup --custom-text "one two"
monkeytype-tui --list-custom-texts
monkeytype-tui --delete-custom-text warmup
monkeytype-tui --favorite-quote 12
monkeytype-tui --unfavorite-quote 12
monkeytype-tui --favorite-quotes
```

## Export

Exports are local files. CLI export paths default to the current working directory. Interactive exports are written under the local data directory's `exports/` folder.

```sh
monkeytype-tui --export-result RESULT_ID --export-output result.json
monkeytype-tui --export-history --export-format json --export-output history.json
monkeytype-tui --export-history --export-format csv --export-output history.csv
monkeytype-tui --export-stats --export-output stats.json
```

History export accepts the same filter flags as history listing, such as `--mode`, `--language`, `--tag`, `--pb-only`, and `--min-wpm`.

Interactive export filenames:

- Filtered history: `exports/history-*.json` or `exports/history-*.csv`.
- Selected result: `exports/result-RESULT_ID.json`.
- Stats summary: `exports/stats-*.json`.

## Config And Data Paths

Config defaults:

- Linux: `${XDG_CONFIG_HOME:-~/.config}/monkeytype-tui/config.json`
- macOS: `~/Library/Preferences/monkeytype-tui/config.json`
- Windows: `%APPDATA%\monkeytype-tui\config.json`

Result data defaults:

- Linux: `${XDG_DATA_HOME:-~/.local/share}/monkeytype-tui`
- macOS: `~/Library/Application Support/monkeytype-tui`
- Windows: `%APPDATA%\monkeytype-tui`

Results are stored in `monkeytype-tui.sqlite`. SQLite may also create `monkeytype-tui.sqlite-wal` and `monkeytype-tui.sqlite-shm`.

Overrides:

```sh
MONKEYTYPE_TUI_CONFIG=/path/to/config.json
MONKEYTYPE_TUI_DATA_DIR=/path/to/data-dir
MONKEYTYPE_TUI_ASSETS_DIR=/path/to/assets
```

Config commands:

```sh
monkeytype-tui --show-config
monkeytype-tui --export-config config.json
monkeytype-tui --import-config config.json
monkeytype-tui --save-config
```

## Keyboard Shortcuts

Global:

- `Ctrl-C`: quit immediately.
- `Esc`: back/cancel; quits typing, dashboard, and result screens.
- `q`: quit from non-text screens.
- `F1`: help.
- `Ctrl-K`: command palette.

Dashboard:

- `enter` or `t`: start test.
- `s`: stats.
- `h`: history.
- `#`: tags.
- `l`: library.
- `p`: sessions.
- `g` or `F2`: settings.
- `?`: help.

Result and detail screens:

- `m`: dashboard/menu when shown in the footer.

Typing:

- Text keys: type.
- `backspace`: delete character.
- `Ctrl-W`: delete word.
- `enter`: finish.
- `Ctrl-R` or `tab`: restart.

Settings:

- `1-5`: tabs.
- `j/k`: move.
- `h/l`: change tabs.
- `enter` or `space`: edit selected setting.
- `+/-`: adjust numeric setting.

Command palette:

- Type to filter commands.
- `j/k`: move before typing a query.
- `up/down` or `Ctrl-N/Ctrl-P`: move after filtering.
- `backspace`: edit query.
- `enter`: run selected command.
- `Esc`: close.
