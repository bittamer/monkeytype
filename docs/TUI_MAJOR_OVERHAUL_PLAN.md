# TUI Major Overhaul Implementation Plan

## Purpose

This plan defines a major update of the Monkeytype TUI into a richer, more interactive, single-user terminal app.

The target app should feel like a real daily typing tool, not only a terminal wrapper around one test screen. It should keep the current TUI-only constraints:

- No DOM or web UI dependencies.
- No cloud auth, backend API, browser storage, or runtime network dependency.
- Linux and macOS support, including Apple Silicon.
- Persistent single-user data stored locally.
- Runtime source stays in `apps/tui/src`.
- Shared runtime packages stay in `packages`.

## Original Baseline

This section captures the state when the overhaul plan was written. The implementation record near the end of this document lists the completed checkpoints.

Original relevant package split:

- `apps/tui`: CLI, interactive app loop, renderers, screens, config, app state.
- `packages/typing-core`: typing engine, generated tests, result building, chart data.
- `packages/local-user-data`: SQLite result persistence, local stats, tags, custom text, favorites, replay events.
- `packages/terminal-assets`: local languages, quotes, themes.

Original strengths:

- Interactive main menu, test, result, stats, settings, help, command palette.
- Persistent result storage.
- Existing local result tags at storage and CLI level.
- Recent results, personal bests, activity, weak words.
- Result chart and all-time WPM trend.
- Config persistence.
- Package smoke test and TUI dependency closure checks.

Original gaps addressed by the implemented overhaul:

- Stats page is dense but shallow.
- Tags are not first-class interactively.
- No navigable history browser.
- No detailed result drilldown from the app.
- No session concept.
- No fuzzy command palette.
- No modal/editor pattern for text input.
- Result actions are limited.
- Charts are mostly sparkline summaries.
- Layout is functional but not aesthetically organized.
- Key handling is screen-local and simple.
- No deletion or retagging workflow for saved results.
- No CSV or JSON export from interactive mode.

## Product Goals

1. Make the TUI a complete single-user typing app.
2. Make stats useful for serious typing practice.
3. Make tags first-class: assign, filter, compare, and review by tag.
4. Make the app interactive enough that users can manage data without leaving the TUI.
5. Make the visual design cleaner, more readable, and more satisfying in common terminal sizes.
6. Preserve simple startup: running `monkeytype-tui` opens the app and stays there until exit.
7. Preserve command-line workflows for scripting and quick inspection.
8. Keep implementation small enough to maintain without adding heavy terminal UI frameworks unless proven necessary.

## Non-Goals

- Multiplayer.
- Cloud sync.
- Web account import.
- Runtime fetching of quote/language/theme assets.
- Browser-compatible UI.
- Real-time network leaderboard.
- Terminal mouse support in the first implementation wave.
- Full text editor replacement for custom text management.

## Definition Of Done

The overhaul is complete when:

- `pnpm check-tui` passes.
- `pnpm smoke-tui` passes.
- `pnpm smoke-tui-package` passes.
- `pnpm format-check` passes.
- New focused tests cover data migrations, screen reducers, chart generation, tag workflows, history filtering, and stats calculations.
- Opening the app shows a polished dashboard or menu with clear navigation.
- A user can start tests, complete tests, tag results, browse history, inspect detailed stats, filter by tag/mode/language, and continue practice without leaving the TUI.
- All new persistent data is migrated safely from existing databases.
- Empty-state screens are useful and do not crash.
- Narrow terminal layouts remain usable at 40 columns.
- No retained code introduces DOM, web UI, backend API, cloud auth, or runtime network dependencies.

## Recommended Branch Strategy

Use small commits in this order:

1. Data model and query foundations.
2. UI shell/navigation foundation.
3. Reusable widgets/charts.
4. History browser and result detail.
5. Tag management.
6. Stats dashboard.
7. Session mode.
8. Command palette overhaul.
9. Aesthetic pass.
10. Documentation and final hardening.

Do not combine schema migration, UI rendering, and unrelated visual changes in one commit.

## Architecture Principles

### Keep State Explicit

Extend `TuiAppState` rather than hiding mutable state in renderers.

Suggested direction:

```ts
type TuiScreen =
  | "dashboard"
  | "test"
  | "result"
  | "stats"
  | "history"
  | "resultDetail"
  | "tags"
  | "sessions"
  | "settings"
  | "help"
  | "commandPalette"
  | "modal";
```

Use screen-specific state:

```ts
type HistoryViewState = {
  cursor: number;
  offset: number;
  filter: ResultFilter;
  sort: "newest" | "oldest" | "wpm" | "accuracy";
};

type StatsViewState = {
  tab: "overview" | "trends" | "keys" | "words" | "calendar" | "compare";
  chartMode: "both" | "data" | "average";
  filter: ResultFilter;
};

type TagViewState = {
  cursor: number;
  selectedTag: string | null;
  editingResultId: string | null;
};
```

