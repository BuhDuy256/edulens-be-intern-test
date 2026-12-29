import type { DatabaseSync } from "node:sqlite";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createDatabase } from "../../src/config/database.js";
import { AppError, ErrorCode } from "../../src/errors/app.error.js";
import { RuleBasedExtractor } from "../../src/services/extractors/rule.extractor.js";
import type {
  ErrorResponse,
  StudentProfileResponse,
  UpdateCreatedResponse,
} from "../../src/types/student.types.js";
import { MockExtractor } from "../helpers/mock.extractor.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

type App = ReturnType<typeof createApp>;

type ApiResult = {
  status: number;
  body: unknown;
};

const openDatabases: DatabaseSync[] = [];

function createTestDatabase(): DatabaseSync {
  const db = createDatabase(":memory:");
  openDatabases.push(db);
  return db;
}

function createRuleApp(): App {
  return createApp({ db: createTestDatabase(), extractor: new RuleBasedExtractor() });
}

function postUpdate(app: App, studentId: string, body: Record<string, unknown>) {
  return request(app).post(`/students/${studentId}/updates`).send(body);
}

function getProfile(app: App, studentId: string, query = "") {
  return request(app).get(`/students/${studentId}/profile${query}`);
}

function expectApiError(response: ApiResult, status: number, code: ErrorCode): void {
  expect(response.status).toBe(status);
  const body = response.body as Partial<ErrorResponse> | undefined;
  expect(body?.error?.code).toBe(code);
  expect(typeof body?.error?.message).toBe("string");
  expect((body?.error?.message ?? "").length).toBeGreaterThan(0);
}

function expectIsoTimestamp(value: string): void {
  expect(value).toMatch(ISO_TIMESTAMP_REGEX);
  expect(Number.isNaN(Date.parse(value))).toBe(false);
}

async function expectProfileSnapshot(
  app: App,
  studentId: string,
  snapshot: StudentProfileResponse,
): Promise<void> {
  const response = await getProfile(app, studentId);
  expect(response.status).toBe(200);
  expect(response.body).toEqual(snapshot);
}

afterEach(() => {
  for (const db of openDatabases.splice(0)) {
    db.close();
  }
});

