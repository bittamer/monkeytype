const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;

export function graphemes(value: string): string[] {
  const normalized = value.normalize("NFC");
  if (segmenter === undefined) return Array.from(normalized);
  return [...segmenter.segment(normalized)].map((part) => part.segment);
}

export function cellWidth(value: string): number {
  return graphemes(value).reduce(
    (total, part) => total + graphemeCellWidth(part),
    0,
  );
}

function graphemeCellWidth(value: string): number {
  const codePoint = value.codePointAt(0);
  if (codePoint === undefined) return 0;
  if (isControl(codePoint)) return 0;
  if (/^\p{Mark}+$/u.test(value)) return 0;
  if (isWide(codePoint)) return 2;
  return 1;
}

function isControl(codePoint: number): boolean {
  return codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f);
}

function isWide(codePoint: number): boolean {
  return (
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    codePoint === 0x2329 ||
    codePoint === 0x232a ||
    (codePoint >= 0x2e80 && codePoint <= 0xa4cf) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe10 && codePoint <= 0xfe19) ||
    (codePoint >= 0xfe30 && codePoint <= 0xfe6f) ||
    (codePoint >= 0xff00 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) ||
    (codePoint >= 0x1f300 && codePoint <= 0x1faff)
  );
}
