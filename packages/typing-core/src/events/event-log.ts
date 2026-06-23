import type { EngineEvent, EventLog } from "./types.js";

export function appendEvent(log: EventLog, event: EngineEvent): EventLog {
  return [...log, event];
}

export function inputEvents(
  log: EventLog,
): Extract<EngineEvent, { type: "inputAccepted" }>[] {
  return log.filter(
    (event): event is Extract<EngineEvent, { type: "inputAccepted" }> =>
      event.type === "inputAccepted",
  );
}
