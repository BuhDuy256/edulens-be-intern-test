# AI Workflow

## 1. Why use AI?

> Which parts of this project did you ask AI to help with (like setup, tests, or brainstorming), and which parts did you decide to design yourself? Why?

I followed one core rule when working with AI: **Get the big picture and constraints clear first, then use AI to catch blind spots and execute.**

I didn't split it strictly like "no AI for brainstorming, full AI for coding." Instead, I mapped out the big picture at the start of every phase myself. After that, AI stepped in as a critic, executor, or independent reviewer, but it did not set the direction or own the final decision.

| Phase | What I owned | How AI helped |
| --- | --- | --- |
| **API & DB Design** | Listed the 6 areas every API needs to cover (request contract, validation, AI dependencies, business rules, database writes/atomicity, and response/status codes) with initial questions for each. Split the list into sensible defaults vs. core product calls, then decided every core rule myself (4 categories, single active goal, history table, duplicates, error codes). | Reviewed my checklist to surface missing edge cases and extra business rules, proposed sensible defaults (like ID/timestamp formats and length limits), and drafted the design docs once I locked each decision. |
| **Setup & Structure** | Chose the tech stack (Node.js, TypeScript, Express, SQLite) and locked a standard layered architecture up front, then decided to enforce architecture and coding conventions through lint rules before letting AI write application code. | Generated the initial TypeScript/Express setup and configured `.oxlintrc.json` rules to automatically block cross-layer imports, stray `process.env` access, and convention violations while coding. |
| **Tests** | Decided what scenarios must pass (normal updates, duplicates, goal changes, bad input, broken AI JSON) and refused to weaken tests to fit code. | Drafted the 3 integration tests first (TDD) and reviewed them for missing assertions. |
| **Implementation** | Challenged and refined the plan until it matched my intent, set up an orchestrator workflow (via OpenCode) to split roles and save tokens, insisted on a working Gemini mode, and reviewed every change. | Each model played one role: Gemini orchestrated and kept specs aligned, DeepSeek implemented the endpoints and diff logic in a separate git worktree, and GLM audited the diff read-only before merge. |
| **Verification & Docs** | Ran the checks myself, tested persistence across a server restart, and ran a live Gemini smoke test. | Helped draft the README walkthrough and proofread the final docs. |

**Why do I split work this way?**
- **Catch blind spots and stay aligned:** When I map out the big picture first and talk it through with AI, I can verify that we actually share the same understanding on critical rules instead of discovering hidden blind spots later.
- **Stop bad outputs from snowballing:** AI always works off the input you give it. Imagine you let a weak design slip through phase 1: that bad output becomes the input for phase 2, and the mistakes keep compounding. Locking down specs, architecture, and lint rules early stops that chain reaction.
- **Delegate only what I can verify objectively:** Once the rules, tests, and lint boundaries are clear, I can hand off boilerplate and scoped coding with confidence because automated checks tell me right away if something broke. Splitting roles across models also lets a separate model review the diff while keeping token costs down.

## 2. How did AI help with the reasoning?

> Share 2–3 real examples (including actual prompts you used) showing how you used AI to plan your database tables or handle tricky cases (like when a student changes their mind about a goal). Also share at least one mistake, bad idea, or over-complicated code from AI that you caught and fixed.

### Example 1: Handling duplicate notes without breaking `A -> B -> A` cases

- **Context:** In my API design checklist, I marked duplicate handling as a rule I wanted to decide myself. I wanted to stop double-clicks or retries from adding repeated rows to the history, without treating a normal retry as an error.
- **What happened:** AI gave me three response options (`200 OK` no-op, `201` with empty changes, or `409 Conflict`) and pointed out a database trap I had missed: putting `UNIQUE(student_id, normalized_text)` on the `notes` table would block a student from ever going back to an old choice (like switching goals `backend -> design -> backend`, or leaving and rejoining a club). When comparing `200` and `409`, I disagreed with `409` because a student note is not a unique identity resource like an email or username. A repeated note is just a harmless retry when the profile is already up to date.
- **Prompt:**
  > "Good catch on the `A -> B -> A` trap. Still, a student note is not a unique identity resource like an email or username, so `409 Conflict` doesn't fit here. Isn't it better to treat a repeated note as a `200 OK` (`duplicate: true`) retry, return `duplicate: true` only when it matches the last note or all extracted items are already active, and put the unique constraint on active `profile_items` instead?"
