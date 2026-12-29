import express, { type Express } from "express";
import type { DatabaseSync } from "node:sqlite";
import { createDatabase } from "./config/database.js";
import { StudentController } from "./controllers/student.controller.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { StudentRepository } from "./repositories/student.repository.js";
import { createStudentRouter } from "./routes/student.routes.js";
import type { Extractor } from "./services/extractors/extractor.interface.js";
import { RuleBasedExtractor } from "./services/extractors/rule.extractor.js";
import { StudentService } from "./services/student.service.js";

export type CreateAppOptions = {
  db?: DatabaseSync;
  extractor?: Extractor;
};

export function createApp(options: CreateAppOptions = {}): Express {
  const db = options.db ?? createDatabase(":memory:");
  const extractor = options.extractor ?? new RuleBasedExtractor();
  const repository = new StudentRepository(db);
  const service = new StudentService(repository, extractor);
  const controller = new StudentController(service);

  const app = express();
  app.use(express.json());
  app.use(createStudentRouter(controller));
  app.use(errorMiddleware);
  return app;
}
