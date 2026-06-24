# TUI-Only Conversion Plan

## Goal

Convert this repository from the current web/backend/TUI monorepo into a TUI-only Monkeytype app.

The end state should preserve the single-user terminal app and remove every web-only, backend-only, cloud-only, browser-only, and release-pipeline-only part that is not used by the TUI.

This plan is based on the current TUI dependency closure:

```text
apps/tui
packages/typing-core
packages/local-user-data
packages/terminal-assets
packages/tsup-config
packages/typescript-config
```

The TUI currently imports only:

```text
@monkeytype/typing-core
@monkeytype/local-user-data
@monkeytype/terminal-assets
```

It does not import the frontend, backend, contracts, schemas, funbox package, or util package.

## Definition Of Done

The conversion is complete when all of these are true:

- `pnpm install` succeeds from a clean checkout.
- `pnpm check-tui` succeeds.
- `pnpm test-tui` succeeds.
- `pnpm build-tui` succeeds.
- `pnpm lint-tui` succeeds.
- `pnpm smoke-tui` succeeds.
- `pnpm smoke-tui-package` succeeds.
- Running `pnpm dev-tui` starts the interactive terminal app.
- Running the built package from outside the repo can load language, quote, and theme assets.
- No retained source imports or reads from `frontend`, `backend`, `@monkeytype/schemas`, `@monkeytype/contracts`, `@monkeytype/funbox`, or `@monkeytype/util`.
- No retained scripts, docs, CI jobs, or release scripts describe the browser app, Firebase backend, Docker deployment, Storybook, or web asset validation as active project functionality.
- The package graph contains only TUI-required workspace packages.

Useful final audit commands:

```sh
pnpm --filter @monkeytype/tui... list --depth -1
rg -n "frontend|backend|storybook|firebase|mongo|redis|express|vite|solid-js|tailwind|stylelint|docker|sentry|recaptcha|cloudflare"
rg -n "@monkeytype/(schemas|contracts|funbox|util|release|frontend|backend)"
rg -n "frontend/static|frontend/src|backend/src|packages/schemas|packages/contracts"
```

## Recommended End-State Layout

```text
apps/
  tui/

packages/
  local-user-data/
  terminal-assets/
  tsup-config/
  typescript-config/
  typing-core/

docs/
  CONTRIBUTING.md
  LANGUAGES.md
  QUOTES.md
  THEMES.md
  SECURITY.md
  TUI_ONLY_CONVERSION_PLAN.md
```

The exact docs set can be smaller, but retained docs should describe the TUI app only.

## Keep

Keep these directories as active runtime/build code:

- `apps/tui`
- `packages/typing-core`
- `packages/local-user-data`
- `packages/terminal-assets`
- `packages/tsup-config`
- `packages/typescript-config`

Keep these root files, simplified:

- `package.json`
- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
- `turbo.json`
- `.nvmrc`
- `.oxlintrc.json`
- `.oxfmtrc.json`
- `.gitignore`
- `.github`
- `README.md`
- `AGENTS.md`
- `CLAUDE.md`

## Remove

Remove these after assets and configs no longer depend on them:

- `frontend`
- `frontend/storybook`
- `backend`
- `docker`
- `packages/contracts`
- `packages/schemas`
- `packages/funbox`
- `packages/util`
- `packages/release`
- `packages/oxlint-config`, if root/package lint config is inlined or replaced.

## Important Asset Coupling

The main blocker to deleting `frontend` is asset loading.

Current TUI asset paths still point at web-owned files:

- `frontend/static/languages`
- `frontend/static/quotes`
- `frontend/static/themes`
- `frontend/static/layouts`
- `frontend/src/ts/constants/themes.ts`

Current coupling locations:

- `packages/terminal-assets/src/paths.ts`
- `packages/terminal-assets/src/themes.ts`
- `packages/terminal-assets/src/layouts.ts`
- `packages/terminal-assets/__test__/assets.spec.ts`
- `apps/tui/scripts/copy-assets.mjs`
- `apps/tui/src/cli.ts`

Recommended TUI-owned asset root:

```text
packages/terminal-assets/assets/
  languages/
  quotes/
  themes.json
```

Optional, only if the TUI will actually use keyboard layouts:

