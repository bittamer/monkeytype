import { graphemes } from "../unicode.js";
import { inputEvents } from "./event-log.js";
import type { CharBreakdown, CharStats, ChartData } from "./stat-types.js";
import type { EventLog } from "./types.js";

export function calculateWpm(
  charCount: number,
  durationSeconds: number,
): number {
  if (durationSeconds <= 0) return 0;
  return roundTo2(charCount / 5 / (durationSeconds / 60));
}

export function calculateCharStats(
  targetText: string,
  inputText: string,
  partialCurrentWordCounts = false,
): CharStats {
  const breakdown = calculateCharBreakdown(
    targetText,
    inputText,
    partialCurrentWordCounts,
  );
  return {
    correct: breakdown.correct,
    incorrect: breakdown.incorrect,
    extra: breakdown.extra,
    missed: breakdown.missed,
  };
}

export function calculateCharBreakdown(
  targetText: string,
  inputText: string,
  partialCurrentWordCounts = false,
): CharBreakdown {
  const normalizedTargetText = targetText.normalize("NFC");
  const normalizedInputText = inputText.normalize("NFC");
  const target = graphemes(normalizedTargetText);
  const input = graphemes(normalizedInputText);
  let allCorrect = 0;
  let incorrect = 0;

  for (let index = 0; index < Math.min(target.length, input.length); index++) {
    if (input[index] === target[index]) {
      allCorrect++;
    } else {
      incorrect++;
    }
  }

  const correct = correctWordChars(
    normalizedTargetText,
    normalizedInputText,
    partialCurrentWordCounts,
  );

  return {
    correct,
    incorrect,
    extra: Math.max(input.length - target.length, 0),
    missed: partialCurrentWordCounts
      ? 0
      : Math.max(target.length - input.length, 0),
    allCorrect,
  };
}

export function calculateAccuracy(log: EventLog, final = false): number {
  const events = inputEvents(log);
  if (events.length === 0) return final ? 0 : 100;
  const correct = events.filter((event) => event.correct).length;
  return roundTo2((correct / events.length) * 100);
}

export function buildChartData(input: {
  log: EventLog;
  startedAt: number;
  endedAt: number;
  targetText: string;
}): ChartData {
  const events = inputEvents(input.log);
  if (events.length === 0) return { wpm: [], raw: [], errors: [] };

  const elapsedSeconds = Math.max((input.endedAt - input.startedAt) / 1000, 0);
  const boundaries = chartBoundaries(elapsedSeconds);
  const wpm: number[] = [];
  const raw: number[] = [];
  const errors: number[] = [];

  let previousBoundary: number | null = null;
  for (const elapsed of boundaries) {
    const boundary = input.startedAt + elapsed * 1000;
    const inputText = inputValueAt(input.log, boundary);
    const breakdown = calculateCharBreakdown(input.targetText, inputText, true);
    const rawCount =
      breakdown.allCorrect + breakdown.incorrect + breakdown.extra;

    wpm.push(calculateWpm(breakdown.correct, elapsed));
    raw.push(calculateWpm(rawCount, elapsed));
    errors.push(
      events.filter(
        (event) =>
          event.at <= boundary &&
          (previousBoundary === null || event.at > previousBoundary) &&
          !event.correct,
      ).length,
    );
    previousBoundary = boundary;
  }

  return { wpm, raw, errors };
}

function chartBoundaries(durationSeconds: number): number[] {
  if (durationSeconds <= 0) return [1];
  const wholeSeconds = Math.floor(durationSeconds);
  const boundaries = Array.from(
    { length: wholeSeconds },
    (_, index) => index + 1,
  );
  if (durationSeconds > wholeSeconds) {
    boundaries.push(durationSeconds);
  }
  return boundaries.length > 0 ? boundaries : [durationSeconds];
}

function inputValueAt(log: EventLog, boundary: number): string {
  let value = "";
  for (const event of log) {
    if (event.at > boundary) break;
    if ("inputValue" in event) value = event.inputValue;
  }
  return value;
}

export function buildKeyEventChartData(
  log: EventLog,
  startedAt: number,
): ChartData {
  const events = inputEvents(log);
  if (events.length === 0) return { wpm: [], raw: [], errors: [] };

  const lastEvent = events[events.length - 1] as (typeof events)[number];
  const seconds = Math.max(Math.ceil((lastEvent.at - startedAt) / 1000), 1);
  const wpm: number[] = [];
  const raw: number[] = [];
  const errors: number[] = [];

  for (let second = 1; second <= seconds; second++) {
    const boundary = startedAt + second * 1000;
    const boundaryEvents = events.filter((event) => event.at <= boundary);
    const correct = boundaryEvents.filter((event) => event.correct).length;
    const incorrect = boundaryEvents.length - correct;
    wpm.push(calculateWpm(correct, second));
    raw.push(calculateWpm(boundaryEvents.length, second));
    errors.push(incorrect);
  }

  return { wpm, raw, errors };
}

export function roundTo2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function correctWordChars(
  targetText: string,
  inputText: string,
  partialCurrentWordCounts: boolean,
): number {
  const target = graphemes(targetText.normalize("NFC"));
  const input = graphemes(inputText.normalize("NFC"));
  let correct = 0;

  for (const segment of targetWordSegments(target)) {
    const targetSegment = target.slice(segment.start, segment.end);
    const inputSegment = input.slice(segment.start, segment.end);

    if (input.length >= segment.end) {
      if (segmentsEqual(inputSegment, targetSegment)) {
        correct += targetSegment.length;
      }
      continue;
    }

    if (partialCurrentWordCounts && input.length > segment.start) {
      correct += matchingPrefixChars(targetSegment, input.slice(segment.start));
    }
    break;
  }

  return correct;
}

function targetWordSegments(
  target: readonly string[],
): { start: number; end: number }[] {
  const segments: { start: number; end: number }[] = [];
  let start = 0;
  for (let index = 0; index < target.length; index++) {
    if (!isWordSeparator(target[index] as string)) continue;
    segments.push({ start, end: index + 1 });
    start = index + 1;
  }
  if (start < target.length) {
    segments.push({ start, end: target.length });
  }
  return segments;
}

function isWordSeparator(part: string): boolean {
  return /^\s$/u.test(part);
}

function segmentsEqual(left: readonly string[], right: readonly string[]) {
  return (
    left.length === right.length &&
    left.every((part, index) => part === right[index])
  );
}

function matchingPrefixChars(
  target: readonly string[],
  input: readonly string[],
): number {
  let correct = 0;
  for (let index = 0; index < Math.min(target.length, input.length); index++) {
    if (target[index] !== input[index]) break;
    correct++;
  }
  return correct;
}
