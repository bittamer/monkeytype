export function normalizeTagList(tags: readonly string[]): string[] {
  return [
    ...new Set(
      tags
        .map((tag) => tag.trim().replace(/^#+/u, "").trim().slice(0, 40))
        .filter(Boolean),
    ),
  ].slice(0, 20);
}

export function parseTagListInput(value: string): string[] {
  const parsedJson = parseJsonTagList(value);
  if (parsedJson !== null) return normalizeTagList(parsedJson);
  const parts = hasLineBreak(value)
    ? value.split(/\r?\n/u)
    : value.split(/[,\s]+/u);
  return normalizeTagList(parts);
}

export function formatTagListForEdit(tags: readonly string[]): string {
  const normalized = normalizeTagList(tags);
  if (normalized.some((tag) => /[,\s]/u.test(tag))) {
    return JSON.stringify(normalized);
  }
  return normalized.join(" ");
}

function parseJsonTagList(value: string): string[] | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return null;
    if (!parsed.every((item) => typeof item === "string")) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hasLineBreak(value: string): boolean {
  return value.includes("\n") || value.includes("\r");
}
