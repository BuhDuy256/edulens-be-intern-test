import { z } from "zod";

export const categorySchema = z.enum(["skills", "interests", "experiences", "goals"]);

export const extractedFactSchema = z.object({
  action: z.enum(["add", "remove"]),
  category: categorySchema,
  value: z.string().trim().min(1),
});

export const extractionResultSchema = z.object({
  facts: z.array(extractedFactSchema),
});

export interface Extractor {
  extract(note: string): Promise<unknown>;
}
