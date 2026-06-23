import { createCoreConfig } from "../config/defaults.js";
import type { CoreConfig, CoreConfigInput } from "../config/schema.js";
import { deleteBackward, deleteBackwardWord } from "../input/delete.js";
import { insertText } from "../input/insert.js";
import { currentWordIndex } from "../input/word-navigation.js";
import { graphemes } from "../unicode.js";
import { buildResult } from "./result.js";
import type { EngineSnapshot, EngineState } from "./state.js";
import { generateWords } from "./generator.js";
import { targetFromWords, type GeneratedWords } from "./wordset.js";
import type { EngineEvent } from "../events/types.js";

export type TypingEngineOptions = {
  config?: CoreConfigInput;
  words?: string[];
  generated?: GeneratedWords;
};

export class TypingEngine {
  private state: EngineState;

  public constructor(options: TypingEngineOptions = {}) {
    const config = createCoreConfig(options.config);
    const generated =
      options.generated ?? generateWords(config, { words: options.words });
    this.state = createInitialState(config, generated);
  }

  public getState(): EngineSnapshot {
    return cloneState(this.state);
  }

  public start(now: number): EngineEvent[] {
    if (this.state.status !== "idle") return [];
    this.state.status = "running";
    this.state.startedAt = now;
    return this.pushEvents([{ type: "testStarted", at: now }]);
  }

  public insertText(text: string, now: number): EngineEvent[] {
    if (this.state.status === "complete" || this.state.status === "failed") {
      return this.pushEvents([
        {
          type: "inputRejected",
          at: now,
          text,
          inputValue: this.state.input,
          reason: "finished",
        },
      ]);
    }

    const events = this.state.status === "idle" ? this.start(now) : [];
    const beforeWord = this.state.currentWordIndex;
    const targetText =
      this.state.config.mode === "zen"
        ? this.state.input + text
        : this.state.target;
    const inserted = insertText(
      this.state.config,
      targetText,
      this.state.input,
      text,
      now,
    );

    this.state.input = inserted.input;
    events.push(...inserted.events);
    const afterWord = currentWordIndex(this.state.target, this.state.input);
    this.state.currentWordIndex = afterWord;

    if (afterWord !== beforeWord) {
      const previousWordIndex = Math.max(afterWord - 1, 0);
      events.push({
        type: "wordCommitted",
        at: now,
        wordIndex: previousWordIndex,
        correct: this.wordIsCorrect(previousWordIndex),
      });
      events.push({ type: "wordChanged", at: now, wordIndex: afterWord });
    }

    this.pushEvents(events.filter((event) => event.type !== "testStarted"));
    if (this.shouldFinish(now)) {
      events.push(...this.finish(now));
    }
    return events;
  }

  public deleteBackward(now: number): EngineEvent[] {
    if (this.state.status === "complete" || this.state.status === "failed") {
      return [];
    }
    const beforeWord = this.state.currentWordIndex;
    const deleted = deleteBackward(this.state.input, now);
    this.state.input = deleted.input;
    this.state.currentWordIndex = currentWordIndex(
      this.state.target,
      this.state.input,
    );
    const events: EngineEvent[] = [deleted.event];
    if (this.state.currentWordIndex !== beforeWord) {
      events.push({
        type: "wordChanged",
        at: now,
        wordIndex: this.state.currentWordIndex,
      });
    }
    return this.pushEvents(events);
  }

  public deleteBackwardWord(now: number): EngineEvent[] {
    if (this.state.status === "complete" || this.state.status === "failed") {
      return [];
    }
    const beforeWord = this.state.currentWordIndex;
    const deleted = deleteBackwardWord(this.state.input, now);
    this.state.input = deleted.input;
    this.state.currentWordIndex = currentWordIndex(
      this.state.target,
      this.state.input,
    );
    const events: EngineEvent[] = [deleted.event];
    if (this.state.currentWordIndex !== beforeWord) {
      events.push({
        type: "wordChanged",
        at: now,
        wordIndex: this.state.currentWordIndex,
      });
    }
    return this.pushEvents(events);
  }

  public tick(now: number): EngineEvent[] {
    if (this.state.status !== "running") return [];
    if (!this.shouldFinish(now)) return [];
    return this.finish(now);
  }

  public restart(
    options: TypingEngineOptions = {},
    now: number,
  ): EngineEvent[] {
    const config = createCoreConfig({
      ...this.state.config,
      ...options.config,
    });
    const generated =
      options.generated ?? generateWords(config, { words: options.words });
    const restartCount = this.state.restartCount + 1;
    this.state = {
      ...createInitialState(config, generated),
      restartCount,
    };
    return this.pushEvents([{ type: "configChanged", at: now, config }]);
  }

  public finish(now: number): EngineEvent[] {
    if (this.state.status === "complete") return [];
    this.state.startedAt ??= now;
    this.state.status = "complete";
    this.state.endedAt = now;
    const result = buildResult({
      config: this.state.config,
      targetText:
        this.state.config.mode === "zen" ? this.state.input : this.state.target,
      inputText: this.state.input,
      eventLog: this.state.eventLog,
      startedAt: this.state.startedAt,
      endedAt: now,
    });
    this.state.result = result;
    return this.pushEvents([
      { type: "testFinished", at: now },
      { type: "resultBuilt", at: now, result },
    ]);
  }

  private shouldFinish(now: number): boolean {
    if (this.state.startedAt === null) return false;
    if (this.state.config.mode === "time") {
      return now - this.state.startedAt >= this.state.config.mode2 * 1000;
    }
    if (this.state.config.mode === "zen") return false;
    return (
      graphemes(this.state.input).length >= graphemes(this.state.target).length
    );
  }

  private wordIsCorrect(wordIndex: number): boolean {
    const targetWord = this.state.words[wordIndex];
    if (targetWord === undefined) return false;
    return this.state.input.split(" ")[wordIndex] === targetWord;
  }

  private pushEvents(events: EngineEvent[]): EngineEvent[] {
    this.state.eventLog.push(...events);
    return events;
  }
}

function createInitialState(
  config: CoreConfig,
  generated: GeneratedWords,
): EngineState {
  return {
    status: "idle",
    config,
    words: [...generated.words],
    target: generated.targetText ?? targetFromWords(generated.words),
    input: "",
    currentWordIndex: 0,
    startedAt: null,
    endedAt: null,
    restartCount: 0,
    eventLog: [],
    generated,
    result: null,
    invalidReason: null,
  };
}

function cloneState(state: EngineState): EngineSnapshot {
  return {
    ...state,
    config: { ...state.config },
    words: [...state.words],
    eventLog: [...state.eventLog],
    generated: { ...state.generated, words: [...state.generated.words] },
  };
}
