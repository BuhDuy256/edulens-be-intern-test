# EduLens Student Profile API

> **Scope:** Quickstart guide to install, run, test, and try the two API endpoints locally. For system rules see [docs/design.md](docs/design.md); for HTTP schemas see [docs/openapi.yaml](docs/openapi.yaml); for SQLite schema see [docs/database.md](docs/database.md); for AI usage and 50k-scale next steps see [AI_WORKFLOW.md](AI_WORKFLOW.md).

Backend Engineer Intern Assessment service (Node.js, TypeScript, Express, SQLite) that turns short student notes into a living profile with traceable change history.

> Status: Design, OpenAPI contract, and SQLite schema are finalized. Endpoint implementation and automated tests are next.

## Quickstart

Requires **Node.js 24+** (`.nvmrc` selects `24`). Run from the repository root:

```sh
npm ci            # install dependencies from lockfile
npm run dev       # start dev server on http://localhost:3000
npm run typecheck # run TypeScript type checks
npm test          # run automated tests (Vitest + Supertest)
```

For a compiled run: `npm run build` followed by `npm start`.

## Configuration

Copy `.env.example` to `.env` if you need custom local settings (runs free out of the box with no API key required):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port (`1..65535`). |

*(Planned during implementation: `DB_PATH` for SQLite file location and `EXTRACTOR_MODE=rule\|llm` for opt-in free LLM extraction.)*

## Try the API

TODO (after implementation): Add runnable `curl` commands and response excerpts walking through the 5-step `stu-1` scenario in [docs/design.md](docs/design.md#primary-worked-scenario-stu-1-5-steps) (`GET` initial `404` → `POST` normal update → `POST` repeated note → `POST` drop + goal change → `POST` invalid input).

## Documentation

| Document | Covers |
| --- | --- |
| [System design](docs/design.md) | Request flow, extractor strategy, update/duplicate/atomicity rules, worked scenario, edge cases, and MVP limits. |
| [API contract](docs/openapi.yaml) | Exact HTTP paths, parameters, JSON schemas, validation bounds, and status codes. |
| [Database design](docs/database.md) | SQLite choice, 4-table DDL/constraints, and transaction/query rules. |
| [AI workflow](AI_WORKFLOW.md) | Actual AI usage, engineering trade-offs, and 50k-student scaling plan. |
| [Original assessment](docs/Backend%20Engineer%20Intern%20Assessment_%20EduLens.md) | Original prompt and review rubric. |
