### Description

<!-- Describe the problem, approach, and user-visible behavior. Use your own words. -->

### Checks

- [ ] Ran relevant TUI checks (`pnpm check-tui`, `pnpm smoke-tui`, `pnpm smoke-tui-package`, or narrower tests).
- [ ] Updated docs when behavior, commands, assets, or config changed.
- [ ] Adding language assets?
  - [ ] Add JSON under `packages/terminal-assets/assets/languages`.
  - [ ] Run `pnpm --filter @monkeytype/terminal-assets test`.
- [ ] Adding quotes?
  - [ ] Add JSON under `packages/terminal-assets/assets/quotes`.
  - [ ] Include translations/context in the PR when needed.
- [ ] Adding or changing themes?
  - [ ] Update `packages/terminal-assets/assets/themes.json`.
  - [ ] Check theme selection in the TUI.
- [ ] Check whether open issues are related; link them below.
- [ ] PR title follows Conventional Commits and includes GitHub username in parentheses.

Closes #