- **Outcome:** We kept `notes` free of a global unique constraint, returned `200 OK` (`duplicate: true`) when a note matches the latest note or all extracted items are already active, and enforced uniqueness only on active `profile_items` (`UNIQUE(student_id, category, normalized_key)` plus a single-goal unique index in [docs/database.md](docs/database.md)). We then verified exact retries (`200`), `"  typescript  "` normalization (`200`), and `A -> B -> A` switches (`201`) in [tests/integration/student.api.test.ts](tests/integration/student.api.test.ts).

### Example 2: Rejecting AI's folder layout and catching a missing test case

- **Context:** Before writing any application code, I wanted a standard Express + TypeScript layered structure (`routes -> controllers -> services -> repositories`) that is easy to trace and easy to guard with lint rules.
- **What happened:** While I was still feeding project context into AI, it jumped ahead and suggested a mixed layout (`http/`, `domain/`, `db/`), which felt less familiar for a standard Express codebase and harder to guard cleanly with simple layer rules. After I pushed back, AI proposed a layered layout, but then second-guessed itself during a rubric check and suggested merging layers back together and dropping `GeminiExtractor` (since the prompt allows a rule-based helper without an API key) just to look smaller. I disagreed with both shortcuts because every file had one clear job and no unused code. On the flip side, asking AI to check our design against the assessment rubric did catch one real gap I had missed: none of our test cases covered the `interests` category.
- **Prompt:**
  > "The `http/domain/db` layout isn't as standard for Express + TypeScript, and merging layers back together just makes the code harder to read and guard. Keep the layered structure and keep `GeminiExtractor` working, then check the whole design against the assessment requirements to see if we missed any edge cases or categories."
- **Outcome:** We kept the layered structure under `src/`, added boundary rules in [.oxlintrc.json](.oxlintrc.json) to block cross-layer imports while AI was generating code, and added an `interests` test case (`"distributed systems"`) to [tests/integration/student.api.test.ts](tests/integration/student.api.test.ts).

### Example 3: Catching hidden logic and error-handling bugs with a separate reviewer model

- **Context:** In my orchestrator setup, I did not want the same AI model to write the code and approve its own diff. Even after all 3 automated tests passed, I had a separate model (GLM) review DeepSeek's diff against the design docs before merging.
- **What happened:** Even with green tests, the review found two real bugs in the AI-written code:
  1. In [src/services/profile-diff.service.ts](src/services/profile-diff.service.ts), if one note updated a student's goal and then dropped that same goal, the code wrote an extra `updated` log entry for a value that was never saved in the database.
  2. In [src/services/extractors/gemini.extractor.ts](src/services/extractors/gemini.extractor.ts), `isTransientError` treated every `TypeError` as a network timeout and retried it, which would hide real coding bugs as `503` errors instead of `500`.
- **Prompt:**
  > "Review this diff against `docs/design.md` and `docs/openapi.yaml` like an independent reviewer. Don't trust that green tests mean the code is bug-free. Flag any edge cases in profile diffing, error handling, or retry logic, then fix the findings without weakening our tests."
- **Outcome:** We collapsed the goal update-then-remove case into one clean `removed` log using the original saved goal, narrowed `TypeError` retries in `gemini.extractor.ts` to real fetch/network errors only, and re-ran `npm run check` and a second review round until no findings remained.

## 3. What changes with 50,000 students and real AI calls?

> Imagine you join EduLens next week and 50,000 students start sending notes to your API using real AI calls. What 2–3 problems would show up first (slow responses, AI mistakes, cost, two updates at the same time), and how would you improve the system next?

