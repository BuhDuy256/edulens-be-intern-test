import type { ExtractionResult } from "../../types/student.types.js";
import type { Extractor } from "./extractor.interface.js";

export class RuleBasedExtractor implements Extractor {
  extract(_note: string): Promise<ExtractionResult> {
    return Promise.resolve({ facts: [] });
  }
}
