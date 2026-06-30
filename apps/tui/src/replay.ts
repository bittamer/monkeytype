export function replayLine(event: unknown, baseAt: number): string {
  if (typeof event !== "object" || event === null) return String(event);
  const data = event as Record<string, unknown>;
  const at = typeof data["at"] === "number" ? data["at"] : 0;
  const type = typeof data["type"] === "string" ? data["type"] : "event";
  const text = typeof data["text"] === "string" ? ` ${data["text"]}` : "";
  const correct =
    typeof data["correct"] === "boolean"
      ? ` ${data["correct"] ? "ok" : "miss"}`
      : "";
  return `${Math.max(at - baseAt, 0).toFixed(0)}ms  ${type}${text}${correct}`;
}

export function replayEventAt(event: unknown): number {
  if (typeof event !== "object" || event === null) return 0;
  const at = (event as Record<string, unknown>)["at"];
  return typeof at === "number" ? at : 0;
}
