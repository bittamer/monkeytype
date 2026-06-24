# Basic Contributions

Use this guide for language, quote, and theme data changes.

## Fork

Fork `monkeytypegame/monkeytype`, edit files in your fork, then open a pull
request back to this repo.

## Asset Paths

- Languages: `packages/terminal-assets/assets/languages`
- Quotes: `packages/terminal-assets/assets/quotes`
- Themes: `packages/terminal-assets/assets/themes.json`

Read the focused docs before editing:

- [LANGUAGES.md](./LANGUAGES.md)
- [QUOTES.md](./QUOTES.md)
- [THEMES.md](./THEMES.md)

## Pull Request

Include:

- what you changed
- why it should be added
- translations/context for non-English quotes
- checks you ran, if any

Useful check:

```sh
pnpm --filter @monkeytype/terminal-assets test
```