```text
packages/terminal-assets/assets/layouts/
```

Avoid keeping browser CSS themes unless there is a concrete terminal runtime use for them.

## Asset Policy

Use a strict runtime policy by default.

Keep:

- Language word lists.
- Quote files.
- Terminal theme color data.

Remove:

- Browser theme CSS files.
- Layout JSON files, unless the TUI gains real layout/keymap behavior before the cleanup.
- Images, fonts, sounds, ads, challenge assets, funbox CSS, and all other browser static files.

Reasoning:

- The TUI currently uses language data, quote data, and theme colors.
- The TUI does not use browser CSS theme files at runtime.
- The TUI does not use keyboard layout files at runtime.
- `TuiConfig.layout` currently exists but is not behaviorally wired.

If future layout support is desired, implement it first, add tests, and then preserve only the layout data that the TUI consumes.

## Phase 1: Rehome Runtime Assets

### 1. Create TUI-Owned Asset Directories

Create:

```text
packages/terminal-assets/assets/languages/
packages/terminal-assets/assets/quotes/
```

Move:

```text
frontend/static/languages/* -> packages/terminal-assets/assets/languages/
frontend/static/quotes/*    -> packages/terminal-assets/assets/quotes/
```

Use `git mv` so history is preserved where possible.

### 2. Convert Theme Constants To Terminal-Owned Data

Do not keep `frontend/src/ts/constants/themes.ts` as-is.

Current issue:

- It imports `@monkeytype/schemas/configs`.
- It imports `zod`.
- `packages/terminal-assets/src/themes.ts` parses the TypeScript source text with regex.

Recommended replacement:

```text
packages/terminal-assets/assets/themes.json
```

Shape:

```json
{
  "serika_dark": {
    "bg": "#323437",
    "main": "#e2b714",
    "caret": "#e2b714",
    "sub": "#646669",
    "subAlt": "#2c2e31",
    "text": "#d1d0c5",
    "error": "#ca4754",
    "errorExtra": "#7e2a33",
    "colorfulError": "#ca4754",
    "colorfulErrorExtra": "#7e2a33"
  }
}
```

Drop `hasCss` and `cssPath` if browser CSS is removed.

Update `packages/terminal-assets/src/themes.ts`:

- Load JSON, not TypeScript source.
- Validate with a small local validator or simple runtime checks.
- Export `TerminalTheme` without CSS fields, or keep `hasCss: false` only if needed for compatibility.
- Remove `loadThemeCss`.
- Remove CSS directory checks.

Suggested final type:

```ts
export type TerminalTheme = {
  name: string;
  bg: string;
  main: string;
  caret: string;
  sub: string;
  subAlt: string;
  text: string;
  error: string;
  errorExtra: string;
  colorfulError: string;
  colorfulErrorExtra: string;
};
```

### 3. Remove Layout Assets Unless Implemented

If taking the strict TUI-only route:

- Delete `packages/terminal-assets/src/layouts.ts`.
- Stop exporting layouts from `packages/terminal-assets/src/index.ts`.
- Remove layout tests from `packages/terminal-assets/__test__/assets.spec.ts`.
- Remove `TuiConfig.layout` from `apps/tui/src/config.ts`.
- Remove layout-related docs/help text if any.
- Do not copy `frontend/static/layouts`.

If keeping layouts:

- Move `frontend/static/layouts` to `packages/terminal-assets/assets/layouts`.
- Keep `packages/terminal-assets/src/layouts.ts`.
- Add a real TUI feature or test that proves the runtime uses layouts.

Recommended choice: remove for now.

### 4. Update Asset Path Resolution

Update `packages/terminal-assets/src/paths.ts`.

Current repo fallback:

```text
repoRoot/frontend/static
```

Recommended repo fallback:

```text
repoRoot/packages/terminal-assets/assets
```

Retain `MONKEYTYPE_TUI_ASSETS_DIR` for packaged builds.

Suggested path model:

```ts
export type AssetPaths = {
  repoRoot: string;
  assetRoot: string;
  languages: string;
  quotes: string;
  themes: string;
};
```

Packaged layout:

```text
apps/tui/dist/assets/
  languages/
  quotes/
  themes.json
```

Validation should require only the retained assets.

### 5. Update Build Asset Copy