Keep renderers pure:

- Inputs: state snapshot, render options.
- Output: string.
- No data fetching inside renderers.

### Separate Commands From Keypresses

Introduce a small command layer:

```ts
type AppCommand =
  | { type: "startTest" }
  | { type: "continueTest" }
  | { type: "openStats" }
  | { type: "openHistory" }
  | { type: "openResult"; resultId: string }
  | { type: "tagResult"; resultId: string; tags: string[] }
  | { type: "deleteResult"; resultId: string }
  | { type: "setFilter"; filter: ResultFilter }
  | { type: "exportHistory"; format: "json" | "csv" };
```

Benefits:

- Command palette can reuse app actions.
- Tests can dispatch commands without terminal key simulation.
- Screen reducers stay smaller.
- Future keybinding customization becomes easier.

### Use View Models For Expensive Data

Add a `loadDashboardSnapshot` or similar loader that returns precomputed view data:

```ts
type DashboardSnapshot = {
  local: LocalStats;
  recent: SavedResult[];
  bests: PersonalBest[];
  history: WpmHistoryPoint[];
  tagSummary: TagSummary[];
  sessionSummary: SessionSummary | null;
  weakWords: WeakWord[];
};
```

Avoid recomputing median, percentiles, streaks, and histograms during rendering.

### Keep SQLite As The Source Of Truth

Add queries to `packages/local-user-data` for:

- Searchable history.
- Aggregate stats.
- Percentiles and histograms.
- Tag summaries.
- Session summaries.
- Word and character error stats.

Do not parse `result_json` unless a normalized column does not exist.

## Phase 1: Data Model Foundations

### Goals

Add durable query support for the richer UI without changing the typing experience yet.

### Schema Migration Strategy

Current schema is v1 plus additive tables through migration markers. Add explicit migration helpers:

- `applyV2Schema`
- `applyV3Schema`
- `applyV4Schema`
- `validateSchema`

Current `applyV1Schema` already creates several later logical tables. Preserve compatibility by treating existing databases as valid and adding new tables/columns idempotently.

### New Types

Add these types to `packages/local-user-data/src/result-store.ts` or split into `stats-types.ts` if the file becomes too large:

```ts
export type ResultFilter = {
  mode?: TypingResult["mode"];
  language?: string;
  tags?: string[];
  minWpm?: number;
  maxWpm?: number;
  minAccuracy?: number;
  dateFrom?: string;
  dateTo?: string;
  pbOnly?: boolean;
};

export type ResultSort =
  | "newest"
  | "oldest"
  | "wpmDesc"
  | "wpmAsc"
  | "accuracyDesc"
  | "durationDesc";

export type WpmDistributionBucket = {
  label: string;
  min: number;
  max: number;
  count: number;
};

export type AggregateStats = {
  count: number;
  averageWpm: number;
  medianWpm: number;
  p95Wpm: number;
  bestWpm: number;
  averageRawWpm: number;
  averageAccuracy: number;
  medianAccuracy: number;
  averageConsistency: number;
  totalSeconds: number;
  totalChars: number;
};

export type TagSummary = {
  name: string;
  resultCount: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  lastUsedAt: string | null;
};
```

### Store API Additions

Add methods:

- `searchResults(filter, options): SavedResult[]`
- `countResults(filter): number`
- `getAggregateStats(filter): AggregateStats`
- `getWpmHistory(filter): WpmHistoryPoint[]`
- `getWpmDistribution(filter, bucketSize): WpmDistributionBucket[]`
- `getTagSummaries(): TagSummary[]`
- `renameTag(oldName, newName): void`
- `deleteTag(name): void`
- `deleteResult(resultId): boolean`
- `exportResults(filter, format): string`

### Query Requirements

Filtering must support:

- Mode.
- Language.
- One or more tags.
- WPM range.
- Accuracy range.
- Date range.
- PB-only.

Sorting must support:

- Newest first.
- Oldest first.
- Highest WPM.
- Highest accuracy.
- Longest duration.

### Indexes

Add indexes:

```sql
CREATE INDEX IF NOT EXISTS results_wpm_idx
  ON results(wpm DESC);

CREATE INDEX IF NOT EXISTS results_accuracy_idx
  ON results(accuracy DESC);

CREATE INDEX IF NOT EXISTS results_language_mode_wpm_idx
  ON results(language, mode, wpm DESC);

CREATE INDEX IF NOT EXISTS result_tags_tag_result_idx
  ON result_tags(tag, result_id);
```

### Tests

Add tests in `packages/local-user-data/__test__/result-store.spec.ts`:

