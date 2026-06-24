# Languages

Language word lists live in:

```text
packages/terminal-assets/assets/languages
```

Each `*.json` file is discovered automatically. There is no schema enum or
separate constants file to update.

## Filename

Use lowercase underscores:

- `language.json`
- `language_1k.json`
- `language_10k.json`
- `code_example.json`

The base file should contain at least 200 words.

## Format

```json
{
  "name": "example",
  "noLazyMode": false,
  "orderedByFrequency": true,
  "rightToLeft": false,
  "joiningScript": false,
  "bcp47": "en-US",
  "words": ["one", "two", "three"]
}
```

Required:

- `name`: must match the filename without `.json`
- `words`: string array

Optional:

- `noLazyMode`
- `orderedByFrequency`
- `rightToLeft`
- `joiningScript`
- `originalPunctuation`
- `additionalAccents`
- `bcp47`
- `_comment`

## Guidelines

- Keep JSON valid.
- Use one word or token per array entry.
- Avoid slurs and explicit terms.
- Preserve natural accents and punctuation when they matter.
- Set `orderedByFrequency` only when the list is frequency ordered.
- Set `rightToLeft` and `joiningScript` for scripts that need them.
- Use a valid IETF language tag for `bcp47` when known.

## Verify

```sh
pnpm --filter @monkeytype/terminal-assets test
```
