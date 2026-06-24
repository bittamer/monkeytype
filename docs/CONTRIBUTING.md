# Contributing

Monkeytype is now a TUI-only TypeScript workspace.

## Setup

```sh
pnpm install
pnpm dev-tui
```

Useful checks:

```sh
pnpm test-tui
pnpm build-tui
pnpm lint-tui
pnpm check-tui
pnpm smoke-tui
pnpm smoke-tui-package
pnpm format-check
```

Single test file:

```sh
pnpm vitest run path/to/test.ts
```

Type-aware checks use oxlint:

```sh
pnpm oxlint --type-aware --type-check --format agent
```

Do not use `tsc` as the project typecheck command.

## Workspace

- `apps/tui`: CLI and terminal UI
- `packages/typing-core`: typing engine and stats
- `packages/terminal-assets`: languages, quotes, themes
- `packages/local-user-data`: local result storage
- `packages/tsup-config`: shared build config
- `packages/typescript-config`: shared TypeScript config

Do not add DOM, web UI, cloud auth, backend API, or runtime network dependencies.

## Pull Requests

Use Conventional Commits in PR titles:

- `feat`: new feature
- `impr`: improvement
- `fix`: bug fix
- `docs`: documentation
- `style`: formatting only
- `refactor`: internal code change
- `perf`: performance
- `test`: tests
- `build`: build system or dependencies
- `ci`: CI
- `revert`: revert
- `chore`: other

Examples:

- `feat: add custom theme picker (@username)`
- `impr(quotes): add spanish quotes (@username)`
- `fix(tui): preserve stats after repeat (@username)`

## Asset Contributions

- Languages: [LANGUAGES.md](./LANGUAGES.md)
- Quotes: [QUOTES.md](./QUOTES.md)
- Themes: [THEMES.md](./THEMES.md)

Run this after asset edits:

```sh
pnpm --filter @monkeytype/terminal-assets test
```

## Guidelines

Languages:

- Keep JSON valid.
- Use lowercase underscore filenames.
- Include at least 200 words for a base list.
- Avoid slurs and explicit terms.
- Set `orderedByFrequency` only when the list is frequency ordered.
- Set `rightToLeft`, `joiningScript`, and `bcp47` when applicable.

Quotes:

- Avoid unlawful, abusive, obscene, or libelous text.
- Avoid duplicates.
- Keep `length` equal to `text.length`.
- Keep IDs unique.
- Include translations/context in the PR for non-English quotes.

Themes:

- Use valid hex colors only.
- Keep contrast readable in a terminal.
- Add only terminal theme color data. CSS theme files are not used.
