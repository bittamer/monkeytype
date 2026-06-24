# Monkeytype TUI Port Plan

## Goal

Create a terminal user interface version of Monkeytype that runs well on Linux and macOS, including Apple Silicon, while focusing only on single-user functionality.

The TUI should preserve the core typing-test experience: configurable tests, accurate timing/statistics, local history, personal bests, settings, themes, and practice workflows. It should not attempt to reproduce multiplayer, cloud, account, admin, advertising, or public leaderboard features.

## Non-Goals

Do not port:

- Firebase accounts, sign-in, sign-up, email verification, password reset, Google sign-in.
- Backend API, MongoDB, Redis, BullMQ, cron jobs, admin tools, webhooks.
- Friends, profiles, public leaderboards, daily public leaderboards, weekly XP leaderboards.
- Ads, captcha, analytics, Sentry, service worker, browser cache behavior.
- Discord integration, auto roles, premium checks, inbox rewards from server jobs.
- Browser-only UI features such as screenshots, PWA install, OpenGraph metadata, HTML modals.

Do not require:

- Network access after install.
- A local backend.
- A browser.
- Docker.

## Target Platforms

Primary:

- macOS Apple Silicon.
- macOS Intel, best effort.
- Linux x64.
- Linux arm64, best effort.

Terminal assumptions:

- UTF-8 locale.
- ANSI escape support.
- 256-color support minimum.
- Truecolor support preferred.
- Interactive TTY available.

Supported terminals should include:

- Apple Terminal.
- iTerm2.
- Alacritty.
- Kitty.
- WezTerm.
- GNOME Terminal.
- Konsole.
- Windows Terminal through WSL, best effort only.

## High-Level Strategy

Build a new TUI app in the monorepo and progressively extract browser-independent logic from the frontend.

Recommended shape:

```text
apps/tui
packages/typing-core
packages/terminal-assets
packages/local-user-data
```

Alternative if the repo prefers `packages/*` only:

```text
packages/tui
packages/typing-core
packages/terminal-assets
packages/local-user-data
```

The most important architectural rule: the typing engine must not depend on DOM, SolidJS, browser events, CSS, localStorage, Firebase, or the backend API. It should be a pure state machine plus a small event interface.

## Recommended Technology

Use TypeScript and Node.js.

Reasons:

- The repo already uses TypeScript, pnpm, turbo, Vitest, Zod, and shared workspace packages.
- Existing schemas and utility code can be reused.
- Asset files are already JSON/text and easy to load from Node.
- Node supports macOS Apple Silicon and Linux cleanly.

Runtime:

- Node `24.11.0`, matching current repo CI and `.nvmrc`.

Package manager:

- pnpm `10.28.1`.

TUI rendering options:

1. Ink
   - Pros: component model, testable rendering, good TypeScript support.
   - Cons: React runtime, may feel different from current Solid code.

2. Terminal Kit
   - Pros: mature terminal primitives, keyboard input, colors, layouts.
   - Cons: more imperative UI.

3. Blessed
   - Pros: established full-screen terminal UI.
   - Cons: older ecosystem and less pleasant TypeScript story.

Recommendation:

- Use Ink if team is comfortable adding React only for TUI.
- Use Terminal Kit if avoiding React is more important.

This plan assumes Ink for structure, but keeps the core independent enough that renderer choice can change later.

Storage options:

1. SQLite with `better-sqlite3`.
   - Pros: durable, queryable history, easy filters and migrations.
   - Cons: native dependency.

2. JSON files.
   - Pros: simple, portable, no native dependency.
   - Cons: harder migrations, slower history queries, more corruption handling.

Recommendation:

- Start with SQLite for results/history and JSON for config.
- If native binaries become a packaging issue, switch to JSONL results plus periodic compacting.

## Feature Scope

### Must Have

Test modes:

- time
- words
- quote
- custom
- zen

Typing options:

