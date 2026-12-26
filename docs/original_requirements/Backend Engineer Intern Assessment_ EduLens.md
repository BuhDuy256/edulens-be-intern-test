# Backend Engineer Intern Assessment

EduLens Founding Internship Program  |  Simple & Creative Backend Challenge

> **Time Needed:** About 3–4 hours. Keep it small and focused (just 2 API endpoints, no frontend needed).
>
> **Tech Stack:** Node.js + TypeScript preferred (or your strongest backend language) + PostgreSQL, MongoDB, or SQLite.
>
> **Using AI Tools:** 100% allowed and encouraged! We want to see why and how you use AI to think and check your code.

## 1. The Idea: Turning Student Notes into a Living Profile

At EduLens, we are building a "Google Maps for student journeys." Behind the scenes, we keep a **Student Profile** with each student's skills, interests, past projects, and career goals. In real life, students do not fill out long forms every week. Instead, they share short notes like: "I dropped biology club, built a Discord bot in TypeScript, and now want a remote backend internship." Your API will turn notes like that into clean profile updates.

### How Your Small Backend API Works

```mermaid
flowchart LR
    s1["Step 1: Send a Note"] --> s2["Step 2: Check & Extract"] --> s3["Step 3: Update Smartly"] --> s4["Step 4: Read Profile"]
```

1. **Send a Note:** Student sends a short text update.
2. **Check & Extract:** Validate input & pull out key info.
3. **Update Smartly:** Save changes & keep old history.
4. **Read Profile:** Return profile + what changed.

*No paid AI key needed: use a free AI API or a simple helper function in code.*

### What You Will Build (Just 2 API Endpoints)

Build a small REST API service. You do not need a paid AI key: you can use a free AI API (like Gemini or OpenRouter) OR write a simple mock/rule-based helper function so anyone can run your project for free:

| Endpoint / Part | What It Should Do (In Plain Words) |
| --- | --- |
| **POST /students/:id/updates** | Accept a short note from a student (for example, a project update or new goal). Pull out structured info (skills, interests, experiences, goals) and update their profile safely without erasing their older history or saving accidental duplicates. |
| **GET /students/:id/profile** | Return the student's current profile along with a short "what changed recently" log so we can see which note added or updated each item. |
| **Safety Checks & Basic Tests** | Check for bad or empty input (like blank text, super long text, or broken JSON from an AI response) so the server returns helpful error messages instead of crashing. Include 2–3 simple tests. |

## 2. Using AI: Tell Us How You Think (Required)

We know you will use AI tools like ChatGPT, Claude, Cursor, or Copilot, and **we encourage it!** Anyone can generate boilerplate code, so **we want to see how you think as an engineer**. Add a short file named **`AI_WORKFLOW.md`** to your project and answer these 3 questions in your own everyday words:

1. **Why did you use AI?** Which parts of this project did you ask AI to help with (like setup, tests, or brainstorming), and which parts did you decide to design yourself? Why?
2. **How did you use AI to think through the problem?** Share 2–3 real examples (including actual prompts you used) showing how you used AI to plan your database tables or handle tricky cases (like when a student changes their mind about a goal). Also share at least one mistake, bad idea, or over-complicated code from AI that you caught and fixed.
3. **How will you go forward from here?** Imagine you join EduLens next week and 50,000 students start sending notes to your API using real AI calls. What 2–3 problems would show up first (slow responses, AI mistakes, cost, two updates at the same time), and how would you improve the system next?

## 3. What to Submit & What to Skip

- **GitHub Repo/Drive Link:** Organized code, a `.env.example` file, and a clear README showing how to start the server and test both endpoints (sample `curl` commands or Postman/Bruno file).
- **2–3 Simple Automated Tests:** Show one normal update working and one tricky/invalid input handled cleanly (deploying a live URL on Cloudflare Workers or Render is optional, not required).
- **Your** **`AI_WORKFLOW.md`** **File:** Written in your own honest voice (please do not submit a generic AI-written essay!).
- **What to Skip (Save Your Time):** Please do NOT build login/JWT auth, a frontend website, complex Docker setups, or 10 extra CRUD endpoints. Keep it small and solid.

## 4. How We Review Your Work

Here is the exact checklist our team uses to review every submission fairly:

| What We Look At | Weight | What Great Looks Like | What to Avoid |
| --- | --- | --- | --- |
| **Clear API & Database Design** | 25% | Simple, sensible database structure that keeps both the student's current profile and a log of recent notes. | Overwriting one giant text field and losing all past history. |
| **Safety Checks & Working Tests** | 30% | Validates inputs and AI responses, handles duplicate or conflicting notes, and runs cleanly out of the box. | Server crashes when given empty text or unexpected JSON. |
| **How You Think with AI** | 25% | Real prompt examples showing how you questioned AI, tested its output, and fixed weak spots yourself. | Copy-pasting huge AI folders full of unused code or bugs you cannot explain. |
| **Next Steps & Practical Ideas** | 20% | Clear, practical ideas for handling slow AI calls, background jobs, and profile accuracy as users grow. | Listing random buzzwords without connecting them to your API. |
