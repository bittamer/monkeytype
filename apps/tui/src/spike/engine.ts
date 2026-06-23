import { graphemes } from "./unicode.js";

export type SpikeTestStatus = "idle" | "running" | "complete";

export type SpikeStats = {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  durationSeconds: number;
  charStats: {
    correct: number;
    incorrect: number;
    extra: number;
    missed: number;
  };
};

export type SpikeSnapshot = {
  status: SpikeTestStatus;
  words: string[];
  target: string;
  input: string;
  startedAt: number | null;
  endedAt: number | null;
  stats: SpikeStats | null;
};

const DEFAULT_WORDS = ["the", "quick", "brown", "fox"];

export class SpikeTypingEngine {
  private readonly words: string[];
  private input = "";
  private status: SpikeTestStatus = "idle";
  private startedAt: number | null = null;
  private endedAt: number | null = null;

  public constructor(words: string[] = DEFAULT_WORDS) {
    this.words = [...words];
  }

  public get target(): string {
    return this.words.join(" ");
  }

  public insert(text: string, now: number): void {
    if (this.status === "complete") return;
    if (this.status === "idle") {
      this.status = "running";
      this.startedAt = now;
    }

    this.input += text.normalize("NFC");
    if (this.hasReachedEnd()) {
      this.finish(now);
    }
  }

  public deleteBackward(): void {
    if (this.status === "complete") return;
    const parts = graphemes(this.input);
    parts.pop();
    this.input = parts.join("");
  }

  public restart(): void {
    this.input = "";
    this.status = "idle";
    this.startedAt = null;
    this.endedAt = null;
  }

  public finish(now: number): void {
    if (this.status === "idle") {
      this.startedAt = now;
    }

    this.status = "complete";
    this.endedAt = now;
  }

  public getSnapshot(now: number): SpikeSnapshot {
    const base = this.getBaseSnapshot();
    return {
      ...base,
      stats: this.status === "complete" ? calculateSpikeStats(base, now) : null,
    };
  }

  private getBaseSnapshot(): Omit<SpikeSnapshot, "stats"> {
    return {
      status: this.status,
      words: [...this.words],
      target: this.target,
      input: this.input,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
    };
  }

  private hasReachedEnd(): boolean {
    return graphemes(this.input).length >= graphemes(this.target).length;
  }
}

export function calculateSpikeStats(
  snapshot: Omit<SpikeSnapshot, "stats">,
  now: number,
): SpikeStats {
  const durationSeconds = Math.max(
    ((snapshot.endedAt ?? now) - (snapshot.startedAt ?? now)) / 1000,
    0.001,
  );
  const target = graphemes(snapshot.target);
  const input = graphemes(snapshot.input);
  let correct = 0;
  let incorrect = 0;

  for (let index = 0; index < Math.min(target.length, input.length); index++) {
    if (input[index] === target[index]) {
      correct++;
    } else {
      incorrect++;
    }
  }

  const extra = Math.max(input.length - target.length, 0);
  const missed = Math.max(target.length - input.length, 0);
  const denominator = correct + incorrect + extra + missed;
  const accuracy = denominator === 0 ? 0 : (correct / denominator) * 100;

  return {
    wpm: calculateWpm(correct, durationSeconds),
    rawWpm: calculateWpm(input.length, durationSeconds),
    accuracy: roundTo2(accuracy),
    durationSeconds: roundTo2(durationSeconds),
    charStats: { correct, incorrect, extra, missed },
  };
}

function calculateWpm(charCount: number, durationSeconds: number): number {
  if (durationSeconds <= 0) return 0;
  return roundTo2(charCount / 5 / (durationSeconds / 60));
}

function roundTo2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
