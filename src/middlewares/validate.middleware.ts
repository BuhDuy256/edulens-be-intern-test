import type { NextFunction, Request, Response } from "express";
import {
  validateCreateUpdateBody,
  validateProfileLimit,
  validateStudentId,
} from "../validators/student.validator.js";

export type ValidatedCreateUpdateInput = {
  studentId: string;
  note: string;
};

export type ValidatedGetProfileInput = {
  studentId: string;
  limit: number;
};

export function validateCreateUpdate(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const studentId = validateStudentId(req.params.id);
    const { note } = validateCreateUpdateBody(req.body);
    res.locals.studentId = studentId;
    res.locals.note = note;
    next();
  } catch (error) {
    next(error);
  }
}

export function validateGetProfile(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const studentId = validateStudentId(req.params.id);
    const limit = validateProfileLimit(req.query.limit);
    res.locals.studentId = studentId;
    res.locals.limit = limit;
    next();
  } catch (error) {
    next(error);
  }
}

export function getValidatedCreateUpdateInput(
  locals: Record<string, unknown>,
): ValidatedCreateUpdateInput {
  const studentId = locals.studentId;
  const note = locals.note;
  if (typeof studentId !== "string" || typeof note !== "string") {
    throw new Error("Validated create/update input is missing from res.locals.");
  }
  return { studentId, note };
}

export function getValidatedGetProfileInput(
  locals: Record<string, unknown>,
): ValidatedGetProfileInput {
  const studentId = locals.studentId;
  const limit = locals.limit;
  if (typeof studentId !== "string" || typeof limit !== "number") {
    throw new Error("Validated profile query input is missing from res.locals.");
  }
  return { studentId, limit };
}
