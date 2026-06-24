# Monkeytype AI Coding Instructions

Make responses extremely concise. Sacrifice grammar for concision.

## Architecture

TUI-only pnpm + Turborepo workspace.

Retained apps/packages:

- `apps/tui`
- `packages/typing-core`
- `packages/terminal-assets`
- `packages/local-user-data`
- `packages/tsup-config`
- `packages/typescript-config`

## Commands

```bash
pnpm check-tui
pnpm test-tui
pnpm build-tui
pnpm lint-tui
pnpm smoke-tui
pnpm smoke-tui-package
```

Use `pnpm oxlint --type-aware --type-check` for type-aware checks. When running oxlint directly, include `--format agent`.

## Key Files

- `apps/tui/src/cli.ts`: CLI entry
- `apps/tui/src/spike/app.ts`: interactive TUI runtime
- `apps/tui/src/config.ts`: local config
- `packages/typing-core/src`: typing engine
- `packages/terminal-assets/assets`: languages, quotes, themes
- `packages/local-user-data/src`: local stats persistence