- Filter by mode, language, tag, date, WPM, accuracy.
- Sort by each supported sort.
- Count matches search results.
- Aggregate stats for empty dataset return zero values.
- Aggregate stats for odd/even result counts return correct median.
- Percentile calculation is deterministic.
- Tag rename updates `result_tags`.
- Tag delete removes tag only, not results.
- Deleting result cascades tags, replay events, practice words, XP events if intended.
- Export CSV escapes commas, quotes, and newlines.
- Export JSON contains stable fields and excludes raw DB internals.

## Phase 2: UI Shell And Navigation

### Goals

Replace the flat menu with a more capable shell that supports navigable sections and consistent footer actions.

### Screens

Add or rename screens:

- `dashboard`: default app screen.
- `test`: active typing test.
- `result`: last result summary plus actions.
- `stats`: tabbed stats dashboard.
- `history`: searchable result list.
- `resultDetail`: selected result detail, replay entry point, retag/delete/export actions.
- `tags`: tag summaries and management.
- `sessions`: session dashboard.
- `settings`: config editor.
- `help`: contextual help.
- `commandPalette`: fuzzy command/search overlay.

### Dashboard Layout

Default first screen:

```text
Monkeytype TUI                 words 50 english

Today
  tests 8  time 12m  avg 72.4  best 88.1  acc 97.6%

Trend
  wpm  ...sparkline...
  avg  ...sparkline...

Actions
  enter test   s stats   h history   # tags   g settings   ? help   q quit

Recent
  11:42  words 50  81.20 wpm  98.00%  #daily
  11:37  quote med 74.11 wpm  96.73%  #practice
```

### Navigation Rules

Global:

- `q`: quit from top-level screens.
- `esc`: go back if nested, quit from test only if existing behavior requires.
- `?` or configured help key: help.
- `ctrl+k`: command palette.
- `g`: settings where not conflicting.
- `s`: stats.
- `h`: history.
- `#`: tags.

List screens:

- `j/k`: move.
- `up/down`: move.
- `pageup/pagedown`: page.
- `home/end`: start/end.
- `enter`: open selected.
- `/`: search.
- `f`: filter.
- `x`: clear filter.

### App State Changes

Add:

- Navigation stack.
- Screen-local cursor/offset.
- Active modal state.
- Active filter state.
- Last opened result ID.
- Pending confirmation state.

Suggested type:

```ts
type NavigationEntry = {
  screen: TuiScreen;
  state?: unknown;
};

type ModalState =
  | { type: "confirm"; message: string; command: AppCommand }
  | { type: "textInput"; label: string; value: string; command: AppCommand }
  | { type: "tagEditor"; resultId: string; tags: string[] };
```

### Tests

Add or extend app-state tests:

- Dashboard is initial screen.
- `enter` starts test.
- `h` opens history.
- `s` opens stats.
- `#` opens tags.
- `esc` backs out of nested screens.
- `q` exits from dashboard.
- Cursor movement clamps safely.
- List offset follows cursor.

## Phase 3: Reusable TUI Widgets And Visual System

### Goals

Make screens visually consistent and easier to build.

### Widgets

Add `apps/tui/src/screens/widgets.ts` or a `screens/widgets/` folder:

- `section(title, lines)`
- `keyValueGrid(items, options)`
- `table(columns, rows, options)`
- `tabs(active, tabs, options)`
- `progressBar(value, max, width)`
- `histogram(buckets, width)`
- `sparkline(values, options)`
- `scatter(points, options)`
- `calendarHeatmap(days, options)`
- `footer(actions, options)`
- `emptyState(title, body, actions)`
- `modalBox(lines, options)`

Use these from stats, history, tags, result, and dashboard.

### Layout Rules

- No nested cards.
- Use section headings and spacing, not heavy boxes everywhere.
- Box drawing can be optional and disabled in ASCII mode if needed.
- Always degrade at 40 columns.
- Use `RenderOptions.rows` to decide which sections are visible.
- Prefer stable line counts for test/result screens.

### Theme Tokens

Extend terminal theme usage with semantic roles:

- `title`
- `section`
- `muted`
- `accent`
- `danger`
- `success`
- `warning`
- `chartA`
- `chartB`
- `selection`

Keep existing `colorize` API compatible. Add roles behind it.

### Aesthetic Targets

The app should look:

- Dense but not cramped.
- Terminal-native.
- Low visual noise.
- Clear on monochrome terminals.
- Useful in 80x24.
- Pleasant in 120x40.

### Tests

Widget tests:

- Table truncates long cells.
- Tabs render active state in color and no color.
- Histogram handles empty values.
- Scatter handles one point and duplicate values.
- Calendar heatmap handles missing days.
- Footer truncates gracefully.
- No ANSI output when color disabled.

## Phase 4: History Browser

### Goals

Let users browse, filter, search, inspect, retag, delete, and export results from inside the app.

### History Screen

