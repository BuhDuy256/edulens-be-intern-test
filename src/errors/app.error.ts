export const ErrorCode = {
  INVALID_JSON: "INVALID_JSON",
  INVALID_STUDENT_ID: "INVALID_STUDENT_ID",
  NOTE_REQUIRED: "NOTE_REQUIRED",
  INVALID_NOTE_TYPE: "INVALID_NOTE_TYPE",
  NOTE_TOO_LONG: "NOTE_TOO_LONG",
  INVALID_LIMIT_FORMAT: "INVALID_LIMIT_FORMAT",
  LIMIT_OUT_OF_RANGE: "LIMIT_OUT_OF_RANGE",
  STUDENT_NOT_FOUND: "STUDENT_NOT_FOUND",
  EXTRACTOR_INVALID_OUTPUT: "EXTRACTOR_INVALID_OUTPUT",
  EXTRACTOR_UNAVAILABLE: "EXTRACTOR_UNAVAILABLE",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export type ErrorDetail = {
  field: string;
  issue: string;
};

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetail[];

  constructor(statusCode: number, code: ErrorCode, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
