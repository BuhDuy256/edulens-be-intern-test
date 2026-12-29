import { randomUUID } from "node:crypto";
import { AppError, ErrorCode } from "../errors/app.error.js";
import { StudentRepository } from "../repositories/student.repository.js";
import type {
  ChangeSummary,
  ExtractionResult,
  ProfileMutation,
  StudentProfile,
  StudentProfileResponse,
  UpdateResponse,
} from "../types/student.types.js";
import { extractionResultSchema } from "./extractors/extractor.interface.js";
import type { Extractor } from "./extractors/extractor.interface.js";
import { computeProfileDiff, normalizeNoteText } from "./profile-diff.service.js";

function parseExtraction(rawOutput: unknown): ExtractionResult {
  let candidate = rawOutput;
  if (typeof rawOutput === "string") {
    try {
      candidate = JSON.parse(rawOutput);
    } catch {
      throw new AppError(
        502,
        ErrorCode.EXTRACTOR_INVALID_OUTPUT,
        "Extractor returned malformed JSON.",
      );
    }
  }
  const parsed = extractionResultSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new AppError(
      502,
      ErrorCode.EXTRACTOR_INVALID_OUTPUT,
      "Extractor returned output that does not match the required schema.",
    );
  }
  return parsed.data;
}

export class StudentService {
  constructor(
    private readonly repository: StudentRepository,
    private readonly extractor: Extractor,
  ) {}

  async processStudentUpdate(
    studentId: string,
    rawNote: string,
  ): Promise<UpdateResponse> {
    const normalizedNote = normalizeNoteText(rawNote);
    const latestNote = this.repository.getLatestNormalizedNoteText(studentId);
    if (latestNote === normalizedNote) {
      return { noteId: null, duplicate: true, changes: [] };
    }

    const rawOutput = await this.extractor.extract(rawNote);
    const extraction = parseExtraction(rawOutput);
    const activeItems = this.repository.getActiveProfileItems(studentId);
    const diff = computeProfileDiff(activeItems, extraction.facts);

    if (diff.changes.length === 0) {
      return { noteId: null, duplicate: diff.isDuplicate, changes: [] };
    }

    const noteId = randomUUID();
    const timestamp = new Date().toISOString();
    const changes: ChangeSummary[] = diff.changes.map((change) => ({
      id: randomUUID(),
      action: change.action,
      category: change.category,
      oldValue: change.oldValue,
      newValue: change.newValue,
    }));
    const mutations: ProfileMutation[] = diff.mutations.map((mutation) =>
      mutation.kind === "insert"
        ? { ...mutation, itemId: randomUUID() }
        : mutation,
    );

    this.repository.commitProfileUpdate({
      studentId,
      noteId,
      rawNote,
      normalizedNote,
      timestamp,
      mutations,
      changes,
    });

    return { noteId, duplicate: false, changes };
  }

  getStudentProfile(studentId: string, limit: number): StudentProfileResponse {
    if (!this.repository.studentExists(studentId)) {
      throw new AppError(404, ErrorCode.STUDENT_NOT_FOUND, "Student profile not found.");
    }

    const profile: StudentProfile = {
      skills: [],
      interests: [],
      experiences: [],
      goals: [],
    };
    for (const item of this.repository.getActiveProfileItems(studentId)) {
      profile[item.category].push({
        value: item.displayValue,
        sourceNoteId: item.sourceNoteId,
        updatedAt: item.updatedAt,
      });
    }

    const recentChanges = this.repository.getRecentChanges(studentId, limit);
    return { studentId, profile, recentChanges };
  }
}
