# Quotes

Quote files live in:

```text
packages/terminal-assets/assets/quotes
```

Each `*.json` file is discovered automatically. Quote lookup normalizes word-list
suffixes such as `english_10k` to `english`.

## Format

```json
{
  "language": "example",
  "groups": [
    [0, 100],
    [101, 300],
    [301, 600],
    [601, 9999]
  ],
  "quotes": [
    {
      "text": "A quote to type.",
      "source": "Source title",
      "id": 1,
      "length": 16
    }
  ]
}
```

Required:

- `language`: must match the filename without `.json`
- `groups`: quote length buckets as `[min, max]`
- `quotes`: quote array
- each quote needs `text`, `source`, `id`, and `length`

Optional quote fields:

- `britishText`
- `approvedBy`

## Guidelines

- Keep JSON valid.
- Keep IDs unique in the file.
- Keep `length` exactly equal to `text.length`.
- Avoid duplicate quotes.
- Avoid unlawful, abusive, obscene, or libelous text.
- Include translations/context in the PR for non-English quotes.

## Verify

```sh
pnpm --filter @monkeytype/terminal-assets test
```