Default:

```text
History                         248 results
filter all                      sort newest

> 2026-06-30 11:42  words 50  english  81.20  98.00%  #daily #warmup
  2026-06-30 11:37  quote med english  74.11  96.73%  #practice
  2026-06-29 22:10  time 30  english   76.90  97.22%  PB

j/k move  enter detail  / search  f filter  t tag  d delete  e export  esc back
```

### Result Detail Screen

Content:

- Mode, language, config.
- WPM, raw, accuracy, consistency, duration.
- Character stats.
- Tags.
- PB marker.
- Result chart.
- Replay availability.
- Weak/practice words.
- Terminal metadata.

Actions:

- `r`: redo same content where possible.
- `p`: practice missed words.
- `t`: edit tags.
- `f`: favorite quote if quote result has quote ID in future.
- `d`: delete result with confirmation.
- `e`: export this result.
- `v`: view replay.

### Filter Modal

Fields:

- Mode.
- Language.
- Tags.
- Min WPM.
- Min accuracy.
- Date range.
- PB only.

Initial implementation can be command-style text filters:

```text
mode:words tag:daily min:70 acc:95 from:2026-06-01
```

Parse into `ResultFilter`.

### Tests

- History renders empty state.
- History renders saved results with tags.
- Cursor opens selected result.
- Filter parser handles valid and invalid input.
- Deleting result asks for confirmation.
- Confirmed delete removes result and refreshes list.
- Export command writes expected output path or buffer.

## Phase 5: First-Class Tags

### Goals

Make tags useful for daily practice workflows.

### Tag Concepts

Tags should support:

- Assigning tags to new results.
- Editing tags on old results.
- Browsing by tag.
- Comparing tags in stats.
- Default tags for future tests.

### Config Additions

Add to `TuiConfig`:

```ts
defaultResultTags: string[];
promptForTagsAfterTest: boolean;
```

Optional later:

```ts
modeDefaultTags: Record<TuiMode, string[]>;
```

### Result Screen Tag Flow

After a test:

- Show current tags.
- `t`: open tag editor.
- `#`: quick add tag.
- `enter`: redo.
- `c`: continue.

If `promptForTagsAfterTest` is true:

- On first result render, open tag editor before saving final tags, or save with default tags then allow edit.

Pragmatic recommendation:

- Save immediately with default tags.
- Tag editor updates saved result if available.
- If storage is unavailable, tag editor is disabled with clear message.

### Tag Screen

```text
Tags

> daily      42 tests  avg 76.20  best 91.00  last 2026-06-30
  warmup     18 tests  avg 68.10  best 80.45  last 2026-06-29
  quotes     12 tests  avg 70.00  best 83.12  last 2026-06-28

enter history  r rename  d delete tag  c compare  n new default  esc back
```

### Tag Editor

Modal:

```text
Tags for result abc123
daily warmup

enter save  esc cancel
```

Validation:

- Trim.
- Deduplicate.
- Max 20 tags per result.
- Max 40 chars per tag.
- Reject empty tags.
- Keep current storage normalization.

### Tag Comparisons

Add stats comparison for selected tags:

- Count.
- Average WPM.
- Best WPM.
- Average accuracy.
- Last used.
- Trend sparkline per tag.

### Tests

- Default tags are applied to saved result.
- Result screen can add/remove tags.
- Tag editor deduplicates and normalizes.
- Tags screen lists summaries.
- Rename tag preserves result count.
- Delete tag removes association only.
- Tag filter opens history scoped to tag.

## Phase 6: Stats For Nerds

### Goals

Build a serious stats dashboard.

### Stats Tabs

Tabs:

1. `overview`
2. `trends`
3. `distribution`
4. `accuracy`
5. `weak spots`
6. `calendar`
7. `compare`

### Overview

Metrics:

- Total tests.
- Total typing time.
- Average WPM.
- Median WPM.
- Best WPM.
- P95 WPM.
- Average raw WPM.
- Average accuracy.
- Average consistency.
- Active days.
- Current/best streak.
- Last active date.

Charts:

- WPM trend.
- Moving averages: 5, 10, 25.
- Raw vs corrected delta.

### Trends

Metrics:

- Last 5/10/25 average.
- Change vs previous 5/10/25.
- Best recent result.
- Volatility score.
- Slope estimate over last N tests.

Charts:

- WPM line.
- Raw WPM line.
- Moving average line.
- Accuracy line.

Implementation:

- Add pure functions in `apps/tui/src/stats/derived.ts` or `packages/local-user-data/src/derived-stats.ts`.
- Use linear regression for slope.
- Use standard deviation divided by mean for volatility.

### Distribution

Charts:

- WPM histogram.
- Accuracy histogram.
- Duration histogram.

Metrics:

- Median.
- P75.
- P90.
- P95.
- Worst 5 valid results.
- Best 5 valid results.

