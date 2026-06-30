import type {
  ActivityDay,
  SavedResult,
  WpmDistributionBucket,
  WpmHistoryPoint,
} from "@monkeytype/local-user-data";

export type RollingWindowSummary = {
  windowSize: number;
  currentAverage: number | null;
  previousAverage: number | null;
  change: number | null;
};

export type TrendSummary = {
  count: number;
  recent5: RollingWindowSummary;
  recent10: RollingWindowSummary;
  recent25: RollingWindowSummary;
  bestRecent: number;
  volatility: number;
  slope: number;
};

export type DistributionSummary = {
  wpm: PercentileSummary;
  accuracy: PercentileSummary;
  best: SavedResult[];
  worst: SavedResult[];
};

export type PercentileSummary = {
  median: number;
  p75: number;
  p90: number;
  p95: number;
};

export type AccuracySummary = {
  averageAccuracy: number;
  medianAccuracy: number;
  errorRate: number;
  rawSpread: number;
  byMode: StatsGroup[];
};

export type StatsGroup = {
  label: string;
  count: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  values: number[];
};

export type CalendarPoint = {
  day: string;
  value: number;
};

export function median(values: readonly number[]): number {
  return percentile(values, 0.5);
}

export function percentile(
  values: readonly number[],
  percentileValue: number,
): number {
  const finite = finiteNumbers(values).sort((left, right) => left - right);
  if (finite.length === 0) return 0;
  const clamped = Math.min(Math.max(percentileValue, 0), 1);
  const index = (finite.length - 1) * clamped;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return finite[lower] as number;
  const lowerValue = finite[lower] as number;
  const upperValue = finite[upper] as number;
  return lowerValue + (upperValue - lowerValue) * (index - lower);
}

export function movingAverage(
  values: readonly number[],
  windowSize: number,
): number[] {
  const normalizedWindow = Math.max(Math.floor(windowSize), 1);
  const finite = finiteNumbers(values);
  return finite.map((_, index) => {
    const start = Math.max(0, index - normalizedWindow + 1);
    const bucket = finite.slice(start, index + 1);
    return average(bucket);
  });
}

export function linearRegressionSlope(values: readonly number[]): number {
  const finite = finiteNumbers(values);
  if (finite.length < 2) return 0;
  const xAverage = (finite.length - 1) / 2;
  const yAverage = average(finite);
  let numerator = 0;
  let denominator = 0;
  finite.forEach((value, index) => {
    const xDelta = index - xAverage;
    numerator += xDelta * (value - yAverage);
    denominator += xDelta * xDelta;
  });
  return denominator === 0 ? 0 : numerator / denominator;
}

export function volatility(values: readonly number[]): number {
  const finite = finiteNumbers(values);
  if (finite.length < 2) return 0;
  const avg = average(finite);
  const variance =
    finite.reduce((total, value) => total + (value - avg) ** 2, 0) /
    finite.length;
  return Math.sqrt(variance);
}

export function histogram(
  values: readonly number[],
  bucketSize: number,
): WpmDistributionBucket[] {
  const finite = finiteNumbers(values);
  const normalizedBucketSize = Math.max(Math.floor(bucketSize), 1);
  if (finite.length === 0) return [];
  const minBucket =
    Math.floor(Math.min(...finite) / normalizedBucketSize) *
    normalizedBucketSize;
  const maxBucket =
    Math.floor(Math.max(...finite) / normalizedBucketSize) *
    normalizedBucketSize;
  const buckets: WpmDistributionBucket[] = [];
  for (
    let start = minBucket;
    start <= maxBucket;
    start += normalizedBucketSize
  ) {
    const end = start + normalizedBucketSize;
    buckets.push({
      label: `${start}-${end - 1}`,
      min: start,
      max: end,
      count: finite.filter((value) => value >= start && value < end).length,
    });
  }
  return buckets;
}

export function rollingWindowSummary(
  values: readonly number[],
  windowSize: number,
): RollingWindowSummary {
  const finite = finiteNumbers(values);
  const normalizedWindow = Math.max(Math.floor(windowSize), 1);
  const current = finite.slice(-normalizedWindow);
  const previous = finite.slice(
    Math.max(0, finite.length - normalizedWindow * 2),
    Math.max(0, finite.length - normalizedWindow),
  );
  const currentAverage = current.length === 0 ? null : average(current);
  const previousAverage = previous.length === 0 ? null : average(previous);
  return {
    windowSize: normalizedWindow,
    currentAverage,
    previousAverage,
    change:
      currentAverage === null || previousAverage === null
        ? null
        : currentAverage - previousAverage,
  };
}

export function buildTrendSummary(
  history: readonly WpmHistoryPoint[],
): TrendSummary {
  const values = history.map((point) => point.wpm);
  const recent = values.slice(-25);
  return {
    count: values.length,
    recent5: rollingWindowSummary(values, 5),
    recent10: rollingWindowSummary(values, 10),
    recent25: rollingWindowSummary(values, 25),
    bestRecent: recent.length === 0 ? 0 : Math.max(...recent),
    volatility: volatility(values),
    slope: linearRegressionSlope(values),
  };
}

