# Themes

Terminal themes live in:

```text
packages/terminal-assets/assets/themes.json
```

The file is a JSON object keyed by theme name. There are no CSS theme files in
the TUI package.

## Format

```json
{
  "example_theme": {
    "bg": "#111111",
    "main": "#e2b714",
    "caret": "#e2b714",
    "sub": "#646669",
    "subAlt": "#222222",
    "text": "#d1d0c5",
    "error": "#ca4754",
    "errorExtra": "#7e2a33",
    "colorfulError": "#ca4754",
    "colorfulErrorExtra": "#7e2a33"
  }
}
```

Required color keys:

- `bg`
- `main`
- `caret`
- `sub`
- `subAlt`
- `text`
- `error`
- `errorExtra`
- `colorfulError`
- `colorfulErrorExtra`

Colors must be hex strings: `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa`.

## Guidelines

- Use lowercase underscores for theme names.
- Keep contrast readable in terminal truecolor and 256-color modes.
- Do not add CSS, images, fonts, or web-only theme behavior.
- Check the theme with `monkeytype-tui --theme your_theme_name`.

## Verify

```sh
pnpm --filter @monkeytype/terminal-assets test
```
