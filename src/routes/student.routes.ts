import { Router } from "express";
import type { StudentController } from "../controllers/student.controller.js";
import {
  validateCreateUpdate,
  validateGetProfile,
} from "../middlewares/validate.middleware.js";

export function createStudentRouter(controller: StudentController): Router {
  const router = Router();

  router.post(
    "/students/:id/updates",
    validateCreateUpdate,
    controller.handleCreateUpdate,
  );
  router.get(
    "/students/:id/profile",
    validateGetProfile,
    controller.handleGetProfile,
  );

  return router;
}