### Accuracy

Metrics:

- Average accuracy.
- Error rate.
- Raw vs corrected WPM spread.
- Stop-on-error comparisons.
- Accuracy by mode.

### Weak Spots

Current `practiceWords` can power:

- Missed words.
- Frequency.
- Last seen.
- Practice action.

Longer term, add normalized character and bigram error stats:

```sql
CREATE TABLE IF NOT EXISTS result_key_errors (
  result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
  expected TEXT,
  actual TEXT,
  count INTEGER NOT NULL,
  PRIMARY KEY(result_id, expected, actual)
);
```

Use replay events to compute:

- Expected char.
- Actual char.
- Position.
- Count.

Add:

- Worst characters.
- Worst bigrams.
- Common substitutions.
- Misses by position in word.

### Calendar

Show activity heatmap:

- Last 12 weeks.
- Tests per day or time per day.
- Streak indicator.

ASCII-friendly:

```text
Mon  . : * # . .
Tue  . . * @ # :
...
```

### Compare

Comparison dimensions:

- Mode.
- Language.
- Tag.
- Test length.
- Punctuation on/off.
- Numbers on/off.
- Funbox.

Show:

- Count.
- Average WPM.
- Best WPM.
- Accuracy.
- Sparkline.

### Tests

Stats pure functions:

- Median odd/even.
- Percentiles.
- Regression slope.
- Moving averages for short and long series.
- Histograms with boundary values.
- Volatility zero and nonzero cases.
- Comparison grouping.

Screen tests:

- Every tab renders empty state.
- Every tab renders real values.
- Narrow terminal truncates safely.
- Tab switching works.

## Phase 7: Better Charts

### Goals

Make terminal charts more expressive while remaining robust.

### Chart Types

Implement:

- Sparkline.
- Multi-line sparkline.
- Histogram.
- Scatter approximation.
- Calendar heatmap.
- Bar comparison.

### Scatter Approximation

For accuracy vs WPM:

- X axis: accuracy.
- Y axis: WPM.
- Plot `.` for one result, `*` for multiple.
- Downsample into terminal cell buckets.

Example:

```text
95% |      .  *
97% |   .  *  *
99% | .    .    *
    +---------------
      50 60 70 80 90
```

### Axis Labels

Keep labels sparse:

- Min and max on horizontal axis.
- Min, average, max below chart.
- Avoid complex box drawing if it harms narrow terminals.

### Toggle Controls

On stats screens:

- `a`: cycle raw/data/average/both.
- `1`: moving average 5.
- `2`: moving average 10.
- `3`: moving average 25.
- `x`: change x axis where applicable.
- `y`: change y axis where applicable.

### Tests

- Charts do not throw on empty arrays.
- Charts handle identical values.
- Charts respect width/height.
- Scatter clamps outliers.
- Histograms preserve total count.

## Phase 8: Result Actions And Practice Loops

### Goals

Make finished results actionable.

### Result Screen Updates

Add actions:

- `c`: continue same options with new content.
- `enter` or `tab`: redo same content.
- `p`: practice missed words.
- `t`: edit tags.
- `h`: open history.
- `d`: delete saved result.
- `e`: export result.
- `v`: replay.
- `m`: menu/dashboard.

### Practice Missed Words

Current store has `getPracticeWords`. Build a workflow:

1. Finish test.
2. Store practice words from missed/incorrect words.
3. Press `p`.
4. Start a words/custom test with those words.
5. Preserve a tag like `practice` optionally.

### Replay

Current store persists replay events. Add replay viewer:

- Shows target and typed progression.
- `space`: play/pause.
- `left/right`: step.
- `home/end`: start/end.
- Speed controls.

Start with a static replay event list detail if animation is too large for first pass.

### Tests

- Result actions show only when available.
- Practice missed starts test with expected words.
- Tag edit updates saved result.
- Delete removes saved result and returns to history/dashboard.
- Replay handles missing replay gracefully.

## Phase 9: Session Mode

### Goals

Support focused practice sessions and summarize them.

### Data Model

Add:

```sql
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  name TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  planned_tests INTEGER,
  planned_seconds INTEGER,
  mode TEXT,
  tags_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session_results (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY(session_id, result_id)
);
```

### Session Types

- Fixed number of tests.
- Fixed duration.
- Free session until stopped.
- Tag-scoped session.

### Session Flow

```text
Session
  type fixed tests
  planned 10
  tags daily

enter start  e edit  esc cancel
```

During result:

- Show session progress.
- `c`: next session test.
- `s`: session summary.
- `x`: end session.

Session summary:

- Tests completed.
- Total time.
- Average WPM.
- Best WPM.
- Average accuracy.
- Trend within session.
- Weak words.

### Tests

