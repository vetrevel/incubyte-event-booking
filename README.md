# Event Ticket Booking System

Full-stack **Event Ticket Booking System** built with strict **Test-Driven Development (TDD)** for the Incubyte TDD Kata.

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS v4, Vitest, React Testing Library
- **Backend**: Node.js, Express, TypeScript, Zod, bcrypt, JSON Web Tokens (JWT), Vitest, Supertest
- **Database**: SQLite (persistent file) with Prisma ORM (`6.19.0`, `engineType = "client"`, `@prisma/adapter-better-sqlite3`)

## Project Structure

```text
.
├── backend/         # Express REST API, Prisma schema & migrations, Vitest + Supertest suite
├── frontend/        # React + Vite + Tailwind CSS v4 SPA, Vitest + RTL suite
├── prompts/         # Raw exported AI conversation history
└── test-reports/    # Saved test suite reports
```

## Local Setup & Run Instructions

### Prerequisites

- Node.js (v20+ recommended; verified with v26.15.0)
- npm

### 1. Backend Setup

```powershell
cd backend
copy .env.example .env
npm.cmd install
npx.cmd prisma generate
npx.cmd prisma migrate deploy
npm.cmd run dev
```

To run backend tests:

```powershell
cd backend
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

_This section will document all AI tools used, how they were leveraged across the TDD workflow, and reflections upon completion of the project._