- language selection
- punctuation
- numbers
- difficulty
- blind mode
- stop on error: off, word, letter
- quick restart
- repeat test
- repeated pace, where useful

Results:

- WPM
- raw WPM
- accuracy
- consistency
- key consistency
- char stats
- test duration
- AFK duration if supported
- restart count
- incomplete test tracking
- chart data in terminal-friendly form
- personal best detection

Local user features:

- local config
- local results history
- personal bests
- tags
- custom texts
- favorite quotes
- streaks
- XP
- daily test activity
- import/export local data

Terminal UI:

- full-screen test screen
- result screen
- settings screen
- history screen
- command palette
- help/shortcut screen
- first-run setup

### Should Have

- themes mapped to terminal colors
- quote rating/favorites locally
- practice missed words
- practice slow words/weak spots
- basic replay display
- local search/filter for history
- terminal-friendly charts/sparklines
- configurable keybindings
- custom theme editor
- layout emulation for visible key hints

### Could Have

- sounds through terminal bell or optional external command.
- visual keymap.
- export result as text.
- shareable result text copied to clipboard.
- import web Monkeytype config JSON.
- import browser-exported result history if available.

### Explicitly Reduced

IME and composition:

- Web Monkeytype has browser composition events.
- Terminal input cannot fully match browser composition behavior.
- TUI should support committed Unicode input, but composition preview should be documented as unsupported or terminal-dependent.

RTL and joining scripts:

- Existing web behavior can be partially supported.
- Terminal bidi rendering varies.
- MVP should support storing and comparing RTL text correctly, but visual layout may be best effort.

Visual polish:

- No animated DOM caret.
- No browser charts.
- No CSS-driven layouts.
- No ad/focus-mode layout changes.

## Existing Code To Reuse

High-value reusable code:

- `packages/schemas`
- `packages/util`
- `packages/funbox`
- `frontend/static/languages`
- `frontend/static/quotes`
- `frontend/static/themes`
- `frontend/static/layouts`

Code to extract carefully:

- `frontend/src/ts/test/events/*`
- `frontend/src/ts/test/words-generator.ts`
- `frontend/src/ts/test/wordset.ts`
- `frontend/src/ts/input/helpers/*`
- `frontend/src/ts/test/result.ts` stats-related pieces only
- `frontend/src/ts/utils/generate.ts`
- `frontend/src/ts/utils/strings.ts`
- `frontend/src/ts/utils/numbers.ts`
- `frontend/src/ts/utils/date-and-time.ts`
- `frontend/src/ts/utils/typing-speed-units.ts`
- `frontend/src/ts/config/*` migration and metadata parts

Code not to reuse directly:

- DOM wrappers from `frontend/src/ts/utils/dom.ts`
- Solid stores/components
- Firebase/auth modules
- `Ape` API client
- ad controllers
- browser route/page controllers
- modal/popup code
- localStorage-specific code without adapter

## Proposed Package Layout

```text
packages/typing-core
  src/
    config/
      defaults.ts
      migrations.ts
      schema.ts
    events/
      event-log.ts
      stats.ts
      types.ts
    input/
      delete.ts
      insert.ts
      validation.ts
      word-navigation.ts
    test/
      engine.ts
      generator.ts
      result.ts
      state.ts
      wordset.ts
    funbox/
      adapter.ts
    index.ts
  __tests__/

packages/terminal-assets
  src/
    languages.ts
    quotes.ts
    themes.ts
    layouts.ts
    paths.ts
    validation.ts
    index.ts

packages/local-user-data
  src/
    paths.ts
    migrations.ts
    config-store.ts
    result-store.ts
    pb-store.ts
    custom-text-store.ts
    activity-store.ts
    import-export.ts
    index.ts

apps/tui
  src/
    cli.ts
    app.tsx
    screens/
      test.tsx
      result.tsx
      settings.tsx
      history.tsx
      command-palette.tsx
      help.tsx
      first-run.tsx
    components/
      word-line.tsx
      status-bar.tsx
      result-stats.tsx
      chart.tsx
      menu.tsx
      modal.tsx
    input/
      keymap.ts
      terminal-input.ts
    theme/
      ansi-theme.ts
      terminal-capabilities.ts
    state/
      app-store.ts
      settings-store.ts
    index.ts
  __tests__/
```