Update `apps/tui/scripts/copy-assets.mjs`.

Current source:

```text
frontend/static/*
frontend/src/ts/constants/themes.ts
```

Recommended source:

```text
packages/terminal-assets/assets/*
```

The script should copy:

```text
languages/
quotes/
themes.json
```

Do not copy:

```text
themes/
layouts/
theme-constants/
```

unless those assets are intentionally kept.

### 6. Update Asset Tests

Update `packages/terminal-assets/__test__/assets.spec.ts`:

- Expect paths under `packages/terminal-assets/assets`, not `frontend/static`.
- Validate languages load.
- Validate quote languages load.
- Validate themes load from JSON.
- Remove `loadThemeCss` tests.
- Remove layout tests if layouts are removed.
- Keep broad "all retained assets load" coverage.

Suggested assertions:

- `listLanguages()` contains `english`.
- `loadLanguage("english")` returns expected first words.
- `listQuoteLanguages()` contains `english`.
- `pickQuote({ language: "english", lengthGroup: 0 })` returns a short quote.
- `listThemes()` contains `serika_dark`.
- `loadTheme("serika_dark")` contains expected colors.
- Invalid language, quote language, and theme names throw `AssetValidationError`.

## Phase 2: Remove Dead TUI Config And APIs

Remove fields that are not used by the TUI runtime.

Current likely removals:

- `quickRestart`
- `showStatusBar`
- `confirmQuit`
- `layout`, if layouts are removed.

Files to update:

- `apps/tui/src/config.ts`
- `apps/tui/src/__tests__/config.test.ts`
- Any settings/menu/help screen that displays these options.
- Any README/docs that describe these settings.

Keep fields that affect behavior or persistence:

- `language`
- `mode`
- `words`
- `time`
- `quoteLength`
- `punctuation`
- `numbers`
- `difficulty`
- `stopOnError`
- `blindMode`
- `lazyMode`
- `funbox`
- `theme`
- `customTextName`
- `favoriteQuotesOnly`
- `practiceMissed`
- `practiceResultId`
- `resultSaving`

After this phase, exported config should match real TUI behavior.

## Phase 3: Delete Web And Backend Packages

Delete directories:

```text
frontend
backend
docker
packages/contracts
packages/schemas
packages/funbox
packages/util
packages/release
```

Delete `packages/oxlint-config` only after `.oxlintrc.json` no longer extends it.

Expected impact:

- Removes Firebase/auth/account UI.
- Removes backend API, MongoDB, Redis, BullMQ, cron jobs, admin scripts.
- Removes SolidJS/legacy browser frontend.
- Removes Storybook.
- Removes browser asset validation.
- Removes web release automation.
- Removes web funbox metadata/CSS/frontend behavior package.

TUI already has its own terminal-safe funbox subset in:

```text
apps/tui/src/modes/funbox.ts
```

Do not keep `packages/funbox` unless the TUI imports it and tests prove the dependency is useful.

## Phase 4: Simplify Workspace And Root Scripts

### `pnpm-workspace.yaml`

Current workspace includes:

```yaml
packages:
  - apps/*
  - frontend
  - backend
  - packages/*
  - frontend/storybook
```

Recommended:

```yaml
packages:
  - apps/*
  - packages/*
```

Review `onlyBuiltDependencies`.

Likely remove web/backend native deps:

- `@firebase/util`
- `@fortawesome/fontawesome-free`
- `@sentry/cli`
- `bcrypt`
- `core-js`
- `cpu-features`
- `msgpackr-extract`
- `protobufjs`
- `re2`
- `ssh2`

Keep only dependencies still required by the TUI build/test chain. `esbuild` may still be needed through `tsup`.

### Root `package.json`

Remove scripts for:

- frontend lint/build/test/dev/start.
- backend lint/build/test/dev/start.
- Storybook.
- Docker.
- web release/hotfix.
- web asset validation.
- stylelint, if CSS/SCSS is fully removed.

Keep or simplify scripts:

