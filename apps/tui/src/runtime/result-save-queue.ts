import type { ResultStore } from "@monkeytype/local-user-data";
import type { TypingResult } from "@monkeytype/typing-core";

type SaveOptions = Parameters<ResultStore["saveResult"]>[1];
type SaveStore = Pick<ResultStore, "saveResult">;

export type SaveAttempt =
  | { status: "idle" | "deferred" }
  | { status: "failed"; error: unknown }
  | {
      status: "saved";
      result: TypingResult;
      saved: ReturnType<ResultStore["saveResult"]>;
    };

export class ResultSaveQueue {
  readonly #retryDelayMs: number;
  #pending: { result: TypingResult; options: SaveOptions }[] = [];
  #nextAttemptAt = 0;

  public constructor(retryDelayMs = 5_000) {
    this.#retryDelayMs = retryDelayMs;
  }

  public get hasPending(): boolean {
    return this.#pending.length > 0;
  }

  public enqueue(result: TypingResult, options: SaveOptions): void {
    if (this.#pending.some((pending) => pending.result === result)) return;
    this.#pending.push({ result, options });
  }

  public attempt(store: SaveStore, now: number, force = false): SaveAttempt {
    const pending = this.#pending[0];
    if (pending === undefined) return { status: "idle" };
    if (!force && now < this.#nextAttemptAt) return { status: "deferred" };

    try {
      const saved = store.saveResult(pending.result, pending.options);
      this.#pending.shift();
      this.#nextAttemptAt = 0;
      return { status: "saved", result: pending.result, saved };
    } catch (error) {
      this.#nextAttemptAt = now + this.#retryDelayMs;
      return { status: "failed", error };
    }
  }
}
