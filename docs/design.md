# System Design

> **Scope:** Explains request flow, extractor strategy, update/duplicate/atomicity rules, verification scenarios, and MVP limits. For exact HTTP/JSON contracts see [openapi.yaml](openapi.yaml); for SQLite schema and constraints see [database.md](database.md).

## Request Flow

```mermaid
flowchart TD
    post["POST /students/:id/updates"] --> val["1. Validate :id & JSON body"]
    val -->|"Invalid"| e400["400 Bad Request"]
    val -->|"Valid"| dupFast["2. Consecutive duplicate check"]
    dupFast -->|"Matches latest note"| ok200d["200 OK (duplicate: true)"]
    dupFast -->|"New text"| ext["3. Extractor.extract(note) + Zod"]
    ext -->|"Broken JSON / schema"| e502["502 Bad Gateway"]
    ext -->|"Timeout / rate limit"| e503["503 Service Unavailable"]
    ext -->|"Valid facts"| diff["4. State diff vs active profile"]
    diff -->|"0 effective changes"| ok200n["200 OK (noteId: null)"]
    diff -->|">= 1 change"| tx["5. Single SQLite Transaction"]
    tx -->|"Error -> ROLLBACK"| e500["500 Internal Server Error"]
    tx -->|"COMMIT"| ok201["201 Created ({ noteId, duplicate, changes })"]
```

- **`POST /students/:id/updates`:** Auto-creates the student on first persisted update (no `POST /students` endpoint). Uses Command-Query Separation: returns only `{ noteId, duplicate, changes }` (`201` on persisted write, `200` with `noteId: null` on duplicate/no-op); read the full profile via `GET`.
- **`GET /students/:id/profile`:** Returns `404 STUDENT_NOT_FOUND` for unseen `:id`; otherwise returns a self-contained Read View (`profile` + newest-first `recentChanges` joined with `sourceNoteText`, default `limit=20`, max `50`).
- **Errors:** All client input errors map to `400` distinguished by `error.code`; extractor faults map to `502`/`503`; unexpected failures map to `500`. Exact schemas live in [openapi.yaml](openapi.yaml).

## Extractor Strategy

Selected explicitly via `EXTRACTOR_MODE` behind one `Extractor` interface:

| Mode / Class | Role | Failure Behavior |
| --- | --- | --- |
| `EXTRACTOR_MODE=rule` (`RuleBasedExtractor`, default) | Offline, zero-key, deterministic extraction for local runs and normal tests. | Output validated with Zod; errors fail fast (`502`). |
| `EXTRACTOR_MODE=llm` (`GeminiExtractor`, opt-in) | Optional free Gemini API via `GEMINI_API_KEY` (and optional `GEMINI_MODEL`). Fails at startup if key is missing. | Short timeout + 1–2 retries (backoff + jitter) on transient `429`/`503`/network only; never retries `400`/`401`/`403`; **no silent fallback** to rule-based (`502`/`503`, zero DB writes). |
| `MockExtractor` (tests only) | Injects broken JSON, schema mismatch, or timeout deterministically in `npm test`. | Verifies `502`/`503` responses and DB atomicity offline. |

## Profile Update, Duplicate & Atomicity Rules

- **Categories & provenance:** 4 fixed categories — `skills`, `interests`, `experiences` (projects, clubs, internships), and `goals`. Every active item in `profile` carries `{ value, sourceNoteId, updatedAt }`. IDs use `crypto.randomUUID()`; timestamps use ISO 8601 UTC.
- **Normalization:** Match duplicates on `normalizedKey = value.trim().replace(/\s+/g, ' ').toLowerCase()` while preserving original `displayValue` (`"TypeScript"` matches `"  typescript  "`).
- **Add / Drop / Re-add:** Adding inserts into active `profile_items` and appends `added` in `change_logs`. Dropping `DELETE`s the active row and appends `removed` (`oldValue`, `newValue: null`); dropping an absent item is a safe no-op (no fake `removed` log). Re-adding a previously dropped item inserts normally and logs `added`.
- **Goal conflict:** Single active primary goal (`goals` = active Living Roadmap destination; parallel exploratory topics belong in `interests`). A differing new goal supersedes the current goal and logs `updated` (`oldValue` → `newValue`).
- **Duplicates (`200 OK`, `noteId: null, duplicate: true, changes: []`):** Triggered when normalized text matches the student's immediately preceding note OR state-diff yields zero changes for already-active facts. No global unique hash across all history, so `A → B → A` reversals (`backend → design → backend`, `join → drop → rejoin`) succeed normally (`201`).
- **No-op & ambiguous notes (`200 OK`, `noteId: null, duplicate: false, changes: []`):** Valid text with zero extractable facts causes zero DB writes (an unseen student stays `404` on `GET`). Uncertain phrasing (*"maybe try Rust"*) is ignored (precision > recall). Mixed notes with at least one effective change persist normally (`201`) and skip only the no-op clause.
- **Atomicity:** Validation, extraction, and Zod checks complete before opening a DB transaction. All mutations execute in one SQLite transaction (see [database.md](database.md)), guaranteeing zero partial writes on failure.