```json
{
  "scripts": {
    "preinstall": "npx only-allow pnpm",
    "full-check": "pnpm check-tui && pnpm smoke-tui-package",
    "prepare": "husky install",
    "pre-commit": "lint-staged",
    "lint": "turbo run lint",
    "lint-tui": "turbo run lint --filter @monkeytype/tui",
    "build": "turbo run build",
    "build-tui": "turbo run build --filter @monkeytype/tui",
    "check-tui": "turbo run lint build test --filter @monkeytype/tui...",
    "test": "turbo run test",
    "test-tui": "turbo run test --filter @monkeytype/tui",
    "dev": "turbo run dev --force --filter @monkeytype/tui",
    "dev-tui": "turbo run dev --force --filter @monkeytype/tui",
    "smoke-tui": "pnpm --filter @monkeytype/tui smoke",
    "smoke-tui-package": "pnpm --filter @monkeytype/tui package-smoke",
    "release-tui": "pnpm check-tui && pnpm smoke-tui-package && npm publish ./apps/tui --access public",
    "release-tui-dry": "pnpm check-tui && pnpm smoke-tui-package && npm publish ./apps/tui --access public --dry-run",
    "format-check": "oxfmt . --check",
    "format-fix": "oxfmt .",
    "knip": "knip",
    "update-oxc": "pnpm up -D -r oxlint@latest oxfmt@latest oxlint-tsgolint@latest"
  }
}
```

Remove root dev dependencies that become unused:

- `@monkeytype/release`
- `caniuse-lite`
- `conventional-changelog`, unless release notes still use it.
- `stylelint`
- `stylelint-config-standard`
- `stylelint-config-standard-scss`
- `yaml`, unless retained tooling still imports it.
- `@vitest/coverage-v8`, unless coverage remains configured.

Review whether to keep:

- `@commitlint/*`
- `husky`
- `lint-staged`
- `knip`
- `prettier`

These are project hygiene tools, not web-only by themselves.

Update `lint-staged`:

- Remove CSS/SCSS stylelint entry if CSS/SCSS is gone.
- Keep `oxfmt`.
- Keep `oxlint --type-aware --type-check`.

### `turbo.json`

Remove tasks specific to:

- `@monkeytype/frontend`
- `@monkeytype/backend`
- Storybook.
- Web asset checks.
- Stylelint.
- Backend env vars.
- Frontend env vars.

Recommended task shape:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "parallel": {
      "dependsOn": ["^parallel"]
    },
    "lint": {
      "dependsOn": ["^parallel", "^build"]
    },
    "lint-fast": {
      "dependsOn": ["^parallel", "^build"]
    },
    "ts-check": {
      "dependsOn": ["^parallel"]
    },
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["^build"],
      "cache": false
    },
    "dev": {
      "dependsOn": ["^build"],
      "persistent": true,
      "cache": false
    },
    "start": {
      "dependsOn": ["build"]
    }
  }
}
```

Consider removing `globalDependencies: [".env"]` if the TUI does not use `.env`.

## Phase 5: Simplify Lint, Format, And Static Analysis

### `.oxlintrc.json`

Current root config extends:

```text
./packages/oxlint-config/index.jsonc
```

Before deleting `packages/oxlint-config`, either:

- Inline the small shared config into `.oxlintrc.json`.
- Or rely on package-level oxlint defaults.

Keep AGENTS requirement:

```sh
pnpm oxlint --type-aware --type-check
```

When running direct lint:

```sh
pnpm oxlint --type-aware --type-check --format agent
```

### `.oxfmtrc.json`

Remove frontend Tailwind/TSX-specific overrides that point at:

```text
frontend/src/styles/tailwind.css
```

The TUI does not need Tailwind formatting.

### `knip.json`

Remove projects for:

- `frontend`
- `backend`
- `frontend/storybook`
- deleted packages.

Retain:

- `apps/tui`
- retained packages.

### `.gitignore` And `.dockerignore`

Remove stale web/backend entries:

- Firebase config ignores.
- frontend build output.
- backend build output if package deleted.
- Docker-specific ignores.
- Cloudflare/Sentry/env examples that only applied to web/backend.

Keep:

- `node_modules`
- `dist`
- `.turbo`
- coverage if retained.
- OS/editor ignores.

## Phase 6: Rewrite CI For TUI Only

### Main CI

Replace the current multi-job web/backend/package/TUI workflow with a TUI-only workflow.

Recommended jobs:

- Linux x64 full check.
- macOS latest full check.
- Optional Linux arm64 if GitHub runner availability/cost is acceptable.

Recommended commands:

```sh
pnpm install
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