## Core Engine Design

The core should expose a stateful engine object with pure methods.

Example interface:

```ts
type TypingEngine = {
  getState(): EngineState;
  start(now: number): EngineEvent[];
  insertText(input: string, now: number): Promise<EngineEvent[]>;
  deleteBackward(now: number): EngineEvent[];
  restart(options: RestartOptions, now: number): Promise<EngineEvent[]>;
  finish(now: number): EngineEvent[];
};
```

The TUI calls the engine. The engine returns events. The TUI renders based on state and events.

Important event examples:

- `testStarted`
- `wordChanged`
- `inputAccepted`
- `inputRejected`
- `wordCommitted`
- `wordAdded`
- `testFinished`
- `testFailed`
- `configChanged`
- `resultBuilt`

The core must own:

- active word index
- generated word list
- current input
- event log
- timer boundaries
- restart count
- repeated test state
- invalid/test-failed flags

The TUI must own:

- terminal dimensions
- cursor visibility
- keyboard shortcuts
- active screen
- rendering preferences
- persisted settings interaction

## Input Model

Web Monkeytype uses `beforeinput`, `input`, `keydown`, `keyup`, and composition events. Terminal input is different.

Build a normalized input layer:

```ts
type TerminalInputEvent =
  | { type: "insert"; text: string; now: number }
  | { type: "deleteBackward"; granularity: "char" | "word"; now: number }
  | { type: "submit"; now: number }
  | { type: "restart"; now: number }
  | { type: "command"; command: string; now: number };
```

Terminal key handling:

- printable text becomes `insert`
- backspace becomes `deleteBackward char`
- option-backspace or ctrl-w becomes `deleteBackward word`, terminal permitting
- enter becomes newline in zen/custom where appropriate, or finish/command
- tab/escape/ctrl-r can trigger restart depending config
- ctrl-c exits with confirmation if a test is active

Keep key timing:

- record keypress timestamp on every input event
- record key duration only if keyup can be captured
- terminal raw mode usually does not expose keyup
- set `keyDuration` to unsupported or omit from TUI-specific local result
- preserve schema compatibility through a TUI result schema, not by faking browser data

Decision:

- Do not submit TUI results to the web backend.
- Therefore TUI local results can use a local schema derived from `CompletedEvent`, with terminal-specific fields.

## Unicode Handling

Use explicit Unicode handling from the start.

Required libraries or helpers:

- `wcwidth` or equivalent for terminal cell width.
- grapheme segmentation through `Intl.Segmenter`, with fallback library if needed.
- Unicode normalization before visual-equivalence checks.

Rules:

- Store strings as Unicode strings.
- Compare by grapheme cluster where necessary.
- Render by display cell width, not JS string length.
- Treat combining marks as part of prior grapheme.
- Avoid splitting ANSI escape codes when wrapping colored text.

MVP acceptance:

- English and common Latin languages render correctly.
- CJK words align acceptably.
- Combining accents do not break comparison.
- Emoji can be ignored or rendered best effort.
- RTL is documented as limited until explicitly tested.

## Word Generation

Port `words-generator` behavior into core.

Support:

- normal language word lists
- punctuation
- numbers
- quote mode
- custom mode
- zen mode
- polyglot if feasible
- repeat same wordset
- practice missed words
- British English replacement

Keep random behavior deterministic per test where possible:

- Use injected RNG.
- Allow replay/repeat by preserving seed and generated sections.
- Do not rely on global `Math.random`.

Proposed API:

```ts
type WordGenerator = {
  generateInitial(config: CoreConfig): Promise<GeneratedWords>;
  getNextWord(context: NextWordContext): Promise<GeneratedWord>;
};
```

