import { AppError, ErrorCode } from "../../errors/app.error.js";
import type { Extractor } from "./extractor.interface.js";

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 100;

const SYSTEM_INSTRUCTION = `Extract explicit student profile facts from the note. Return JSON only, exactly matching:
{"facts":[{"action":"add"|"remove","category":"skills"|"interests"|"experiences"|"goals","value":"string"}]}
Rules:
- Categories: skills, interests, experiences (clubs/projects/internships), goals.
- Use action "remove" only when the note explicitly says the student dropped/left/stopped/no longer wants something.
- Precision over recall: ignore uncertain or speculative phrasing (maybe, might, perhaps, possibly, not sure, thinking about) and ignore small talk.
- Never invent facts. Keep values concise and preserve the student's casing.
- Output only the JSON object, with no prose or markdown fences.`;

export type GeminiProvider = "aistudio" | "vertex";

export type GeminiExtractorOptions = {
  apiKey: string;
  model: string;
  provider?: GeminiProvider;
  timeoutMs?: number;
  maxRetries?: number;
  fetchFn?: typeof fetch;
};

class UpstreamHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Upstream HTTP ${status}`);
    this.name = "UpstreamHttpError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTransientError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }
  const name = error.name;
  if (name === "AbortError" || name === "TimeoutError") {
    return true;
  }
  if (error instanceof TypeError) {
    return error.cause !== undefined || /fetch|network/i.test(error.message);
  }
  return false;
}

function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || status === 503;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function extractCandidateText(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) {
    return null;
  }
  const candidate = payload.candidates[0];
  if (!isRecord(candidate)) {
    return null;
  }
  const content = candidate.content;
  if (!isRecord(content) || !Array.isArray(content.parts)) {
    return null;
  }
  for (const part of content.parts) {
    if (!isRecord(part) || part.thought === true) {
      continue;
    }
    if (typeof part.text === "string" && part.text.trim().length > 0) {
      return part.text;
    }
  }
  return null;
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

export class GeminiExtractor implements Extractor {
  private readonly apiKey: string;
  private readonly endpoint: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: GeminiExtractorOptions) {
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = Math.max(
      0,
      Math.floor(options.maxRetries ?? DEFAULT_MAX_RETRIES),
    );
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    const encodedModel = encodeURIComponent(options.model);
    const provider = options.provider ?? "aistudio";
    this.endpoint =
      provider === "vertex"
        ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent`
        : `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`;
  }

  async extract(note: string): Promise<string> {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: "user", parts: [{ text: note }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    });

    let payload: unknown;
    for (let attempt = 0; ; attempt += 1) {
      try {
        payload = await this.request(body);
        break;
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        if (
          error instanceof UpstreamHttpError &&
          !isRetryableHttpStatus(error.status)
        ) {
          console.error(
            `Gemini extractor rejected request with HTTP ${error.status}.`,
          );
          throw new AppError(
            503,
            ErrorCode.EXTRACTOR_UNAVAILABLE,
            `Gemini extractor request failed with HTTP ${error.status}.`,
          );
        }
        const retryable =
          error instanceof UpstreamHttpError || isTransientError(error);
        if (!retryable || attempt >= this.maxRetries) {
          throw new AppError(
            503,
            ErrorCode.EXTRACTOR_UNAVAILABLE,
            "Gemini extractor is unavailable.",
          );
        }
        const backoff =
          BASE_RETRY_DELAY_MS * 2 ** attempt +
          Math.random() * BASE_RETRY_DELAY_MS;
        await sleep(backoff);
      }
    }

    const text = extractCandidateText(payload);
    if (text === null) {
      throw new AppError(
        502,
        ErrorCode.EXTRACTOR_INVALID_OUTPUT,
        "Extractor returned an invalid response payload.",
      );
    }
    return stripJsonFences(text);
  }

  private async request(body: string): Promise<unknown> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const timeoutError = new Error("Gemini request timed out.");
        timeoutError.name = "TimeoutError";
        reject(timeoutError);
      }, this.timeoutMs);
    });

    try {
      const fetchPromise = this.fetchFn(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body,
        signal: controller.signal,
      });
      void fetchPromise.catch(() => undefined);
      const response = await Promise.race([fetchPromise, timeoutPromise]);
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new UpstreamHttpError(response.status);
      }
      const jsonPromise = response.json();
      void jsonPromise.catch(() => undefined);
      try {
        return await Promise.race([jsonPromise, timeoutPromise]);
      } catch (error) {
        if (controller.signal.aborted || isTransientError(error)) {
          throw error;
        }
        throw new AppError(
          502,
          ErrorCode.EXTRACTOR_INVALID_OUTPUT,
          "Extractor returned an invalid response payload.",
        );
      }
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }
}
