# EduLens Student Profile API

Backend Engineer Intern Assessment submission using Node.js, TypeScript, and Express.

> Status: Runtime setup is ready. Business endpoints, database design, and automated tests are pending.

## Documentation

| Document | Purpose |
| --- | --- |
| [Assessment requirements](docs/Backend%20Engineer%20Intern%20Assessment_%20EduLens.md) | Original scope and review criteria. |
| [Business behavior](docs/behavior.md) | Placeholder for business rules, worked examples, and acceptance criteria. |
| [API contract](docs/openapi.yaml) | Placeholder for the final OpenAPI contract. |
| [Database design](docs/database.md) | Placeholder for the schema and data integrity decisions. |
| [AI workflow](AI_WORKFLOW.md) | Actual AI interactions, engineering decisions, and practical next steps. |

## Prerequisites

- Node.js 24 or newer (`.nvmrc` selects 24).
- npm. Setup was verified with Node.js 26.15.1 and npm 12.2.3.

## Setup and configuration

Install the dependencies from the committed lockfile:

```sh
npm ci
```

Optionally copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` in a POSIX shell).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port, an integer from 1 to 65535. Invalid values stop startup. |

The server loads an optional `.env` from the current working directory using Node.js's built-in environment loader. Existing environment variables take precedence. Run the commands from the project root.

The scaffold requires no API key or external service. TODO: Document the free extraction approach once implemented.

## Run

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run TypeScript with automatic restart on changes. |
| `npm run typecheck` | Check TypeScript types without emitting files. |
| `npm run build` | Compile the application into `dist/`. |
| `npm start` | Run `dist/server.js`; run the build first. |

For development:

```sh
npm run dev
```

To run the compiled application:

```sh
npm run build
npm start
```

The default address is `http://localhost:3000`. No routes are implemented yet, so requests receive Express's default `404` response.

## Try the API

The assessment requires these two endpoints. Their contracts are not designed yet.

| Endpoint | Purpose |
| --- | --- |
| `POST /students/:id/updates` | Accept a note and update the profile while preserving history and avoiding accidental duplicates. |
| `GET /students/:id/profile` | Read the current profile and recent changes traceable to source notes. |

TODO: Add runnable curl examples, any required initial data, and relevant response excerpts. Demonstrate a normal update, a repeated note, a changed goal, and invalid input against the final implementation.

## Tests

```sh
npm test
```

Vitest and Supertest are installed. No test files exist yet, so this command currently exits with code 1 and reports `No test files found`.

TODO: Add 2–3 meaningful automated tests with the business implementation and describe their coverage and remaining gaps here.

## Design decisions and limitations

TODO: Summarize the final update rules, extraction approach, assumptions, and known limitations. Link to the business behavior, API contract, and database design for details.
