#!/bin/bash
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')

if [[ -z "$FILE_PATH" ]]; then
  exit 0
fi

# Only run on ts/js files
if [[ "$FILE_PATH" != *.ts && "$FILE_PATH" != *.js ]]; then
  exit 0
fi

pnpm exec oxfmt "$FILE_PATH" >&2 || true
pnpm exec oxlint --type-aware --type-check --format agent "$FILE_PATH" >&2 || true

# Run matching test file if it exists
# Map apps/tui/src/<path>/<file>.ts -> apps/tui/src/__tests__/<file>.test.ts
if [[ "$FILE_PATH" == apps/tui/src/*.ts || "$FILE_PATH" == apps/tui/src/*/*.ts ]]; then
  REL="${FILE_PATH#apps/tui/src/}"
  BASE="$(basename "${REL%.*}")"
  TEST_FILE="apps/tui/src/__tests__/${BASE}.test.ts"
  if [[ -f "$TEST_FILE" ]]; then
    pnpm vitest run "$TEST_FILE" >&2 || true
  fi
fi

# Map packages/<pkg>/src/<file>.ts -> packages/<pkg>/__test__/<file>.spec.ts
if [[ "$FILE_PATH" == packages/*/src/*.ts ]]; then
  PACKAGE_DIR="${FILE_PATH%%/src/*}"
  REL="${FILE_PATH#"$PACKAGE_DIR"/src/}"
  BASE="${REL%.*}"
  TEST_FILE="${PACKAGE_DIR}/__test__/${BASE}.spec.ts"
  if [[ -f "$TEST_FILE" ]]; then
    pnpm vitest run "$TEST_FILE" >&2 || true
  fi
fi
