# EduLens Student Profile API

> **Scope:** Quickstart guide to install, run, test, and try the two API endpoints locally. For system rules see [docs/design.md](docs/design.md); for HTTP schemas see [docs/openapi.yaml](docs/openapi.yaml); for SQLite schema see [docs/database.md](docs/database.md); for AI usage and 50k-scale next steps see [AI_WORKFLOW.md](AI_WORKFLOW.md).

Backend Engineer Intern Assessment service (Node.js 24, TypeScript, Express 5, built-in `node:sqlite`) that turns short student notes into an up-to-date profile with traceable change history. Runs **100% free and offline out of the box** with no external database or API key required.

## Quickstart

Requires **Node.js 24+** (`.nvmrc` selects `24`). Run from the repository root:

```sh
npm ci            # install dependencies from lockfile
npm run dev       # start dev server on http://localhost:3000 (rule-based, file SQLite)
npm run check     # run typecheck + oxlint + automated tests
```

Individual commands:

```sh
npm run typecheck # TypeScript check across src/ and tests/
npm run lint      # oxlint + type-aware architecture guardrails
npm test          # 3 offline integration tests (Vitest + Supertest + :memory: SQLite)
npm run build     # compile src/ to dist/
npm start         # run compiled server (node dist/server.js)
```

## Configuration

Copy `.env.example` to `.env` if you want to override defaults. No API key is needed in default `rule` mode:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port (`1..65535`). |
| `DB_PATH` | `./data/db.sqlite` | SQLite file path (auto-creates parent directory, enables `WAL`; use `:memory:` for ephemeral runs). |
| `EXTRACTOR_MODE` | `rule` | `rule` (default offline deterministic extractor) or `llm` (opt-in Gemini extractor; fails fast if key is missing). |
| `GEMINI_API_KEY` | *(empty)* | Required only when `EXTRACTOR_MODE=llm`. Sent exclusively via the `x-goog-api-key` header. |
| `GEMINI_PROVIDER` | `aistudio` | `aistudio` (`generativelanguage.googleapis.com/v1beta`) or `vertex` (`aiplatform.googleapis.com/v1`, Vertex AI Express Mode). |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model name used when `EXTRACTOR_MODE=llm`. |

## Try the API

