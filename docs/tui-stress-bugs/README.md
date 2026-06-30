# Monkeytype TUI Stress Test Bug Reports

Date: 2026-06-30

Scope: delegated stress testing of interactive flow, data/stats/history, terminal/Unicode, library/tags/sessions, CLI/package/config, and malformed/boundary inputs.

## Confirmed Bugs

| ID | Title | Severity | Status |
| --- | --- | --- | --- |
| BUG-001 | CLI options consume following flags as values | High | Fixed |
| BUG-002 | CLI action flags silently ignore conflicting actions | Medium | Fixed |
| BUG-003 | Config action combinations silently skip requested actions | Medium | Fixed |
| BUG-004 | Non-interactive self-test emits ANSI screen controls | Low | Fixed |
| BUG-005 | Invalid custom text save inputs print raw stack traces | Medium | Fixed |
| BUG-006 | Text-entry backspace corrupts multi-code-unit graphemes | Medium | Fixed |

## No Confirmed Bugs

- Interactive basics: startup, menu navigation, test lifecycle, redo/continue, quit, help, command palette.
- Data/stats/history: persistence, aggregates, history filters, exports, tags, chart toggles, empty states.