## Results And Stats

Preserve existing result math as much as possible.

Core output:

- WPM
- raw WPM
- char stats
- char total
- accuracy
- consistency
- WPM consistency
- key consistency if data available
- chart data
- test duration
- start-to-first-key
- last-key-to-end
- AFK duration
- restart count
- incomplete tests
- tags
- mode/mode2
- punctuation/numbers
- language
- difficulty
- funbox
- blind mode
- lazy mode
- stop-on-letter

Terminal-local additions:

- terminal app version
- terminal type from `TERM`
- terminal columns/rows at test start
- input timing capability: keydown-only or keydown-keyup
- storage schema version

Chart rendering:

- Use compact sparkline for WPM.
- Use error marks below sparkline.
- Show min/max/avg labels.
- Support full result details in a scrollable panel.

## Local Data Model

Use app data directory:

Linux:

```text
${XDG_DATA_HOME:-~/.local/share}/monkeytype-tui
${XDG_CONFIG_HOME:-~/.config}/monkeytype-tui
${XDG_CACHE_HOME:-~/.cache}/monkeytype-tui
```

macOS:

```text
~/Library/Application Support/monkeytype-tui
~/Library/Preferences/monkeytype-tui
~/Library/Caches/monkeytype-tui
```

Files:

```text
config.json
monkeytype-tui.sqlite
custom-texts.json
themes.json
exports/
logs/
```

SQLite tables:

```sql
results
personal_bests
tags
result_tags
activity_days
streak_state
xp_events
favorite_quotes
schema_migrations
```

Results fields:

- id
- created_at
- mode
- mode2
- language
- wpm
- raw_wpm
- accuracy
- consistency
- key_consistency
- test_duration
- afk_duration
- char_correct
- char_incorrect
- char_extra
- char_missed
- punctuation
- numbers
- difficulty
- blind_mode
- lazy_mode
- funbox_json
- chart_data_json
- event_log_json, optional and capped
- is_pb
- invalid_reason, nullable
- bailed_out

PB key:

```text
mode + mode2 + language + punctuation + numbers + difficulty + lazyMode + funbox set
```

This mirrors web PB behavior but only locally.

## Config System

Build a TUI config schema from the existing Monkeytype config schema.

Keep:

- mode
- time
- words
- quote length
- language
- punctuation
- numbers
- difficulty
- stop-on-error
- blind mode
- lazy mode
- funbox
- theme
- custom theme
- quick restart
- pace caret equivalent
- typing speed unit
- show live WPM/accuracy/burst
- result saving

Add TUI-specific:

- renderer
- color mode: auto, no-color, 256, truecolor
- input mode: raw, line fallback
- show status bar
- show command hints
- compact mode
- max visible words
- result chart style
- confirm quit during active test
- keybindings
- storage path override

Import:

- Accept existing Monkeytype config JSON.
- Ignore unsupported browser-only keys.
- Report ignored keys in import summary.

Export:

- Export TUI config.
- Optionally export web-compatible subset.

## Screens

### First Run

Purpose:

- Confirm storage path.
- Pick language.
- Pick theme.
- Explain local-only behavior.
- Offer import from web config JSON.

Actions:

- Start test.
- Open settings.
- Import config.

### Test Screen

Layout:

```text
top: mode/config summary
middle: word area
bottom: live stats and hints
```

Word area:

- Current word highlighted.
- Correct chars in main color.
- Incorrect chars in error color.
- Extra chars in error-extra color.
- Missed chars shown after word commit.
- Caret rendered as block/underline/reverse color.
- Wrap by terminal width.

Live stats:

- timer or progress
- WPM
- raw WPM optional
- accuracy
- burst optional
- current mode

Interactions:

- type to start
- backspace
- restart
- quit
- command palette
- pause not supported for saved results

### Result Screen

Show:

- WPM
- raw WPM
- accuracy
- consistency
- key consistency if available
- char stats
- duration
- mode/config
- PB indicator
- XP gained
- streak
- tags
- chart sparkline

