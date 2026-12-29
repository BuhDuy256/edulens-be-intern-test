import { loadEnvFile } from "node:process";
import { createApp } from "./app.js";
import { createDatabase } from "./config/database.js";
import { loadEnvConfig } from "./config/env.js";
import { GeminiExtractor } from "./services/extractors/gemini.extractor.js";
import { RuleBasedExtractor } from "./services/extractors/rule.extractor.js";

try {
  loadEnvFile();
} catch (error) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;
  if (code !== "ENOENT") {
    throw error;
  }
}

const env = loadEnvConfig(process.env);
const db = createDatabase(env.dbPath);
const extractor =
  env.extractorMode === "llm"
    ? new GeminiExtractor({
        apiKey: env.geminiApiKey,
        model: env.geminiModel,
        provider: env.geminiProvider,
      })
    : new RuleBasedExtractor();
const app = createApp({ db, extractor });
const server = app.listen(env.port, () => {
  console.log(`EduLens API listening on http://localhost:${env.port}`);
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) {
    process.exit(1);
  }
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down gracefully.`);
  const forceExitTimer = setTimeout(() => process.exit(1), 10000);
  forceExitTimer.unref();
  server.close(() => {
    try {
      db.close();
    } catch {
      // Ignore close failures during shutdown; the process is exiting.
    }
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
