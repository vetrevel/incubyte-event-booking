# Event Ticket Booking System

Full-stack **Event Ticket Booking System** built with **Test-Driven Development (TDD)** for the Incubyte TDD Kata.

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS v4, Vitest, React Testing Library
- **Backend**: Node.js (v22.24.0), Express, TypeScript, Zod, bcrypt, JSON Web Tokens (JWT), Vitest, Supertest
- **Database**: SQLite (persistent file) with Prisma ORM (`6.19.0`, `engineType = "client"`, `@prisma/adapter-better-sqlite3`, `better-sqlite3`)

## Project Structure

```text
.
├── backend/         # Express REST API, Prisma schema & migrations, Vitest + Supertest suite
├── frontend/        # React + Vite + Tailwind CSS v4 SPA, Vitest + RTL suite
├── prompts/         # Raw exported AI conversation history
└── test-reports/    # Saved test suite reports
```

## Architecture Decisions

- **Money Storage Rule (Step C+)**: All monetary values (event ticket prices and booking total price snapshots) must be stored as integer minor units (paise), not Prisma `Decimal`, because SQLite does not provide an exact decimal storage type suitable for relying on decimal arithmetic for money.
- **Persistent SQLite Path Resolution**: Both Prisma CLI and runtime `createPrisma()` resolve relative `file:` database URLs against `backend/prisma/`. Automated tests load `backend/.env.test` (`DATABASE_URL="file:./test.db"`) and run `prisma migrate deploy` in Vitest `globalSetup` so `dev.db` is never touched during test runs.

## Local Setup & Run Instructions

### Prerequisites

- Node.js `22.24.0` (`>=22 <23`, see `backend/.nvmrc`)
- npm

### 1. Backend Setup

```powershell
cd backend
copy .env.example .env
# Update JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD in .env
npm.cmd install
npx.cmd prisma generate
npx.cmd prisma migrate deploy
npm.cmd run seed   # or `npm run seed` (idempotent; promotes existing USER matching ADMIN_EMAIL without resetting password)
npm.cmd run dev
```

To run backend typecheck and tests:

```powershell
cd backend
npm.cmd run typecheck
npm.cmd test
```

### 2. Frontend Setup

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

To run frontend tests:

```powershell
cd frontend
npm.cmd test
```

## Screenshots

_Screenshots of the completed application will be added after the frontend UI is implemented._

## My AI Usage

### AI Tools and Roles

- **Antigravity** (underlying model from session settings: `Gemini 4 Hydrogen (High)`): Used as the coding agent for project scaffolding, Prisma SQLite adapter configuration, writing TDD tests and backend authentication implementation, running migrations, and verifying test suites.
- **Claude**: Used as an independent code reviewer to audit the Prisma SQLite configuration and repository history.
- **ChatGPT**: Used for technical planning, architecture guidance, prompt preparation, and independent code review.

### Git History & TDD Transparency

- The initial repository commit (`be33a11`) bundled the initial backend and frontend project scaffolding together with the first SQLite persistence RED test (`backend/tests/db.test.ts`). Its commit message does not reflect all 28 files included in that initial commit.
- The initial health check test (`backend/tests/health.test.ts`) and initial frontend smoke test (`frontend/src/tests/App.test.tsx`) were part of the initial scaffold and did not have separate RED commits.
- Strict feature-level RED-GREEN commit discipline began with the persistent SQLite hardening tests (`9a161fd` -> `73d5614`) and was followed for every Step B authentication feature (User Registration, User Login, JWT Authentication Middleware, Admin Authorization Middleware, and Idempotent Admin Seeding), with each feature committed as a failing RED test commit followed by a passing GREEN implementation commit.

### Reflection

_A complete reflection on how AI impacted the overall end-to-end workflow will be finalized upon completing the remaining milestones._