- Start session creates session row.
- Results are attached in order.
- Session summary aggregates correctly.
- Ending session sets `completed_at`.
- Deleting result updates session summary safely.

## Phase 10: Command Palette Overhaul

### Goals

Turn command palette from numeric menu into actual interactive command launcher.

### Features

- Type to filter commands.
- Fuzzy match command names.
- Show keybinding hints.
- Show contextual commands first.
- Support quick filters.
- Support quick tags.

### Commands

Global examples:

- Start test.
- Continue test.
- Open stats.
- Open history.
- Open tags.
- Open settings.
- Toggle punctuation.
- Toggle numbers.
- Set mode words/time/quote/custom/zen.
- Set language.
- Set theme.
- Export history.
- Create session.

Contextual examples:

- Tag current result.
- Delete selected result.
- Practice missed words.
- Open replay.
- Filter history by selected tag.

### Implementation

Add:

```ts
type CommandDefinition = {
  id: string;
  title: string;
  keywords: string[];
  group: string;
  keyHint?: string;
  enabled: (state: TuiAppState) => boolean;
  run: (state: TuiAppState, now: number) => Promise<void>;
};
```

Palette state:

```ts
type CommandPaletteState = {
  query: string;
  cursor: number;
};
```

Input:

- Printable chars append.
- Backspace deletes.
- `up/down` or `ctrl+n/ctrl+p` moves.
- `enter` runs.
- `esc` closes.

### Tests

- Fuzzy search ranks exact prefix above substring.
- Disabled commands do not run.
- Contextual commands appear only in relevant screens.
- Palette executes selected command.
- Backspace and cursor movement work.

## Phase 11: Settings And Configuration UX

### Goals

Make settings usable without memorizing single-key toggles.

### Settings Screen

Tabs:

- Test.
- Appearance.
- Saving.
- Tags.
- Keys.

Test settings:

- Mode.
- Time/words/quote length.
- Language.
- Punctuation.
- Numbers.
- Difficulty.
- Stop on error.
- Blind/lazy.
- Funbox.

Appearance:

- Theme.
- Color mode.
- Compact mode.
- Max word rows.
- Command hints.

Saving:

- Save results.
- Replay storage.
- Data path.

Tags:

- Default result tags.
- Prompt after test.

Keys:

- Help.
- Settings.
- Command palette.
- Future custom bindings.

### Tests

- Settings render all tabs.
- Setting changes persist.
- Invalid config values normalize safely.
- Keybindings still work after config reload.

## Phase 12: Custom Text And Quote Management

### Goals

Expose existing custom text and quote favorites more fully.

### Custom Text Screen

Actions:

- List saved custom texts.
- Create/edit/delete custom text.
- Start test from selected custom text.

Keep text editing simple:

- Paste one-line or multi-line text into modal.
- For large edits, CLI file import remains better.

### Quote Favorites

Actions:

- Favorite current quote.
- List favorite quotes.
- Test favorite quotes only.
- Remove favorite.

### Tests

- Custom text list renders.
- Creating custom text stores and can start test.
- Deleting custom text asks for confirmation.
- Favorite quote toggles correctly.

## Phase 13: Export And Import

### Goals

Give users control of their local data.

### Export Formats

Add interactive and CLI support for:

- CSV history export.
- JSON history export.
- Single result JSON export.
- Stats summary JSON export.

Output paths:

- Default to current working directory for CLI.
- For interactive app, write to configured data/export directory and show final path.

### Import

Optional later:

- Import JSON exported by this TUI.
- Validate schema version.
- Deduplicate by result ID or timestamp plus result hash.

### Tests

- CSV escaping.
- JSON stable shape.
- Export respects filters.
- Export handles empty results.
- Import rejects invalid records.

## Phase 14: Accessibility And Terminal Compatibility

### Requirements

- Color disabled mode remains complete.
- No semantic information conveyed only by color.
- 40-column rendering remains readable.
- 80x24 is the primary target.
- 120x40 gets richer layout.
- Works with common `TERM` values:
  - `xterm-256color`
  - `screen-256color`
  - `tmux-256color`
  - `alacritty`
  - `wezterm`
  - `Apple_Terminal`

### Keyboard Compatibility

Avoid relying only on uncommon keys:

- Every action should have a printable alternative.
- Arrow keys and vim keys should both work in lists.
- Escape should never leave the terminal in raw mode.

### Tests

- Render tests with color on/off.
- Render tests at 40, 80, 120 columns.
- Quit cleanup smoke test already exists; preserve it.

## Phase 15: Documentation

### Update Docs

Add or update:

- `apps/tui/README.md`
- Root `README.md` if it references TUI usage.
- `docs/TUI_MAJOR_OVERHAUL_PLAN.md` as implementation record.
- `docs/TUI_USER_GUIDE.md` after implementation.

User guide sections:

