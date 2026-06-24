Be extremely concise. Sacrifice grammar for concision.
Single test file: `pnpm vitest run path/to/test.ts`
When running oxlint, always use `--format agent`.
For typechecking, use `pnpm oxlint --type-aware --type-check` instead of `tsc`.
TUI source lives in `apps/tui/src`.
Shared runtime packages live in `packages`.
Do not introduce DOM, web UI, cloud auth, backend API, or runtime network dependencies.
In plan mode, before writing up a plan, ask clarifying questions if needed. At the end of plan mode, give me unresolved questions, concise.
