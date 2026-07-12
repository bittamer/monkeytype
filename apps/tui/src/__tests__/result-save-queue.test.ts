import { describe, expect, it, vi } from "vitest";
import type { ResultStore, SavedResult } from "@monkeytype/local-user-data";
import type { TypingResult } from "@monkeytype/typing-core";
import { ResultSaveQueue } from "../runtime/result-save-queue.js";

describe("ResultSaveQueue", () => {
  it("backs off failures and forces one shutdown retry", () => {
    const saved = { id: "saved" } as SavedResult;
    const saveResult = vi
      .fn<ResultStore["saveResult"]>()
      .mockImplementationOnce(() => {
        throw new Error("disk busy");
      })
      .mockReturnValue(saved);
    const queue = new ResultSaveQueue(5_000);
    queue.enqueue({} as TypingResult, {});

    expect(queue.attempt({ saveResult }, 1_000)).toMatchObject({
      status: "failed",
    });
    expect(queue.hasPending).toBe(true);
    expect(queue.attempt({ saveResult }, 2_000)).toEqual({
      status: "deferred",
    });
    expect(saveResult).toHaveBeenCalledTimes(1);

    expect(queue.attempt({ saveResult }, 2_000, true)).toEqual({
      status: "saved",
      result: expect.any(Object),
      saved,
    });
    expect(queue.hasPending).toBe(false);
    expect(queue.attempt({ saveResult }, 8_000, true)).toEqual({
      status: "idle",
    });
    expect(saveResult).toHaveBeenCalledTimes(2);
  });

  it("queues distinct results in order and deduplicates identities", () => {
    const first = { mode2: 1 } as TypingResult;
    const second = { mode2: 2 } as TypingResult;
    const saveResult = vi.fn<ResultStore["saveResult"]>(
      () =>
        ({
          id: "saved",
        }) as SavedResult,
    );
    const queue = new ResultSaveQueue();
    queue.enqueue(first, {});
    queue.enqueue(first, {});
    queue.enqueue(second, {});

    queue.attempt({ saveResult }, 0);
    queue.attempt({ saveResult }, 0);

    expect(saveResult.mock.calls.map(([result]) => result)).toEqual([
      first,
      second,
    ]);
  });
});