- Install/build/run.
- Starting a test.
- Stats dashboard.
- Tags.
- History.
- Sessions.
- Export.
- Config paths.
- Data paths.
- Keyboard shortcuts.

### CLI Help

Update `--help` output with:

- History filters.
- Export commands.
- Tag commands.
- Session commands.
- Replay commands.

## Phase 16: Testing Strategy

### Unit Tests

Use focused tests:

```sh
pnpm vitest run path/to/test.ts
```

Add tests for:

- Store queries.
- Derived stats.
- Widget rendering.
- Screen rendering.
- Reducers/app state.
- Command palette filtering.
- Tag parser.
- Filter parser.
- Export serializers.

### Integration Tests

Expand `apps/tui/src/__tests__/app-state.test.ts`:

- Full flow: dashboard -> test -> result -> tag -> stats.
- Full flow: dashboard -> history -> detail -> delete.
- Full flow: dashboard -> command palette -> change mode -> test.
- Full flow: start session -> complete results -> summary.

### Package Tests

Keep:

- `pnpm check-tui`
- `pnpm smoke-tui`
- `pnpm smoke-tui-package`
- `pnpm format-check`

### Manual QA Checklist

Run locally:

```sh
pnpm dev-tui
```

Manual flows:

- Quit from every screen.
- Complete words/time/quote tests.
- Continue after result.
- Redo after result.
- Tag current result.
- Browse history.
- Filter by tag.
- Delete a result.
- Open stats tabs.
- Start practice missed.
- Export history.
- Use narrow terminal.
- Disable color mode.

## Phase 17: Recommended Implementation Order

### Milestone 1: Data And Queries

Files likely touched:

- `packages/local-user-data/src/result-store.ts`
- `packages/local-user-data/__test__/result-store.spec.ts`

Deliverables:

- Result filtering.
- Aggregate stats.
- Tag summaries.
- WPM distribution.
- Deletion.
- Export serializers.

Verification:

```sh
pnpm vitest run packages/local-user-data/__test__/result-store.spec.ts
pnpm check-tui
```

### Milestone 2: Widgets

Files likely touched:

- `apps/tui/src/screens/widgets.ts`
- `apps/tui/src/__tests__/widgets.test.ts`
- `apps/tui/src/screens/result-chart.ts`

Deliverables:

- Tables.
- Tabs.
- Histograms.
- Scatter.
- Calendar heatmap.
- Footer.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/widgets.test.ts
pnpm check-tui
```

### Milestone 3: Dashboard And Navigation

Files likely touched:

- `apps/tui/src/state/app-state.ts`
- `apps/tui/src/spike/render.ts`
- `apps/tui/src/screens/menu.ts`
- `apps/tui/src/screens/dashboard.ts`
- `apps/tui/src/__tests__/app-state.test.ts`

Deliverables:

- Dashboard as default screen.
- Navigation stack.
- Common footer actions.
- List navigation helpers.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/app-state.test.ts
pnpm check-tui
```

### Milestone 4: History And Result Detail

Files likely touched:

- `apps/tui/src/screens/history.ts`
- `apps/tui/src/screens/result-detail.ts`
- `apps/tui/src/state/app-state.ts`
- `packages/local-user-data/src/result-store.ts`

Deliverables:

- History list.
- Search/filter.
- Result detail.
- Delete.
- Export.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/app-state.test.ts
pnpm vitest run packages/local-user-data/__test__/result-store.spec.ts
pnpm check-tui
```

### Milestone 5: Tags

Files likely touched:

- `apps/tui/src/screens/tags.ts`
- `apps/tui/src/screens/tag-editor.ts`
- `apps/tui/src/config.ts`
- `apps/tui/src/state/app-state.ts`
- `packages/local-user-data/src/result-store.ts`

Deliverables:

- Tag screen.
- Tag editor.
- Default tags.
- Tag filters.
- Tag comparisons.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/app-state.test.ts
pnpm vitest run apps/tui/src/__tests__/config.test.ts
pnpm check-tui
```

### Milestone 6: Stats Dashboard

Files likely touched:

- `apps/tui/src/screens/stats.ts`
- `apps/tui/src/stats/derived.ts`
- `apps/tui/src/__tests__/stats.test.ts`
- `packages/local-user-data/src/result-store.ts`

Deliverables:

