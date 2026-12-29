import type { NextFunction, Request, Response } from "express";
import { AppError, ErrorCode } from "../errors/app.error.js";
import type { ErrorResponse } from "../types/student.types.js";

type BodyParserError = {
  status?: unknown;
  type?: unknown;
};

function readBodyParserError(err: unknown): BodyParserError | null {
  if (typeof err !== "object" || err === null) {
    return null;
  }
  return err as BodyParserError;
}

function errorBody(
  code: ErrorCode,
  message: string,
  details?: AppError["details"],
): ErrorResponse {
  return {
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  };
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const bodyError = readBodyParserError(err);
  if (
    bodyError &&
    (bodyError.type === "entity.too.large" || bodyError.status === 413)
  ) {
    res.status(400).json(
      errorBody(ErrorCode.NOTE_TOO_LONG, "Request payload is too large.", [
        { field: "body", issue: "Request payload exceeds maximum allowed size." },
      ]),
    );
    return;
  }

  if (
    err instanceof SyntaxError &&
    bodyError &&
    (bodyError.status === 400 || bodyError.type === "entity.parse.failed")
  ) {
    res.status(400).json(
      errorBody(ErrorCode.INVALID_JSON, "Request body contains malformed JSON.", [
        { field: "body", issue: "Request body must be valid JSON." },
      ]),
    );
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json(errorBody(err.code, err.message, err.details));
    return;
  }

  res
    .status(500)
    .json(errorBody(ErrorCode.INTERNAL_ERROR, "An unexpected internal error occurred."));
}