export function buildDistributionSummary(
  results: readonly SavedResult[],
): DistributionSummary {
  const sortedByWpm = [...results].sort(
    (left, right) =>
      right.result.wpm - left.result.wpm ||
      right.result.accuracy - left.result.accuracy,
  );
  const wpms = results.map((saved) => saved.result.wpm);
  const accuracies = results.map((saved) => saved.result.accuracy);
  return {
    wpm: percentileSummary(wpms),
    accuracy: percentileSummary(accuracies),
    best: sortedByWpm.slice(0, 5),
    worst: sortedByWpm.slice(-5).reverse(),
  };
}

export function percentileSummary(
  values: readonly number[],
): PercentileSummary {
  return {
    median: median(values),
    p75: percentile(values, 0.75),
    p90: percentile(values, 0.9),
    p95: percentile(values, 0.95),
  };
}

export function buildAccuracySummary(
  results: readonly SavedResult[],
): AccuracySummary {
  const accuracies = results.map((saved) => saved.result.accuracy);
  const chars = results.reduce(
    (total, saved) => {
      total.correct += saved.result.charStats.correct;
      total.errors +=
        saved.result.charStats.incorrect +
        saved.result.charStats.extra +
        saved.result.charStats.missed;
      return total;
    },
    { correct: 0, errors: 0 },
  );
  const totalChars = chars.correct + chars.errors;
  return {
    averageAccuracy: average(accuracies),
    medianAccuracy: median(accuracies),
    errorRate: totalChars === 0 ? 0 : (chars.errors / totalChars) * 100,
    rawSpread:
      average(results.map((saved) => saved.result.rawWpm)) -
      average(results.map((saved) => saved.result.wpm)),
    byMode: groupResults(results, (saved) => modeLabel(saved)),
  };
}

export function groupResults(
  results: readonly SavedResult[],
  labelFor: (saved: SavedResult) => string | readonly string[],
): StatsGroup[] {
  const buckets = new Map<string, SavedResult[]>();
  for (const saved of results) {
    const labels = labelFor(saved);
    for (const label of Array.isArray(labels) ? labels : [labels]) {
      const normalized = label.trim() || "unknown";
      buckets.set(normalized, [...(buckets.get(normalized) ?? []), saved]);
    }
  }
  return [...buckets.entries()]
    .map(([label, bucket]) => {
      const wpms = bucket.map((saved) => saved.result.wpm);
      return {
        label,
        count: bucket.length,
        averageWpm: average(wpms),
        bestWpm: wpms.length === 0 ? 0 : Math.max(...wpms),
        averageAccuracy: average(bucket.map((saved) => saved.result.accuracy)),
        values: wpms,
      };
    })
    .sort(
      (left, right) =>
        right.count - left.count ||
        right.averageWpm - left.averageWpm ||
        left.label.localeCompare(right.label),
    );
}

export function modeGroups(results: readonly SavedResult[]): StatsGroup[] {
  return groupResults(results, (saved) => modeLabel(saved));
}

export function languageGroups(results: readonly SavedResult[]): StatsGroup[] {
  return groupResults(results, (saved) => saved.result.language);
}

export function tagGroups(results: readonly SavedResult[]): StatsGroup[] {
  return groupResults(results, (saved) =>
    saved.tags.length === 0 ? "untagged" : saved.tags,
  );
}

export function optionGroups(results: readonly SavedResult[]): StatsGroup[] {
  return groupResults(results, (saved) => {
    const labels = [
      saved.result.punctuation ? "punctuation" : "no punctuation",
      saved.result.numbers ? "numbers" : "no numbers",
      `stop ${saved.result.stopOnError}`,
    ];
    if (saved.result.funboxes.length > 0) {
      labels.push(`funbox ${saved.result.funboxes.join("+")}`);
    }
    return labels;
  });
}

export function buildCalendarPoints(
  activityDays: readonly ActivityDay[],
  dayCount: number,
  endDay?: string,
): CalendarPoint[] {
  if (activityDays.length === 0) return [];
  const normalizedCount = Math.max(Math.floor(dayCount), 1);
  const values = new Map(
    activityDays.map((day) => [day.day, Math.max(day.testCount, 0)]),
  );
  const latest =
    endDay ??
    activityDays
      .map((day) => day.day)
      .sort((left, right) => left.localeCompare(right))
      .at(-1);
  if (latest === undefined) return [];
  const start = addUtcDays(latest, -normalizedCount + 1);
  return Array.from({ length: normalizedCount }, (_, index) => {
    const day = addUtcDays(start, index);
    return {
      day,
      value: values.get(day) ?? 0,
    };
  });
}

export function latestActivityDay(
  activityDays: readonly ActivityDay[],
): string | undefined {
  return activityDays
    .map((day) => day.day)
    .sort((left, right) => left.localeCompare(right))
    .at(-1);
}

function modeLabel(saved: SavedResult): string {
  return `${saved.result.mode} ${saved.result.mode2}`;
}

function average(values: readonly number[]): number {
  const finite = finiteNumbers(values);
  if (finite.length === 0) return 0;
  return finite.reduce((total, value) => total + value, 0) / finite.length;
}

function finiteNumbers(values: readonly number[]): number[] {
  return values.filter((value) => Number.isFinite(value));
}

function addUtcDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