- Stats tabs.
- Percentiles.
- Histograms.
- Trend analysis.
- Calendar heatmap.
- Comparisons.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/stats.test.ts
pnpm check-tui
```

### Milestone 7: Sessions

Files likely touched:

- `packages/local-user-data/src/result-store.ts`
- `apps/tui/src/screens/sessions.ts`
- `apps/tui/src/state/app-state.ts`

Deliverables:

- Session creation.
- Session progress.
- Session summary.
- Session persistence.

Verification:

```sh
pnpm vitest run packages/local-user-data/__test__/result-store.spec.ts
pnpm vitest run apps/tui/src/__tests__/app-state.test.ts
pnpm check-tui
```

### Milestone 8: Command Palette

Files likely touched:

- `apps/tui/src/screens/command-palette.ts`
- `apps/tui/src/state/commands.ts`
- `apps/tui/src/state/app-state.ts`

Deliverables:

- Fuzzy command palette.
- Contextual commands.
- Query input.
- Command execution.

Verification:

```sh
pnpm vitest run apps/tui/src/__tests__/command-palette.test.ts
pnpm check-tui
```

### Milestone 9: Aesthetic Pass

Files likely touched:

- All screen renderers.
- `apps/tui/src/spike/ansi.ts`
- Widget tests.

Deliverables:

- Consistent visual hierarchy.
- Better spacing.
- Better color roles.
- Narrow layout pass.

Verification:

```sh
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

### Milestone 10: Docs And Release Readiness

Files likely touched:

- `apps/tui/README.md`
- `docs/TUI_USER_GUIDE.md`
- `docs/TUI_MAJOR_OVERHAUL_PLAN.md`

Deliverables:

- User guide.
- Updated CLI help.
- Final QA checklist.

Verification:

```sh
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

## Risks And Mitigations

### Risk: App State Becomes Too Large

Mitigation:

- Split screen-specific reducers.
- Keep command layer separate.
- Keep renderers pure.

### Risk: SQLite Store File Becomes Too Large Or Slow

Mitigation:

- Add indexes early.
- Query only needed columns.
- Limit default history lists.
- Cache expensive derived stats in memory per refresh, not in renderers.

### Risk: Terminal Layout Regressions

Mitigation:

- Add render tests at 40, 80, and 120 columns.
- Build shared widgets.
- Avoid ad hoc string formatting in every screen.

### Risk: Tag Editing Before Save Is Awkward

Mitigation:

- Save result immediately with default tags.
- Edit saved result tags after save.
- Show disabled message if storage unavailable.

### Risk: Command Palette Becomes A Second App

Mitigation:

- Back it with shared command definitions.
- Keep palette to search and execute.
- Do not duplicate settings screens inside it.

### Risk: Too Much In One Commit

Mitigation:

- Follow milestones.
- Run focused tests after each phase.
- Commit each phase separately.

## Open Design Decisions

Resolved by implementation:

1. Should the default first screen be `dashboard` or keep `menu` with dashboard content?
2. Should sessions be part of the first overhaul release or a second release?
3. Should tag prompt after test be opt-in or enabled by default?
4. Should deleting a result also remove its XP event and decrement activity day totals, or should deletion be logical only?
5. Should export write files directly from interactive mode or only print/copy paths from CLI commands?
6. Should replay be animated in the first version or start as static event inspection?

Implementation choices: dashboard is the first screen; sessions are included; tag prompt is configurable and off by default; result deletion rebuilds local derived state; exports work from both interactive and CLI paths; replay starts as static event inspection.

## Initial Implementation Recommendation

Start with Milestone 1 and Milestone 2.

Reason:

- History, tags, stats, sessions, and command palette all need better data access and better rendering primitives.
- Adding UI first would duplicate formatting code and make later refactors larger.
- Data/query changes are easier to test thoroughly before interactive behavior depends on them.

After Milestone 2, implement dashboard/navigation, then history/detail, then tags, then stats. Sessions should come after stats because session summaries reuse aggregate stats and charts.

## Implementation Record

This plan has been implemented through the testing strategy and release-readiness pass on branch `feature/tui-overhaul-plan`.

Verified checkpoints:

- `74acf3861` Expand local result query APIs.
- `709d26ade` Add reusable TUI widgets.
- `85c60cff9` Add TUI dashboard navigation shell.
- `69c7d73e9` Add interactive TUI history browser.
- `5223e18c6` Add first-class TUI tag management.
- `8b7cebd38` Add rich TUI stats dashboard.
- `39ea923d3` Add persistent TUI session mode.
- `2adf35378` Overhaul TUI command palette.
- `317e4ab33` Add TUI result actions and replay view.
- `75794b31a` Add interactive TUI settings screen.
- `a889b17fd` Add TUI custom text and quote library.
- `1e2480e9f` Add TUI data export actions.
- `3ae36044e` Improve TUI terminal compatibility.
- `6216c754d` Update TUI documentation and help.
- `bb279fed2` Expand TUI overhaul test coverage.

Current user-facing docs:

- `README.md`: repository-level overview.
- `apps/tui/README.md`: package and release usage.
- `docs/TUI_USER_GUIDE.md`: interactive user guide.

Current verification gates:

```sh
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

Remaining post-implementation work belongs in normal issues or follow-up plans, not this original implementation plan.