*(Note: In this project, I only tested the offline suite, file-backed SQLite across a server restart, and a small live Gemini smoke test. The 3 issues below are predictions based on the current code, not load-test numbers.)*

Here is the target 50k flow that separates fast `202` ingestion from ordered background extraction:

```mermaid
flowchart LR
    post["POST /students/:id/updates"] -->|"validate + rate limit"| api["API Server"]
    api -->|"save pending note"| db[("PostgreSQL")]
    api -->|"202 Accepted"| client["Student"]
    api -->|"enqueue by studentId"| queue["Message Queue"]
    queue -->|"ordered per student"| worker["Worker"]
    worker -->|"LLM call (timeout + retry + breaker)"| llm["Gemini API"]
    worker -->|"commit profile + logs"| db
    worker -->|"after max retries"| dlq["Dead-Letter Queue"]
```

### 1. Slow AI calls and two updates hitting the same student at once

- **Cause:** Right now, `StudentService.processStudentUpdate` ([src/services/student.service.ts](src/services/student.service.ts)) waits for `extractor.extract(rawNote)` directly inside the `POST` request, and then writes to a single-writer SQLite database ([src/repositories/student.repository.ts](src/repositories/student.repository.ts)).
- **Impact:** Real LLM calls typically take 1-3+ seconds (and get slower under traffic), so students hit slow screens or timeouts. If the same student sends two notes almost at the same time, both requests can read the same old `profile_items` and overwrite each other's goal. SQLite's write lock also queues up unrelated students.
- **Detection:** Watch `POST` p95/p99 response time, timeout and `503` rates, queue lag, and database lock or unique-constraint errors.
- **First fix:** Move from SQLite to PostgreSQL. Change `POST /students/:id/updates` to validate the note, save it with `status = "pending"` (plus an `Idempotency-Key`), push a job to a message queue, and return `202 Accepted` right away. Have workers process jobs grouped by `studentId` so one student's notes run in order while different students scale in parallel.

### 2. AI extraction mistakes (slang, typos, and made-up facts)

- **Cause:** `RuleBasedExtractor` only matches simple English patterns, and `GeminiExtractor` relies on one static prompt (`SYSTEM_INSTRUCTION` in [src/services/extractors/gemini.extractor.ts](src/services/extractors/gemini.extractor.ts)) with no automated eval set.
- **Impact:** Real students use slang, typos, mixed languages, and vague sentences. Missing real achievements or adding wrong skills/goals breaks trust in the profile and ruins downstream roadmap advice.
- **Detection:** Track sudden jumps in no-op responses (`changes: []` on non-duplicate notes), `502` schema failures, and cases where a student removes a skill or goal right after the AI added it.
- **First fix:** Sample stored `notes` and `change_logs`, strip out personal data (PII), and build a small golden eval dataset of hard notes (drops, goal switches, vague phrasing). Run this eval automatically before every prompt or model change. Over time, handle simple, clear patterns with cheap rules first and send only tricky notes to the LLM.

### 3. LLM rate limits (`429`), outages, and growing token costs

- **Cause:** [src/services/extractors/gemini.extractor.ts](src/services/extractors/gemini.extractor.ts) currently runs up to 2 retries with a `15s` timeout per attempt right inside the HTTP request, with no circuit breaker, no dead-letter queue (DLQ), and no per-student rate limit.
- **Impact:** Traffic spikes hit provider `429` limits and cause waves of failed note submissions, while retries and noisy repeated notes push API costs up fast.
- **Detection:** Split upstream errors by type (`429`, `5xx`, timeout, `502` bad JSON), track retries per job, watch DLQ size, and monitor token cost per student per day.
- **First fix:** Move retry logic into the background worker with a shorter timeout, backoff + jitter (only for temporary `429`/`503`/network errors), a circuit breaker when the provider goes down, and a DLQ (with at most 1 re-prompt to fix broken JSON). Instead of silently falling back to weaker rules during a long outage, switch to an explicit degraded mode (visible to users and ops) and replay queued notes once the LLM recovers. Keep costs under control by blocking duplicate notes early and adding per-student rate limits before calling the LLM.