describe("EduLens Student Profile API", () => {
  it("handles lifecycle state transitions, ordering, normalization, and student isolation", async () => {
    const app = createRuleApp();

    // Step 1: unseen student profile returns 404 STUDENT_NOT_FOUND
    const initial = await getProfile(app, "stu-1");
    expectApiError(initial, 404, ErrorCode.STUDENT_NOT_FOUND);

    // Step 2: normal note creates profile with 4 additions
    const note1 =
      "I joined biology club, built a Discord bot in TypeScript, and want a remote backend internship.";
    const step2 = await postUpdate(app, "stu-1", { note: note1 });
    expect(step2.status).toBe(201);
    const step2Body = step2.body as UpdateCreatedResponse;
    const note1Id = step2Body.noteId;
    expect(note1Id).toMatch(UUID_REGEX);
    expect(step2Body.duplicate).toBe(false);
    expect(step2Body.changes).toHaveLength(4);
    for (const change of step2Body.changes) {
      expect(change.id).toMatch(UUID_REGEX);
      expect(change.action).toBe("added");
      expect(change.oldValue).toBeNull();
      expect(change.newValue).not.toBeNull();
    }
    expect(step2Body.changes.map((change) => [change.category, change.newValue])).toEqual(
      expect.arrayContaining([
        ["skills", "TypeScript"],
        ["experiences", "biology club"],
        ["experiences", "Discord bot"],
        ["goals", "remote backend internship"],
      ]),
    );

    const profile2Res = await getProfile(app, "stu-1");
    expect(profile2Res.status).toBe(200);
    const profile2 = profile2Res.body as StudentProfileResponse;
    expect(profile2.studentId).toBe("stu-1");
    expect(profile2.profile.skills.map((item) => item.value)).toEqual(["TypeScript"]);
    expect(profile2.profile.interests).toEqual([]);
    expect(profile2.profile.experiences.map((item) => item.value)).toEqual(
      expect.arrayContaining(["biology club", "Discord bot"]),
    );
    expect(profile2.profile.experiences).toHaveLength(2);
    expect(profile2.profile.goals.map((item) => item.value)).toEqual(["remote backend internship"]);
    const activeItems = [
      ...profile2.profile.skills,
      ...profile2.profile.experiences,
      ...profile2.profile.goals,
    ];
    for (const item of activeItems) {
      expect(item.sourceNoteId).toBe(note1Id);
      expectIsoTimestamp(item.updatedAt);
    }
    expect(profile2.recentChanges).toHaveLength(4);
    for (const entry of profile2.recentChanges) {
      expect(entry.id).toMatch(UUID_REGEX);
      expect(entry.action).toBe("added");
      expect(entry.sourceNoteId).toBe(note1Id);
      expect(entry.sourceNoteText).toBe(note1);
      expectIsoTimestamp(entry.createdAt);
    }

    // Step 3: exact repeat is a 200 duplicate with no state change
    const step3 = await postUpdate(app, "stu-1", { note: note1 });
    expect(step3.status).toBe(200);
    expect(step3.body).toEqual({ noteId: null, duplicate: true, changes: [] });
    const profile3Res = await getProfile(app, "stu-1");
    expect(profile3Res.status).toBe(200);
    expect(profile3Res.body).toEqual(profile2Res.body);

    // Step 4: drop an experience and supersede the goal
    const note2 = "I dropped biology club and now want a UI/UX design internship.";
    const step4 = await postUpdate(app, "stu-1", { note: note2 });
    expect(step4.status).toBe(201);
    const step4Body = step4.body as UpdateCreatedResponse;
    const note2Id = step4Body.noteId;
    expect(note2Id).toMatch(UUID_REGEX);
    expect(note2Id).not.toBe(note1Id);
    expect(step4Body.duplicate).toBe(false);
    expect(step4Body.changes).toHaveLength(2);
    expect(step4Body.changes.map((change) => change.id)).toEqual([
      expect.stringMatching(UUID_REGEX),
      expect.stringMatching(UUID_REGEX),
    ]);
    expect(step4Body.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "removed",
          category: "experiences",
          oldValue: "biology club",
          newValue: null,
        }),
        expect.objectContaining({
          action: "updated",
          category: "goals",
          oldValue: "remote backend internship",
          newValue: "UI/UX design internship",
        }),
      ]),
    );

    const profile4Res = await getProfile(app, "stu-1");
    expect(profile4Res.status).toBe(200);
    const profile4 = profile4Res.body as StudentProfileResponse;
    expect(profile4.profile.experiences).toEqual([
      expect.objectContaining({ value: "Discord bot", sourceNoteId: note1Id }),
    ]);
    expect(profile4.profile.goals).toEqual([
      expect.objectContaining({ value: "UI/UX design internship", sourceNoteId: note2Id }),
    ]);
    expect(profile4.profile.skills).toEqual([
      expect.objectContaining({ value: "TypeScript", sourceNoteId: note1Id }),
    ]);
    expect(profile4.recentChanges).toHaveLength(6);
    expect(profile4.recentChanges.slice(0, 2)).toEqual([
      expect.objectContaining({ sourceNoteId: note2Id, sourceNoteText: note2 }),
      expect.objectContaining({ sourceNoteId: note2Id, sourceNoteText: note2 }),
    ]);

    // Case H: limit=2 returns only the two newest change log entries
    const limited = await getProfile(app, "stu-1", "?limit=2");
    expect(limited.status).toBe(200);
    const limitedBody = limited.body as StudentProfileResponse;
    expect(limitedBody.recentChanges).toHaveLength(2);
    expect(limitedBody.recentChanges).toEqual(profile4.recentChanges.slice(0, 2));

    // Case A: A -> B -> A reversal succeeds with updated goal and re-added experience
    const note3 = "I joined biology club and now want a remote backend internship.";
    const reversal = await postUpdate(app, "stu-1", { note: note3 });
    expect(reversal.status).toBe(201);
    const reversalBody = reversal.body as UpdateCreatedResponse;
    expect(reversalBody.duplicate).toBe(false);
    expect(reversalBody.changes).toHaveLength(2);
    expect(reversalBody.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "added",
          category: "experiences",
          newValue: "biology club",
        }),
        expect.objectContaining({
          action: "updated",
          category: "goals",
          oldValue: "UI/UX design internship",
          newValue: "remote backend internship",
        }),
      ]),
    );
    const profileARes = await getProfile(app, "stu-1");
    expect(profileARes.status).toBe(200);
    const profileA = profileARes.body as StudentProfileResponse;
    expect(profileA.profile.experiences.map((item) => item.value)).toEqual(
      expect.arrayContaining(["Discord bot", "biology club"]),
    );
    expect(profileA.profile.experiences).toHaveLength(2);
    expect(profileA.profile.goals.map((item) => item.value)).toEqual(["remote backend internship"]);
    expect(profileA.recentChanges).toHaveLength(8);

    // Case B: normalization preserves original displayValue and produces a duplicate
    const normalization = await postUpdate(app, "stu-1", {
      note: "I built a Discord bot in   typescript  ",
    });
    expect(normalization.status).toBe(200);
    expect(normalization.body).toEqual({ noteId: null, duplicate: true, changes: [] });
    const profileBRes = await getProfile(app, "stu-1");
    expect(profileBRes.status).toBe(200);
    const profileB = profileBRes.body as StudentProfileResponse;
    expect(profileB.profile.skills.map((item) => item.value)).toEqual(["TypeScript"]);
    expect(profileB.recentChanges).toHaveLength(8);

    // Case C + G: absent drop is ignored, interests are covered, stu-1 stays isolated
    const stu1SnapshotRes = await getProfile(app, "stu-1");
    expect(stu1SnapshotRes.status).toBe(200);
    const stu1Snapshot = stu1SnapshotRes.body as StudentProfileResponse;

    const caseC = await postUpdate(app, "stu-2", {
      note: "I dropped biology club, built a Discord bot in TypeScript, and I am interested in distributed systems.",
    });
    expect(caseC.status).toBe(201);
    const caseCBody = caseC.body as UpdateCreatedResponse;
    expect(caseCBody.duplicate).toBe(false);
    expect(caseCBody.changes).toHaveLength(3);
    expect(caseCBody.changes.some((change) => change.action === "removed")).toBe(false);
    expect(caseCBody.changes.map((change) => [change.category, change.newValue])).toEqual(
      expect.arrayContaining([
        ["experiences", "Discord bot"],
        ["skills", "TypeScript"],
        ["interests", "distributed systems"],
      ]),
    );

    const stu2Res = await getProfile(app, "stu-2");
    expect(stu2Res.status).toBe(200);
    const stu2 = stu2Res.body as StudentProfileResponse;
    expect(stu2.profile.interests.map((item) => item.value)).toEqual(["distributed systems"]);
    expect(stu2.profile.skills.map((item) => item.value)).toEqual(["TypeScript"]);
    expect(stu2.profile.experiences.map((item) => item.value)).toEqual(["Discord bot"]);
    expect(stu2.profile.goals).toEqual([]);
    expect(stu2.recentChanges).toHaveLength(3);
    expect(stu2.recentChanges.some((entry) => entry.action === "removed")).toBe(false);

    await expectProfileSnapshot(app, "stu-1", stu1Snapshot);
  });

  it("handles no-op notes, validation boundaries, and separated 400 error codes with zero writes", async () => {
    const app = createRuleApp();

    // Case D: no-op and uncertain notes leave unseen student uncreated
    const noop1 = await postUpdate(app, "stu-noop", { note: "Had coffee today" });
    expect(noop1.status).toBe(200);
    expect(noop1.body).toEqual({ noteId: null, duplicate: false, changes: [] });

    const noop2 = await postUpdate(app, "stu-noop", { note: "maybe try Rust someday" });
    expect(noop2.status).toBe(200);
    expect(noop2.body).toEqual({ noteId: null, duplicate: false, changes: [] });

    const unseen = await getProfile(app, "stu-noop");
    expectApiError(unseen, 404, ErrorCode.STUDENT_NOT_FOUND);

    // Case E: valid note length boundaries
    const minLength = await postUpdate(app, "stu-noop", { note: "x" });
    expect(minLength.status).toBe(200);
    expect(minLength.body).toEqual({ noteId: null, duplicate: false, changes: [] });

    const maxLength = await postUpdate(app, "stu-noop", { note: "a".repeat(1000) });
    expect(maxLength.status).toBe(200);
    expect(maxLength.body).toEqual({ noteId: null, duplicate: false, changes: [] });

    // Case E: note validation errors
    expectApiError(await postUpdate(app, "stu-noop", { note: "" }), 400, ErrorCode.NOTE_REQUIRED);
    expectApiError(await postUpdate(app, "stu-noop", { note: "   " }), 400, ErrorCode.NOTE_REQUIRED);
    expectApiError(await postUpdate(app, "stu-noop", {}), 400, ErrorCode.NOTE_REQUIRED);
    expectApiError(await postUpdate(app, "stu-noop", { note: 123 }), 400, ErrorCode.INVALID_NOTE_TYPE);
    expectApiError(await postUpdate(app, "stu-noop", { note: null }), 400, ErrorCode.INVALID_NOTE_TYPE);
    expectApiError(
      await postUpdate(app, "stu-noop", { note: "a".repeat(1001) }),
      400,
      ErrorCode.NOTE_TOO_LONG,
    );

    const malformedJson = await request(app)
      .post("/students/stu-noop/updates")
      .set("Content-Type", "application/json")
      .send("{bad json");
    expectApiError(malformedJson, 400, ErrorCode.INVALID_JSON);

    // Case E: path/query validation errors
    expectApiError(
      await postUpdate(app, "stu@bad", { note: "I use TypeScript." }),
      400,
      ErrorCode.INVALID_STUDENT_ID,
    );
    expectApiError(
      await getProfile(app, "a".repeat(65)),
      400,
      ErrorCode.INVALID_STUDENT_ID,
    );
    expectApiError(
      await getProfile(app, "stu-noop", "?limit=abc"),
      400,
      ErrorCode.INVALID_LIMIT_FORMAT,
    );
    expectApiError(
      await getProfile(app, "stu-noop", "?limit=1.5"),
      400,
      ErrorCode.INVALID_LIMIT_FORMAT,
    );
    expectApiError(
      await getProfile(app, "stu-noop", "?limit=0"),
      400,
      ErrorCode.LIMIT_OUT_OF_RANGE,
    );
    expectApiError(
      await getProfile(app, "stu-noop", "?limit=51"),
      400,
      ErrorCode.LIMIT_OUT_OF_RANGE,
    );

    // No invalid or no-op request may have persisted the student
    expectApiError(await getProfile(app, "stu-noop"), 404, ErrorCode.STUDENT_NOT_FOUND);
  });

  it("returns 502/503 on extractor faults without partial writes", async () => {
    const extractor = new MockExtractor();
    const app = createApp({ db: createTestDatabase(), extractor });

    extractor.queueResponse({
      facts: [{ action: "add", category: "skills", value: "TypeScript" }],
    });
    const created = await postUpdate(app, "stu-1", { note: "I use TypeScript." });
    expect(created.status).toBe(201);
    expect((created.body as UpdateCreatedResponse).changes).toHaveLength(1);

    const beforeRes = await getProfile(app, "stu-1");
    expect(beforeRes.status).toBe(200);
    const beforeSnapshot = beforeRes.body as StudentProfileResponse;

    // Broken JSON output -> 502 with unchanged profile
    extractor.queueResponse("{broken json");
    const brokenJson = await postUpdate(app, "stu-1", { note: "I built a Discord bot." });
    expectApiError(brokenJson, 502, ErrorCode.EXTRACTOR_INVALID_OUTPUT);
    await expectProfileSnapshot(app, "stu-1", beforeSnapshot);

    // Zod schema-invalid output -> 502 with unchanged profile
    extractor.queueResponse({
      facts: [{ action: "invalid", category: "skills", value: 123 }],
    });
    const invalidSchema = await postUpdate(app, "stu-1", { note: "I joined robotics club." });
    expectApiError(invalidSchema, 502, ErrorCode.EXTRACTOR_INVALID_OUTPUT);
    await expectProfileSnapshot(app, "stu-1", beforeSnapshot);

    // Upstream timeout/error -> 503 with unchanged profile
    extractor.queueError(
      new AppError(503, ErrorCode.EXTRACTOR_UNAVAILABLE, "Upstream extractor timed out"),
    );
    const unavailable = await postUpdate(app, "stu-1", { note: "I want a design internship." });
    expectApiError(unavailable, 503, ErrorCode.EXTRACTOR_UNAVAILABLE);
    await expectProfileSnapshot(app, "stu-1", beforeSnapshot);

    // Broken extraction for an unseen student must not create the student
    extractor.queueResponse("{broken json");
    const unseenBroken = await postUpdate(app, "stu-unseen", { note: "I use TypeScript." });
    expectApiError(unseenBroken, 502, ErrorCode.EXTRACTOR_INVALID_OUTPUT);
    expectApiError(await getProfile(app, "stu-unseen"), 404, ErrorCode.STUDENT_NOT_FOUND);
  });
});
