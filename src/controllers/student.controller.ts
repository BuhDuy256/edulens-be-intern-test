import type { NextFunction, Request, Response } from "express";
import {
  getValidatedCreateUpdateInput,
  getValidatedGetProfileInput,
} from "../middlewares/validate.middleware.js";
import type { StudentService } from "../services/student.service.js";

export class StudentController {
  constructor(private readonly service: StudentService) {}

  handleCreateUpdate = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { studentId, note } = getValidatedCreateUpdateInput(res.locals);
      const result = await this.service.processStudentUpdate(studentId, note);
      const status = result.noteId !== null ? 201 : 200;
      res.status(status).json(result);
    } catch (error) {
      next(error);
    }
  };

  handleGetProfile = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { studentId, limit } = getValidatedGetProfileInput(res.locals);
      const result = this.service.getStudentProfile(studentId, limit);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