Actions:

- repeat
- restart new
- practice missed
- add/edit tags
- view event details
- copy/export summary
- go to history

### Settings Screen

Groups:

- test
- behavior
- appearance
- input
- storage
- import/export

Navigation:

- arrow keys
- search
- command palette jump
- enter to edit
- escape back

Editing controls:

- toggles for booleans
- pick lists for modes/languages/themes
- numeric input for custom time/words
- multi-select for funbox

### History Screen

Features:

- list results
- filter by mode, language, tag, date, PB
- sort by date, WPM, accuracy, duration
- view detail
- delete result
- export selected/all

### Command Palette

Commands:

- change mode
- change language
- change theme
- toggle punctuation
- toggle numbers
- restart
- repeat
- open history
- open settings
- import/export
- help
- quit

Use fuzzy matching. Reuse command metadata where practical, but avoid DOM-rendered command items.

### Help Screen

Show:

- keybindings
- config import/export location
- terminal limitations
- data location
- app version

## Themes

Use existing theme JSON/colors as source.

Map web colors to terminal:

- truecolor: direct RGB ANSI escape codes
- 256-color: nearest color approximation
- no-color: style through bold/underline/reverse only

Theme slots:

- bg
- main
- caret
- sub
- sub-alt
- text
- error
- error-extra

Terminal limitations:

- Background color may not fill full terminal reliably in every renderer.
- Some terminals override contrast.
- Transparent themes do not apply.

Add a theme preview in settings:

```text
correct incorrect extra missed caret
```

## Funbox Support

Audit each funbox and classify:

1. Core word-generation only, easy to support.
2. Input validation/change only, support in core.
3. Visual-only, terminal adaptation needed.
4. Browser/DOM-specific, skip.

Initial likely support:

- `58008`, with numeric input mapping.
- `arrows`, with terminal-friendly arrow rendering.
- `rAnDoMcAsE`, `sPoNgEcAsE`, `capitals`, `ALL_CAPS`.
- `gibberish`, `ascii`, `specials`, `pseudolang`, `IPv4`, `IPv6`, `binary`, `hexadecimal`.
- `plus_zero`, `plus_one`, `plus_two`, `plus_three`.
- `memory`, simplified.
- `nospace`.
- `poetry`, `wikipedia`, if asset loading can stay local.
- `weakspot`.
- `zipf`.
- `morse`, `rot13`, `backwards`, `ddoouubblleedd`, `underscore_spaces`.
- `polyglot`, after multi-language generation is stable.

Skipped or delayed:

- `mirror`, `upside_down`, `nausea`, `round_round_baby`, `choo_choo`,
  `earthquake`, `space_balls`, `crt`, unless terminal-specific equivalents are
  designed.
- `tts`, unless optional speech integration is added.
- `simon_says`, `read_ahead_easy`, `read_ahead`, `read_ahead_hard`, if their
  browser visibility/CSS behavior cannot be represented clearly.
- `layout_mirror`, `layoutfluid`, until layout emulation is ported.
- `instant_messaging`, `asl`, and other highly visual modes until explicitly
  scoped.
- funboxes that require mouse/touch.
- funboxes that require image/background effects.

Each supported funbox needs:

- schema compatibility
- config UI
- word generation test
- input validation test
- result metadata display

## Single-User XP And Streaks

Reimplement locally.

Keep the spirit of web logic:

- XP based on typed duration.
- bonuses for 100 percent accuracy, corrected everything, quote, punctuation, numbers, funbox, streak.
- daily bonus if desired.

No server anti-cheat needed because data is local.

Still mark invalid tests:

- too short
- repeated
- bailed out
- impossible duration
- invalid accuracy

Invalid tests:

- saved if user wants, but do not count for PB/streak/XP by default.
- configurable.

Streak:

- Based on local day boundary.
- Allow configurable streak hour offset.
- Store last qualifying activity day.

