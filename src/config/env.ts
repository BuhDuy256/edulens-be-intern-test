import { z } from "zod";

const trimmed = (value: unknown): unknown =>
  typeof value === "string" ? value.trim() : value;

const trimmedNonEmptyToUndefined = (value: unknown): unknown => {
  const result = trimmed(value);
  return result === "" ? undefined : result;
};

const envSchema = z.object({
  PORT: z.preprocess(
    trimmedNonEmptyToUndefined,
    z
      .string()
      .default("3000")
      .refine((value) => /^\d+$/.test(value), "PORT must be an integer string")
      .refine((value) => {
        const port = Number(value);
        return Number.isInteger(port) && port >= 1 && port <= 65535;
      }, "PORT must be between 1 and 65535")
      .transform((value) => Number(value)),
  ),
  DB_PATH: z.preprocess(
    trimmedNonEmptyToUndefined,
    z.string().min(1, "DB_PATH must not be empty").default("./data/db.sqlite"),
  ),
  EXTRACTOR_MODE: z.preprocess(
    trimmedNonEmptyToUndefined,
    z.enum(["rule", "llm"]).default("rule"),
  ),
  GEMINI_API_KEY: z.preprocess(trimmedNonEmptyToUndefined, z.string().optional()),
  GEMINI_PROVIDER: z.preprocess(
    trimmedNonEmptyToUndefined,
    z.enum(["aistudio", "vertex"]).default("aistudio"),
  ),
  GEMINI_MODEL: z.preprocess(
    trimmedNonEmptyToUndefined,
    z.string().default("gemini-3.5-flash-lite"),
  ),
});

export type GeminiProvider = "aistudio" | "vertex";

export type EnvConfig =
  | {
      port: number;
      dbPath: string;
      extractorMode: "rule";
      geminiApiKey?: string;
      geminiProvider: GeminiProvider;
      geminiModel: string;
    }
  | {
      port: number;
      dbPath: string;
      extractorMode: "llm";
      geminiApiKey: string;
      geminiProvider: GeminiProvider;
      geminiModel: string;
    };

export function loadEnvConfig(rawEnv: NodeJS.ProcessEnv = process.env): EnvConfig {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const parsed = result.data;
  if (parsed.EXTRACTOR_MODE === "llm") {
    if (!parsed.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is required when EXTRACTOR_MODE is set to llm.");
    }
    return {
      port: parsed.PORT,
      dbPath: parsed.DB_PATH,
      extractorMode: "llm",
      geminiApiKey: parsed.GEMINI_API_KEY,
      geminiProvider: parsed.GEMINI_PROVIDER,
      geminiModel: parsed.GEMINI_MODEL,
    };
  }

  return {
    port: parsed.PORT,
    dbPath: parsed.DB_PATH,
    extractorMode: "rule",
    geminiApiKey: parsed.GEMINI_API_KEY,
    geminiProvider: parsed.GEMINI_PROVIDER,
    geminiModel: parsed.GEMINI_MODEL,
  };
}