Start the server (`npm run dev`, or `npm run build && npm start`), then walk through the 5-step `stu-1` scenario from [docs/design.md](docs/design.md#primary-worked-scenario-stu-1-5-steps). Each `POST` is followed by a `GET` so you can compare the persisted profile and history directly.

### 1. Initial read (unseen student → `404`)

```sh
curl -i http://localhost:3000/students/stu-1/profile
```

```json
// 404 Not Found
{
  "error": {
    "code": "STUDENT_NOT_FOUND",
    "message": "Student profile not found."
  }
}
```

### 2. Normal update (`201 Created`) + read profile

```sh
curl -i -X POST http://localhost:3000/students/stu-1/updates \
  -H "Content-Type: application/json" \
  -d '{"note":"I joined biology club, built a Discord bot in TypeScript, and want a remote backend internship."}'

curl -s http://localhost:3000/students/stu-1/profile
```

```json
// POST → 201 Created (excerpt)
{
  "noteId": "<note-1-uuid>",
  "duplicate": false,
  "changes": [
    { "id": "<uuid>", "action": "added", "category": "experiences", "oldValue": null, "newValue": "biology club" },
    { "id": "<uuid>", "action": "added", "category": "experiences", "oldValue": null, "newValue": "Discord bot" },
    { "id": "<uuid>", "action": "added", "category": "skills", "oldValue": null, "newValue": "TypeScript" },
    { "id": "<uuid>", "action": "added", "category": "goals", "oldValue": null, "newValue": "remote backend internship" }
  ]
}
```

```json
// GET → 200 OK (excerpt: active profile linked to note-1 + 4 recentChanges)
{
  "studentId": "stu-1",
  "profile": {
    "skills": [{ "value": "TypeScript", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" }],
    "interests": [],
    "experiences": [
      { "value": "biology club", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" },
      { "value": "Discord bot", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" }
    ],
    "goals": [{ "value": "remote backend internship", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" }]
  },
  "recentChanges": [
    {
      "id": "<uuid>",
      "action": "added",
      "category": "goals",
      "oldValue": null,
      "newValue": "remote backend internship",
      "sourceNoteId": "<note-1-uuid>",
      "sourceNoteText": "I joined biology club, built a Discord bot in TypeScript, and want a remote backend internship.",
      "createdAt": "2026-12-29T06:13:53.615Z"
    }
  ]
}
```

### 3. Repeated note (`200 OK`, `duplicate: true`) + verify unchanged state

```sh
curl -i -X POST http://localhost:3000/students/stu-1/updates \
  -H "Content-Type: application/json" \
  -d '{"note":"I joined biology club, built a Discord bot in TypeScript, and want a remote backend internship."}'

curl -s http://localhost:3000/students/stu-1/profile
```

```json
// POST → 200 OK (zero DB writes; GET output is byte-for-byte identical to Step 2 with 4 recentChanges)
{ "noteId": null, "duplicate": true, "changes": [] }
```

### 4. Drop experience + change goal (`201 Created`) + read latest 2 changes

```sh
curl -i -X POST http://localhost:3000/students/stu-1/updates \
  -H "Content-Type: application/json" \
  -d '{"note":"I dropped biology club and now want a UI/UX design internship."}'

curl -s "http://localhost:3000/students/stu-1/profile?limit=2"
```

```json
// POST → 201 Created
{
  "noteId": "<note-2-uuid>",
  "duplicate": false,
  "changes": [
    { "id": "<uuid>", "action": "removed", "category": "experiences", "oldValue": "biology club", "newValue": null },
    { "id": "<uuid>", "action": "updated", "category": "goals", "oldValue": "remote backend internship", "newValue": "UI/UX design internship" }
  ]
}
```

```json
// GET ?limit=2 → 200 OK (biology club removed, goal superseded to note-2, 2 newest of 6 changes returned)
{
  "studentId": "stu-1",
  "profile": {
    "skills": [{ "value": "TypeScript", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" }],
    "interests": [],
    "experiences": [{ "value": "Discord bot", "sourceNoteId": "<note-1-uuid>", "updatedAt": "2026-12-29T06:13:53.615Z" }],
    "goals": [{ "value": "UI/UX design internship", "sourceNoteId": "<note-2-uuid>", "updatedAt": "2026-12-29T06:13:54.044Z" }]
  },
  "recentChanges": [
    {
      "id": "<uuid>",
      "action": "updated",
      "category": "goals",
      "oldValue": "remote backend internship",
      "newValue": "UI/UX design internship",
      "sourceNoteId": "<note-2-uuid>",
      "sourceNoteText": "I dropped biology club and now want a UI/UX design internship.",
      "createdAt": "2026-12-29T06:13:54.044Z"
    },
    {
      "id": "<uuid>",
      "action": "removed",
      "category": "experiences",
      "oldValue": "biology club",
      "newValue": null,
      "sourceNoteId": "<note-2-uuid>",
      "sourceNoteText": "I dropped biology club and now want a UI/UX design internship.",
      "createdAt": "2026-12-29T06:13:54.044Z"
    }
  ]
}
```

### 5. Invalid blank note (`400 Bad Request`) + verify unchanged state

```sh
curl -i -X POST http://localhost:3000/students/stu-1/updates \
  -H "Content-Type: application/json" \
  -d '{"note":"   "}'

curl -s "http://localhost:3000/students/stu-1/profile?limit=2"
```

```json
// POST → 400 Bad Request (zero DB writes; GET output matches Step 4)
{
  "error": {
    "code": "NOTE_REQUIRED",
    "message": "Note is required and cannot be blank.",
    "details": [{ "field": "note", "issue": "Note cannot be blank." }]
  }
}
```

## Project Structure

```text
src/
├── server.ts                         # Entrypoint: load .env, validate config, open DB, graceful shutdown
├── app.ts                            # Composition root: createApp({ db, extractor })
├── config/
│   ├── env.ts                        # Zod-validated environment config
│   └── database.ts                   # node:sqlite connection, PRAGMAs (foreign_keys, WAL), schema DDL
├── routes/student.routes.ts          # Express routes wired with validation middlewares
├── controllers/student.controller.ts # Thin HTTP handlers
├── services/
│   ├── student.service.ts            # Update orchestration: dup check, extraction, diff, commit
│   ├── profile-diff.service.ts       # Pure domain diffing: normalization, add/drop/re-add, goal replace
│   └── extractors/
│       ├── extractor.interface.ts    # Extractor contract + Zod schema
│       ├── rule.extractor.ts         # Default offline deterministic extractor
│       └── gemini.extractor.ts       # Opt-in Gemini extractor (AI Studio / Vertex, bounded retries)
├── repositories/student.repository.ts# SQLite queries + single BEGIN IMMEDIATE transaction
├── validators/student.validator.ts   # Input validation mapped to granular OpenAPI error codes
├── middlewares/
│   ├── validate.middleware.ts        # Request validation middleware
│   └── error.middleware.ts           # Centralized Express 5 error handler
├── errors/app.error.ts               # AppError + 11 ErrorCode constants
└── types/student.types.ts            # Shared API & domain DTOs

tests/
├── integration/student.api.test.ts   # 3 offline integration tests
└── helpers/mock.extractor.ts         # Fault-injection extractor for 502/503 tests
```

## Documentation

| Document | Covers |
| --- | --- |
| [System design](docs/design.md) | Request flow, extractor strategy, update/duplicate/atomicity rules, worked scenario, edge cases, and MVP limits. |
| [API contract](docs/openapi.yaml) | Exact HTTP paths, parameters, JSON schemas, validation bounds, and status codes. |
| [Database design](docs/database.md) | SQLite choice, 4-table DDL/constraints, and transaction/query rules. |
| [AI workflow](AI_WORKFLOW.md) | Actual AI usage, engineering trade-offs, and 50k-student scaling plan. |
| [Original assessment](docs/Backend%20Engineer%20Intern%20Assessment_%20EduLens.md) | Original prompt and review rubric. |