CI should no longer:

- Create Firebase config stubs.
- Run frontend lint/build/test.
- Run backend lint/build/test.
- Run anti-cheat path checks.
- Run Storybook.
- Run stylelint.
- Run web asset validation.
- Sparse-checkout `frontend`.

Path filters can be much simpler:

```yaml
tui-src:
  - "apps/tui/**/*"
  - "packages/typing-core/**/*"
  - "packages/terminal-assets/**/*"
  - "packages/local-user-data/**/*"
  - "packages/tsup-config/**/*"
  - "packages/typescript-config/**/*"
  - "package.json"
  - "pnpm-lock.yaml"
  - "pnpm-workspace.yaml"
  - "turbo.json"
  - ".github/workflows/monkey-ci.yml"
```

### Delete Web Deployment Workflows

Delete workflows that publish Docker images or deploy web/backend services.

Likely removal:

```text
.github/workflows/publish-docker-images.yml
```

Review remaining workflows for web labels, stale frontend/backend paths, and release assumptions.

## Phase 7: Rewrite Docs

### Root README

Rewrite `README.md` as the TUI app README.

It should include:

- What Monkeytype TUI is.
- Requirements: Node 24, pnpm 10.
- Development setup.
- `pnpm dev-tui`.
- `pnpm build-tui`.
- `pnpm test-tui`.
- `pnpm smoke-tui-package`.
- Where local data is stored.
- Supported platforms: Linux and macOS, including Apple Silicon.
- Explicit non-goals: accounts, cloud sync, public leaderboards, web UI.

Consider promoting content from:

```text
apps/tui/README.md
```

### TUI README

Keep `apps/tui/README.md` package-focused.

It should describe:

- CLI command.
- Published package usage.
- Config file path.
- Data file path.
- Keybindings.
- Menus.
- Supported test types.

### Remove Or Rewrite Docs

Delete or rewrite web/backend docs:

- `docs/SELF_HOSTING.md`
- `docs/CONTRIBUTING_ADVANCED.md`
- `docs/FONTS.md`
- `docs/TUI_PORT_PLAN.md`, once obsolete.

Update asset docs:

- `docs/LANGUAGES.md`
- `docs/QUOTES.md`
- `docs/THEMES.md`

These should point to:

```text
packages/terminal-assets/assets
```

not:

```text
frontend/static
packages/schemas
frontend/src/ts/constants
```

Delete `docs/LAYOUTS.md` if layout assets are removed.

Keep and lightly update:

- `docs/SECURITY.md`
- `docs/CODE_OF_CONDUCT.md`
- `docs/CONTRIBUTING.md`
- `docs/CONTRIBUTING_BASIC.md`, if still useful.

### Contributor Instructions

Update:

- `AGENTS.md`
- `CLAUDE.md`

Remove web-specific instructions:

- SolidJS migration.
- Tailwind CSS.
- FontAwesome usage.
- Legacy vanilla frontend code.
- frontend/backend commands.

Add TUI-specific instructions:

- Single test file command: `pnpm vitest run path/to/test.ts`.
- Use `pnpm oxlint --type-aware --type-check` for type-aware checking.
- Use `--format agent` with oxlint.
- TUI source is TypeScript under `apps/tui/src`.
- Shared runtime packages are under `packages`.
- Do not introduce browser, DOM, Firebase, backend API, or network dependencies.

## Phase 8: Regenerate Dependency State

After deleting packages and editing package manifests:

```sh
pnpm install
```

Then inspect:

```sh
pnpm --filter @monkeytype/tui... list --depth -1
pnpm list -r --depth -1
```

Expected workspace packages:

```text
monkeytype
@monkeytype/tui
@monkeytype/local-user-data
@monkeytype/terminal-assets
@monkeytype/typing-core
@monkeytype/tsup-config
@monkeytype/typescript-config
```

No deleted package should appear in:

- `pnpm-lock.yaml`
- `node_modules/.pnpm-workspace-state-v1.json`
- `pnpm list -r`
- package manifests.

## Phase 9: Verification

Run in this order:

```sh
pnpm install
pnpm test-tui
pnpm build-tui
pnpm lint-tui
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

Run package-specific tests:

```sh
pnpm --filter @monkeytype/typing-core test
pnpm --filter @monkeytype/terminal-assets test
pnpm --filter @monkeytype/local-user-data test
pnpm --filter @monkeytype/tui test
```

Run source-mode asset fallback:

```sh
rm -rf apps/tui/dist
pnpm --filter @monkeytype/tui dev -- --no-config --self-test --words 5 --color-mode none
```

Run built-mode asset loading:

```sh
pnpm build-tui
pnpm --filter @monkeytype/tui start -- --no-config --self-test --words 5 --color-mode none
```

Run package smoke from outside the repo:

```sh
pnpm smoke-tui-package
```

Manual interactive check:

```sh
pnpm dev-tui
```

Verify:

- Main menu opens.
- Typing test starts.
- Word/time/quote modes produce different test behavior.
- Repeating a mode randomizes content.
- `q` exits cleanly.
- Results persist across sessions.
- Stats screen shows cumulative history.
- Theme selection still works.

## Phase 10: Final Search Audit

The final search audit should prove the repo is TUI-only.

Commands:

```sh
rg -n "frontend|backend|storybook|firebase|mongo|redis|bullmq|express|vite|solid-js|tailwind|stylelint|docker|sentry|recaptcha|cloudflare"
rg -n "@monkeytype/(schemas|contracts|funbox|util|release|frontend|backend)"
rg -n "frontend/static|frontend/src|backend/src|packages/schemas|packages/contracts|packages/funbox|packages/util"
rg -n "window|document|localStorage|indexedDB|serviceWorker|navigator\\."
```

Expected remaining matches:

- Historical notes in this plan, if kept.
- Maybe `navigator` only if dependency text appears in lockfile.
- No active source/config/docs should instruct users to run or maintain web/backend functionality.

If this plan itself becomes the only source of deleted path names, keep it as migration history or archive it after the conversion PR lands.

## Suggested PR Split

This can be one large PR, but review will be easier as a sequence:

1. Asset rehome and terminal theme JSON conversion.
2. Remove unused TUI asset/config APIs.
3. Delete frontend/backend/web packages.
4. Simplify workspace, root scripts, lockfile, and tooling.
5. Rewrite CI.
6. Rewrite docs.

Each PR should keep `pnpm check-tui` green.

## Risks And Mitigations

### Risk: Packaged TUI Cannot Find Assets

Mitigation:

- Keep `MONKEYTYPE_TUI_ASSETS_DIR`.
- Test both source-mode and built/package-mode asset loading.
- Ensure `apps/tui/package.json` includes `dist` and the build copies assets into `dist/assets`.

### Risk: Theme Conversion Drops Data

Mitigation:

- Write a one-time conversion script or careful mechanical transform.
- Compare theme counts before and after.
- Spot-check `serika_dark`, `9009`, and themes with 8-digit hex colors.
- Keep tests for uncommon hex forms.

### Risk: Deleting Schemas Removes Useful Validation

Mitigation:

- Add local validation in `terminal-assets`.
- Keep validation focused on terminal runtime data, not web config enums.
- Add tests for invalid/missing asset shapes.

### Risk: Removing Layouts Regrets Future Feature Work

Mitigation:

- The files can be recovered from git history.
- If layout display becomes a near-term TUI feature, implement usage first and retain only needed data.

### Risk: Docs Or CI Still Mention Web App

Mitigation:

- Run final `rg` audit.
- Treat remaining web/backend mentions as blockers unless they are explicit migration-history notes.

### Risk: Lockfile Churn Hides Real Problems

Mitigation:

- Delete packages and edit manifests before running `pnpm install`.
- Review `pnpm-lock.yaml` for deleted importer entries.
- Run `pnpm list -r --depth -1`.

## Open Decisions

1. Remove layouts now, or implement real TUI layout/keymap behavior first?
2. Drop browser theme CSS completely, or keep it only as historical asset data?
3. Keep this migration plan after completion, or remove/archive it once the repo is TUI-only?

Recommended answers:

1. Remove layouts now.
2. Drop browser theme CSS.
3. Keep this plan until the conversion is merged, then replace it with normal TUI maintainer docs.
