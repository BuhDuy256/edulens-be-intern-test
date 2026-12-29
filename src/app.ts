import express, { type Express } from "express";
import type { DatabaseSync } from "node:sqlite";
import type { Extractor } from "./services/extractors/extractor.interface.js";

export type CreateAppOptions = {
  db?: DatabaseSync;
  extractor?: Extractor;
};

export function createApp(_options?: CreateAppOptions): Express {
  const app = express();
  app.use(express.json());
  return app;
}
