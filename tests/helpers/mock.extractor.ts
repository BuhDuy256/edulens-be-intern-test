import type { Extractor } from "../../src/services/extractors/extractor.interface.js";

type MockStep =
  | { kind: "response"; value: unknown }
  | { kind: "error"; error: Error };

export class MockExtractor implements Extractor {
  private readonly steps: MockStep[] = [];

  queueResponse(value: unknown): this {
    this.steps.push({ kind: "response", value });
    return this;
  }

  queueError(error: Error): this {
    this.steps.push({ kind: "error", error });
    return this;
  }

  async extract(_note: string): Promise<unknown> {
    const step = this.steps.shift();
    if (!step) {
      throw new Error("MockExtractor has no queued response for extract()");
    }
    if (step.kind === "error") {
      throw step.error;
    }
    return step.value;
  }
}
