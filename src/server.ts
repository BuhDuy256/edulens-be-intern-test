import { loadEnvFile } from "node:process";
import express from "express";

try {
  loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
    throw error;
  }
}

const DEFAULT_PORT = 3000;
const MIN_PORT = 1;
const MAX_PORT = 65535;

function resolvePort(rawPort: string | undefined): number {
  const value = rawPort?.trim();
  if (!value) {
    return DEFAULT_PORT;
  }

  const port = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
    throw new Error(`Invalid PORT "${rawPort}": expected an integer from ${MIN_PORT} to ${MAX_PORT}.`);
  }

  return port;
}

const port = resolvePort(process.env.PORT);
const app = express();

app.use(express.json());

app.listen(port, () => {
  console.log(`EduLens API listening on http://localhost:${port}`);
});
