import { AppError, ErrorCode } from "../errors/app.error.js";

const STUDENT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const LIMIT_PATTERN = /^-?\d+$/;
const MIN_LIMIT = 1;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;
const MAX_NOTE_LENGTH = 1000;

export function validateStudentId(rawId: unknown): string {
  if (typeof rawId !== "string" || !STUDENT_ID_PATTERN.test(rawId)) {
    throw new AppError(400, ErrorCode.INVALID_STUDENT_ID, "Student id is invalid.", [
      { field: "id", issue: "Must match ^[a-zA-Z0-9_-]{1,64}$." },
    ]);
  }
  return rawId;
}

export function validateCreateUpdateBody(body: unknown): { note: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, ErrorCode.NOTE_REQUIRED, "Note is required and cannot be blank.", [
      { field: "note", issue: "A JSON object body with a note field is required." },
    ]);
  }

  const note = (body as Record<string, unknown>).note;
  if (note === undefined) {
    throw new AppError(400, ErrorCode.NOTE_REQUIRED, "Note is required and cannot be blank.", [
      { field: "note", issue: "Note field is required." },
    ]);
  }

  if (typeof note !== "string") {
    throw new AppError(400, ErrorCode.INVALID_NOTE_TYPE, "Note must be a string.", [
      { field: "note", issue: "Note must be a string." },
    ]);
  }

  const trimmedLength = note.trim().length;
  if (trimmedLength === 0) {
    throw new AppError(400, ErrorCode.NOTE_REQUIRED, "Note is required and cannot be blank.", [
      { field: "note", issue: "Note cannot be blank." },
    ]);
  }

  if (trimmedLength > MAX_NOTE_LENGTH) {
    throw new AppError(400, ErrorCode.NOTE_TOO_LONG, "Note exceeds the maximum length.", [
      {
        field: "note",
        issue: `Must be between 1 and ${MAX_NOTE_LENGTH} characters after trimming.`,
      },
    ]);
  }

  return { note };
}

export function validateProfileLimit(rawLimit: unknown): number {
  if (rawLimit === undefined) {
    return DEFAULT_LIMIT;
  }

  if (typeof rawLimit !== "string" || !LIMIT_PATTERN.test(rawLimit)) {
    throw new AppError(400, ErrorCode.INVALID_LIMIT_FORMAT, "Limit must be an integer string.", [
      { field: "limit", issue: "Must be an integer string." },
    ]);
  }

  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < MIN_LIMIT || limit > MAX_LIMIT) {
    throw new AppError(400, ErrorCode.LIMIT_OUT_OF_RANGE, "Limit is out of range.", [
      { field: "limit", issue: `Must be between ${MIN_LIMIT} and ${MAX_LIMIT}.` },
    ]);
  }

  return limit;
}