## Build And Distribution

Development scripts:

```json
{
  "dev-tui": "turbo run dev --filter @monkeytype/tui",
  "build-tui": "turbo run build --filter @monkeytype/tui",
  "test-tui": "turbo run test --filter @monkeytype/tui"
}
```

Package bin:

```json
{
  "bin": {
    "monkeytype-tui": "./dist/cli.js"
  }
}
```

Distribution options:

1. npm package.
   - `npm i -g monkeytype-tui`
   - easiest first target.

2. Homebrew formula.
   - important for macOS users.

3. Standalone binaries.
   - useful but native SQLite/package bundling can be harder.

4. Arch/AUR package.
   - optional later.

Recommended release path:

- v0.1: npm only.
- v0.2: Homebrew tap.
- v0.3: standalone binaries if demand exists.

## CI Plan

Add jobs:

- lint package
- build package
- unit tests
- terminal snapshot tests
- asset loader tests

Matrix:

- ubuntu-latest, Node 24.11.0
- macos-latest, Node 24.11.0
- macos-14 if explicit Apple Silicon runners are available

Do not require interactive TTY in CI for most tests.

For TTY-specific tests:

- use pseudo-terminal library such as `node-pty`.
- keep small and stable.

## Testing Strategy

### Unit Tests

Core:

- insert correct char
- insert incorrect char
- extra char
- backspace
- word commit
- newline in zen/custom
- finish conditions for each mode
- stop-on-error modes
- repeated test invalidation
- difficulty failure
- punctuation generation
- number generation
- quote generation
- custom text limits

Stats:

- WPM calculation
- raw WPM calculation
- accuracy
- char stats
- consistency
- AFK detection
- chart data
- incomplete tests

Storage:

- migrations
- insert result
- PB detection
- tag assignment
- export/import
- corrupt config recovery

Assets:

- load all languages
- load all quote files
- validate theme mapping
- validate missing asset handling

### Golden Tests

Create fixtures from existing frontend tests where possible.

Examples:

- given word list and input sequence, result stats match expected.
- given punctuation seed, generated words match expected.
- given event log, WPM and char stats match current web behavior.

### TUI Tests

Use renderer tests for:

- narrow terminal word wrap
- wide terminal word wrap
- selected menu item
- result stats layout
- no-color mode

Use pseudo-terminal tests for:

- startup
- type a short words test
- restart
- open command palette
- quit

## Migration Phases

### Phase 0: Decisions And Spike

Duration: 2 to 4 days.

Tasks:

- choose TUI renderer.
- choose storage backend.
- create package skeleton.
- prove raw keyboard input works on macOS and Linux.
- prove colored word rendering with Unicode width.
- prove one short words test can be completed with hardcoded words.

Exit criteria:

- `monkeytype-tui` launches.
- User can type hardcoded words.
- Result WPM/accuracy appears.
- Works on macOS Apple Silicon and Linux.

### Phase 1: Core Extraction

Duration: 1 to 2 weeks.

Tasks:

- create `packages/typing-core`.
- move event log/stat functions into core.
- move input validation helpers into core.
- move word navigation into core.
- define engine state and event API.
- remove DOM/UI dependencies.
- add unit tests matching current frontend behavior.

Exit criteria:

- core package builds independently.
- core test coverage exists for insert/delete/finish/stat paths.
- frontend can still build or extraction is duplicated first without breaking frontend.

Recommended approach:

- duplicate first, then consolidate.
- Avoid risky frontend rewrites until TUI core behavior is proven.

### Phase 2: Asset Loader

Duration: 3 to 5 days.

Tasks:

- create `packages/terminal-assets`.
- load language lists from `frontend/static/languages`.
- load quotes from `frontend/static/quotes`.
- load themes from `frontend/static/themes`.
- load layouts from `frontend/static/layouts`.
- add validation and index caching.

Exit criteria:

- all required assets load in Node.
- asset tests pass.
- TUI can pick language and quote length.