## Worked Scenario & Verification Matrix

### Primary Worked Scenario (`stu-1`, 5 Steps)

| Step | Request | Expected Response | Expected `GET /students/stu-1/profile` |
| --- | --- | --- | --- |
| **1. Initial** | `GET /students/stu-1/profile` | `404` (`STUDENT_NOT_FOUND`) | Student does not exist. |
| **2. Normal** | `POST` `"I joined biology club, built a Discord bot in TypeScript, and want a remote backend internship."` | `201` (`note-1`, `duplicate: false`, 4 `added`) | `skills: [TypeScript]`, `experiences: [biology club, Discord bot]`, `goals: [remote backend internship]`; `recentChanges`: 4 `added` linked to `note-1`. |
| **3. Repeat** | `POST` *(exact same note as Step 2)* | `200` (`noteId: null`, `duplicate: true`, `changes: []`) | Identical to Step 2 (still 4 `recentChanges`, no new `notes` row). |
| **4. Goal + Drop** | `POST` `"I dropped biology club and now want a UI/UX design internship."` | `201` (`note-2`, `removed: biology club`, `updated: goal`) | `experiences: [Discord bot]`, `goals: [UI/UX design internship]`; `recentChanges`: 6 entries newest-first, top 2 linked to `note-2`. |
| **5. Error / Fault** | `POST` `{ "note": "   " }` **and** `MockExtractor` broken JSON | `400` (`NOTE_REQUIRED`) **and** `502` (`EXTRACTOR_INVALID_OUTPUT`) | Identical to Step 4 (zero partial writes). |

### Edge-Case Verification Matrix

| Case | Scenario | Expected Result |
| --- | --- | --- |
| **A** | `A → B → A`: switch goal back (`design` → `backend`) and rejoin `biology club` | `201 Created`; not falsely blocked as duplicate (`updated` + `added`). |
| **B** | Normalization: Note 1 `"TypeScript"`, Note 2 `"  typescript  "` | No duplicate skill; `displayValue` stays `"TypeScript"`. |
| **C** | First note drops absent `"biology club"` while adding `"Discord bot"`, `"TypeScript"`, and interest `"distributed systems"` | `201 Created`; persists all 3 additions (covering `interests`), skips absent drop with no fake `removed` log. |
| **D** | Unseen `stu-noop` sends `"Had coffee today"` or `"maybe try Rust someday"` | `200 OK` (`noteId: null, duplicate: false, changes: []`), zero DB writes; `GET` stays `404`. |
| **E** | Boundaries: `note.trim().length` `0` (`NOTE_REQUIRED`), non-string (`INVALID_NOTE_TYPE`), `1` (valid), `1000` (valid), `1001` (`NOTE_TOO_LONG`); bad JSON (`INVALID_JSON`), bad `:id` (`INVALID_STUDENT_ID`), `?limit=abc\|1.5` (`INVALID_LIMIT_FORMAT`), `?limit=0\|51` (`LIMIT_OUT_OF_RANGE`) | All invalid inputs return `400` with separated `error.code` values and zero DB writes. |
| **F** | `MockExtractor` broken JSON/schema (`502`) or timeout/`429`/`503` (`503`) | Returns `502`/`503`; pre- and post-request `GET` snapshots match. |
| **G** | Cross-student isolation: mutate `stu-2` | Never alters or leaks into `stu-1`. |
| **H** | Ordering & cap: `GET /students/stu-1/profile?limit=2` with 6 changes | `200 OK`, returns only the 2 newest entries (`createdAt DESC`, write-order tie-breaker). |

### Acceptance Criteria (3 Offline Automated Tests)
1. **Lifecycle & state transitions:** Primary Steps 1–4 + Cases A, B, C, G, H (verifying HTTP responses and persisted `GET` state).
2. **Validation, boundaries & no-op:** Cases D and E (`400`, `404`, `200` no-op with zero DB writes).
3. **Extractor fault injection & atomicity:** Case F (`502`/`503` with unchanged DB state).

## MVP Scope & Assumptions

- Single-process Node.js + SQLite with sequential, chronological updates per student.
- Deliberately out of scope: auth/JWT/RBAC (`401`/`403`), rate limiting (`429`), frontend UI, extra CRUD endpoints, Docker/queue infra, and load/fuzz tests. High-scale evolution (PostgreSQL, async `202` + Message Queue partitioned by `studentId`, layered LLM resilience, eval datasets from anonymized raw notes) is covered in [AI_WORKFLOW.md](../AI_WORKFLOW.md).