### Phase 3: TUI MVP

Duration: 1 to 2 weeks.

Tasks:

- create TUI app package.
- implement app shell.
- implement test screen.
- implement raw input handling.
- implement result screen.
- support words and time modes.
- support local config JSON.

Exit criteria:

- user can run words/time tests.
- results show correct WPM/accuracy.
- config persists.
- restart and quit work.

### Phase 4: Local Result Storage

Duration: 1 week.

Tasks:

- create `packages/local-user-data`.
- implement storage paths.
- implement SQLite schema and migrations.
- save valid results.
- compute PBs.
- implement history screen.
- implement result detail screen.

Exit criteria:

- results persist across launches.
- PBs are detected locally.
- history can be searched and filtered.

### Phase 5: Remaining Test Modes

Duration: 1 to 2 weeks.

Tasks:

- quote mode.
- custom mode.
- zen mode.
- custom text storage.
- favorite quotes.
- practice missed words.

Exit criteria:

- all required modes work.
- custom text can be saved and reused.
- quote selection respects length settings.

### Phase 6: Settings And Command Palette

Duration: 1 week.

Tasks:

- settings screen.
- command palette.
- keybinding config.
- import/export config.
- help screen.

Exit criteria:

- most config can be edited without leaving app.
- command palette can change common settings.
- config import/export works.

### Phase 7: Themes And Terminal Polish

Duration: 1 week.

Tasks:

- truecolor theme support.
- 256-color fallback.
- no-color mode.
- responsive wrapping.
- compact mode.
- result charts.
- terminal resize handling.

Exit criteria:

- app looks good in common terminals.
- narrow and wide terminals are usable.
- no-color mode is readable.

### Phase 8: Advanced Single-User Features

Duration: 1 to 3 weeks.

Tasks:

- tags.
- XP.
- streaks.
- activity calendar/list.
- more history filters.
- selected funboxes.
- basic replay.
- weak spot/practice flows.

Exit criteria:

- TUI covers the single-user loop end to end.
- unsupported web features are documented.

### Phase 9: Packaging And Release

Duration: 1 week.

Tasks:

- npm package.
- release scripts.
- README section.
- Homebrew formula plan.
- platform QA.
- CI matrix.

Exit criteria:

- clean install on macOS Apple Silicon.
- clean install on Linux x64.
- documented install/run/update/uninstall.

## Compatibility With Existing Repo

Root scripts to add:

- `dev-tui`
- `build-tui`
- `test-tui`
- `lint-tui`

Turbo:

- add build/test/lint tasks for new packages.

Oxlint:

- use repo oxlint config.
- type-aware lint for TUI packages.

Tests:

- single test file rule remains:
  `pnpm vitest run path/to/test.ts`

Formatting:

- use existing oxfmt.

Docs:

- add user-facing TUI README later.
- keep this plan as implementation guide.

## API And Backend Replacement

Replace backend-backed features with local services.

Mapping:

| Web feature | TUI replacement |
| --- | --- |
| Firebase auth | none |
| API result save | local result store |
| remote config sync | local config |
| profiles | local stats summary |
| leaderboards | local PB tables |
| daily leaderboards | local daily activity |
| weekly XP leaderboard | local XP summary |
| tags API | local tags |
| custom themes API | local themes |
| favorite quotes API | local favorite quotes |
| inbox | none |
| admin/reporting | none |

## Data Import And Export

Import:

- Monkeytype config JSON.
- TUI config JSON.
- TUI full backup JSON.
- custom texts JSON.

Export:

- full backup.
- results CSV.
- results JSON.
- config JSON.
- selected result as plain text.

Backup format:

```json
{
  "app": "monkeytype-tui",
  "version": 1,
  "createdAt": 0,
  "config": {},
  "results": [],
  "tags": [],
  "customTexts": [],
  "favoriteQuotes": [],
  "activity": []
}
```

Import behavior:

- validate with Zod.
- show summary before import.
- allow merge or replace.
- keep automatic backup before destructive replace.

## Performance Requirements

Startup:

- under 150 ms after warm cache for default launch, target.
- under 500 ms cold asset cache, target.

Typing:

- no dropped input under normal typing.
- render updates should stay below 16 ms for common terminal sizes.
- avoid full-screen diff work if renderer supports partial updates.

History:

- 100,000 local results should remain queryable.
- result list pagination required.

Assets:

- lazy load large language files.
- cache asset indexes.

## Accessibility

Support:

- no-color mode.
- high-contrast theme.
- reduced animation, default in terminal.
- screen-reader-friendly plain result export.
- configurable hints/status bar.

Avoid:

- color-only correctness indicators in no-color mode.
- hidden critical state.

No-color rendering:

- correct: normal text
- incorrect: underline or reverse
- extra: reverse
- current word: bold
- caret: inverse cell

## Security And Privacy

All data local by default.

Rules:

- no telemetry.
- no network requests unless user explicitly imports from URL in a future feature.
- local files created with user-only permissions where possible.
- no secrets in config.
- warn before exporting detailed event logs.

Crash logs:

- disabled by default or local only.
- no automatic upload.

## Risks

### Core Coupling

Risk:

- Current frontend typing logic is tied to DOM, browser input events, global state, and UI side effects.

Mitigation:

- duplicate first into `typing-core`.
- write golden tests.
- migrate frontend later only if useful.

### Terminal Input Differences

Risk:

- No browser `beforeinput`, inconsistent key names, limited keyup, IME differences.

Mitigation:

- normalized terminal input event layer.
- document unsupported composition preview.
- test common terminals.

### Unicode Width

Risk:

- Terminal cell width differs from JS string length and browser rendering.

Mitigation:

- use grapheme segmentation and wcwidth.
- write tests for CJK, accents, combining marks, tabs, newlines.

### Native SQLite Packaging

Risk:

- `better-sqlite3` native dependency complicates standalone binaries.

Mitigation:

- keep storage interface abstract.
- support JSONL fallback if needed.

### Feature Creep

Risk:

- Full web parity is too large.

Mitigation:

- single-user scope only.
- ship MVP early.
- feature matrix with explicit unsupported items.

### Asset Path Stability

Risk:

- TUI packages depending directly on `frontend/static` may be awkward after packaging.

Mitigation:

- build asset bundle during TUI build.
- expose asset path resolver.
- test installed package, not only repo source.

## Acceptance Criteria

MVP acceptance:

- Install and run on macOS Apple Silicon.
- Install and run on Linux x64.
- Complete words and time tests.
- Show result with WPM/raw/accuracy/char stats.
- Persist config.
- Persist results.
- Detect PBs locally.
- No backend required.

Beta acceptance:

- All five required modes work.
- Quotes and language lists load from packaged assets.
- Settings, history, result detail, and command palette usable.
- Import/export works.
- Themes work in truecolor and no-color.
- Tests pass in CI on macOS and Linux.

Version 1 acceptance:

- Single-user feature loop feels complete.
- Local history/PBs/tags/streaks/XP stable.
- Common terminals tested.
- Unsupported browser features clearly documented.
- No known data-loss bugs.

## Open Decisions

- TUI renderer: Ink vs Terminal Kit vs Blessed.
- Storage: SQLite first vs JSON first.
- Whether to create `apps/tui` or `packages/tui`.
- Whether extracted core should eventually replace frontend test logic.
- How much key timing to preserve without keyup events.
- Which funboxes are required for first release.
- Whether npm-only distribution is acceptable for first release.

## Suggested First Implementation PR

Smallest useful first PR:

1. Add `packages/typing-core`.
2. Add DOM-free input validation and event stats functions.
3. Add unit tests copied/adapted from current frontend tests.
4. Add `apps/tui` skeleton with hardcoded words.
5. Add docs link to this plan.

This gives the project a real executable spike without committing to the full migration all at once.
