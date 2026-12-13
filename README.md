# Event Ticket Booking System

Full-stack **Event Ticket Booking System** built using strict **Test-Driven Development (TDD)** for the Incubyte TDD Kata. Users can register, sign in, browse and search upcoming events, book tickets atomically, and cancel eligible reservations; administrators can create and edit events, add seat capacity, and delete events without booking history.

## Overview & Key Features

- **Authentication & Role-Based Access**: User registration (`USER` role enforced server-side), bcrypt password hashing, JWT bearer tokens, and route/endpoint protection (`USER` vs `ADMIN`).
- **Event Discovery & Multi-Filter Search**: Upcoming-only listing (`dateTime > now`), combined `AND` search across partial case-insensitive name/venue, exact case-insensitive category, IST (`Asia/Kolkata`) date bounds, and inclusive rupee price ranges.
- **Transactional Ticket Booking & Cancellation**: Atomic conditional seat decrements and restorations inside Prisma interactive transactions, capturing ticket price snapshots (`unitPricePaise`, `totalPricePaise`) at booking time.
- **Admin Event Management**: Upcoming event dashboard, IST create/edit modal (blocking `seatsAvailable` edits), atomic seat addition (`add-seats`), and booking-history deletion guard (`409 EVENT_HAS_BOOKINGS`).
- **Local Demo Seeding**: Idempotent `npm run seed:demo` script populating sample upcoming events, a demo user, and confirmed demo bookings for local walkthroughs (disabled when `NODE_ENV=production`).

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, React Router 7, Tailwind CSS v4, Vitest, React Testing Library, `@testing-library/user-event`, `jest-dom`
- **Backend**: Node.js `v22.24.0`, Express 5, TypeScript, Zod, `bcrypt`, `jsonwebtoken`, Vitest, Supertest
- **Database**: SQLite (persistent file) with Prisma ORM `6.19.0` (`engineType = "client"`, `@prisma/adapter-better-sqlite3`, `better-sqlite3`)

## Architecture & Project Structure

```text
.
├── backend/         # Express REST API, Prisma schema/migrations, seeds, Vitest + Supertest suite
│   ├── prisma/      # schema.prisma, migrations/, seed.ts (admin), seedDemo.ts (local demo)
│   ├── src/
│   │   ├── config/      # Environment & seed configuration readers
│   │   ├── controllers/ # HTTP request/response handling
│   │   ├── lib/         # Prisma adapter factory (prisma.ts), typed errors
│   │   ├── middleware/  # auth, requireAdmin, central error handler
│   │   ├── routes/      # Express routers (/api/auth, /api/events, /api/bookings)
│   │   ├── services/    # Business logic & Prisma transactions
│   │   ├── utils/       # JWT helpers
│   │   └── validators/  # Zod request/query schemas & paise conversion
│   └── tests/       # Integration & unit suites using persistent test.db + resetDb helper
├── frontend/        # React SPA + Vitest/RTL suite
│   └── src/
│       ├── api/         # Fetch client (ApiError, 401 handler) & typed endpoint modules
│       ├── components/  # Shared accessible Modal, Navbar, RouteGuards, EventCard, modals
│       ├── context/     # AuthContext with safe localStorage persistence
│       ├── lib/         # IST formatting (format.ts, dateTime.ts) & form validation
│       ├── pages/       # EventsPage, MyBookingsPage, AdminEventsPage, LoginPage, RegisterPage
│       └── tests/       # Vitest + RTL UI, accessibility, timezone, and concurrency-lock suites
├── docs/screenshots/# Placeholder screenshot directory (.gitkeep)
├── prompts/         # Preserved AI conversation transcripts
└── test-reports/    # Saved raw Vitest, typecheck, and build verification reports
```

## Database Notes

- **Persistent SQLite Files**: Both Prisma CLI and runtime `createPrisma()` (`backend/src/lib/prisma.ts`) strip `file:` URLs (and query parameters) and resolve relative paths against `backend/prisma/`, preventing dependency on `process.cwd()`. Development uses `backend/prisma/dev.db` (`backend/.env`); tests load `backend/.env.test` (`file:./test.db`) and reject `:memory:`.
- **Money Storage in Integer Paise**: All monetary fields (`ticketPricePaise`, `unitPricePaise`, `totalPricePaise`) are stored as signed 32-bit integers (paise) rather than floats or Prisma `Decimal` (unsupported natively by SQLite). Rupee values are converted at the API boundary via `Math.round(rupees * 100)` and `paise / 100`.
- **Migrations & Foreign Keys**: Schema evolution uses versioned Prisma SQL migrations (`npx.cmd prisma migrate deploy`, never `db push`). `Booking -> User` and `Booking -> Event` enforce `onDelete: Restrict` at the SQLite foreign-key layer.

## Business Rules & Enforcement

| Rule | Where Enforced |
|---|---|
| Public registration always assigns `USER` role; email normalized (`trim().toLowerCase()`) | Backend: `auth.validator.ts`, `auth.service.ts`; Frontend: `RegisterPage.tsx` (no role input) |
| Passwords hashed with `bcrypt`; password hashes stripped from responses | Backend: `auth.service.ts` |
| Protected routes require JWT; admin routes verify `role === 'ADMIN'` (`403` otherwise) | Backend: `auth.middleware.ts`, `admin.middleware.ts`; Frontend: `RouteGuards.tsx` |
| Event `eventCode` normalized to uppercase, `category` to lowercase; `dateTime` must include timezone and be in the future | Backend: `event.validator.ts`, `event.service.ts`; Frontend: `EventFormModal.tsx` |
| Ticket price `0..21474836.47` rupees (max 2 decimal places) | Backend: `event.validator.ts`; Frontend: `EventFormModal.tsx` |
| `PUT /api/events/:id` rejects `seatsAvailable` updates (`400`, directs to `add-seats`) | Backend: `event.validator.ts`; Frontend: `EventFormModal.tsx` omits seats in edit mode |
| `POST /api/events/:id/add-seats` atomically increments `1..1,000,000` seats guarding 32-bit capacity (`409 SEATS_LIMIT_EXCEEDED`) | Backend: `event.service.ts`, `event.validator.ts`; Frontend: `AddSeatsModal.tsx` |
| `DELETE /api/events/:id` blocked (`409 EVENT_HAS_BOOKINGS`) if any booking history exists | Backend: `event.service.ts`; Frontend: `DeleteEventModal.tsx` |
| Booking decrements seats conditionally inside `$transaction`, rejects overflow (`BOOKING_TOTAL_TOO_LARGE`), and stores price snapshot | Backend: `booking.service.ts`, `booking.validator.ts`; Frontend: `BookingModal.tsx` |
| Only the booking owner can cancel before `dateTime` (`dateTime > now`), atomically restoring seats | Backend: `booking.service.ts`; Frontend: `CancelBookingModal.tsx`, `MyBookingsPage.tsx` |
| Accessible dialogs, synchronous `useRef` submit locks, and silent list refreshes without skeleton flashes | Frontend: `Modal.tsx`, all modal components, `EventsPage.tsx`, `MyBookingsPage.tsx`, `AdminEventsPage.tsx` |

## API Endpoints & Error Codes

| Method & Path | Access | Success | Key Error Codes |
|---|---|---|---|
| `GET /api/health` | Public | `200` `{ status: "ok" }` | — |
| `POST /api/auth/register` | Public | `201` `{ token, user }` | `400 VALIDATION_ERROR`, `409 CONFLICT` |
| `POST /api/auth/login` | Public | `200` `{ token, user }` | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` |
| `GET /api/events` | Authenticated | `200` `{ events }` (upcoming, asc) | `401 UNAUTHORIZED` |
| `GET /api/events/search` | Authenticated | `200` `{ events }` (`AND` filters, upcoming) | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` |
| `POST /api/events` | Admin | `201` `{ event }` | `400 VALIDATION_ERROR`, `401`, `403`, `409 CONFLICT` |
| `PUT /api/events/:id` | Admin | `200` `{ event }` (partial) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 CONFLICT` |
| `POST /api/events/:id/add-seats` | Admin | `200` `{ event }` | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 SEATS_LIMIT_EXCEEDED` |
| `DELETE /api/events/:id` | Admin | `204` No Content | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 EVENT_HAS_BOOKINGS` |
| `POST /api/events/:id/book` | Authenticated | `201` `{ booking }` | `400 VALIDATION_ERROR`/`BOOKING_TOTAL_TOO_LARGE`, `401`, `404`, `409 EVENT_STARTED`/`INSUFFICIENT_SEATS` |
| `GET /api/bookings/me` | Authenticated | `200` `{ bookings }` (with `canCancel`) | `401 UNAUTHORIZED` |
| `POST /api/bookings/:id/cancel` | Owner | `200` `{ booking }` | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 BOOKING_ALREADY_CANCELLED`/`EVENT_STARTED` |

All API errors follow `{ "error": { "code": "...", "message": "..." } }`:

| Code | HTTP Status | Description |
|---|---|---|
| `VALIDATION_ERROR` | `400` | Invalid request parameters, body fields, or UUID |
| `INVALID_JSON` | `400` | Malformed JSON request body |
| `BOOKING_TOTAL_TOO_LARGE` | `400` | Computed booking total exceeds safe signed 32-bit integer bounds |
| `UNAUTHORIZED` | `401` | Missing, invalid, or expired bearer token, or bad credentials |
| `FORBIDDEN` | `403` | Authenticated user lacks permission for the operation |
| `NOT_FOUND` | `404` | Requested route or resource does not exist |
| `CONFLICT` | `409` | Conflicting resource state (e.g. duplicate email or `eventCode`) |
| `EVENT_HAS_BOOKINGS` | `409` | Cannot delete an event that has booking history |
| `EVENT_STARTED` | `409` | Cannot book or cancel for an event that has already started |
| `INSUFFICIENT_SEATS` | `409` | Not enough seats available for the requested ticket count |
| `SEATS_LIMIT_EXCEEDED` | `409` | Adding seats would exceed signed 32-bit integer capacity (`2,147,483,647`) |
| `BOOKING_ALREADY_CANCELLED` | `409` | Booking has already been cancelled |
| `INTERNAL_SERVER_ERROR` | `500` | Unexpected server error |

## Local Setup & Run Instructions

### Prerequisites

- Node.js `22.24.0` (`>=22 <23`, see `backend/.nvmrc`)
- npm (use `npm.cmd` and `npx.cmd` in Windows PowerShell; commands below use `npm ci` / `npm.cmd ci` instead of `npm install` so lockfiles are not modified)

### Quick Start (Two Terminals)

1. **Terminal 1 — Backend API (`http://localhost:4000`)**:

```powershell
cd backend
npm.cmd ci
Copy-Item .env.example .env
Copy-Item .env.test.example .env.test
# Edit backend/.env to set strong JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD values
npx.cmd prisma generate
npx.cmd prisma migrate deploy
npm.cmd run seed       # Optional: creates/promotes admin from your backend/.env values
npm.cmd run seed:demo  # Optional: local demo events, demo user, and 2 demo bookings
npm.cmd run dev
```

2. **Terminal 2 — Frontend App (`http://localhost:5173`)**:

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Open Vite's printed URL (`http://localhost:5173`).

- **Demo login** *(available only after running `npm.cmd run seed:demo`; local demo data only)*: `demo.user@example.com` / `DemoUser123!` (`USER` role).
- **Admin login**: Use the exact `ADMIN_EMAIL` and `ADMIN_PASSWORD` values you configured in `backend/.env` before running `npm.cmd run seed` (no default admin password is published).

### 1. Backend Setup (`http://localhost:4000`)

Copy both environment templates before running migrations or tests:

- **Windows PowerShell**:

```powershell
cd backend
npm.cmd ci
Copy-Item .env.example .env
Copy-Item .env.test.example .env.test
```

- **POSIX (macOS / Linux / Git Bash)**:

```bash
cd backend
npm ci
cp .env.example .env
cp .env.test.example .env.test
```

Then run in exact order:

```powershell
npx.cmd prisma generate
npx.cmd prisma migrate deploy
# Optional: set JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD in backend/.env, then seed admin:
npm.cmd run seed
# Optional: seed local demo data (refuses NODE_ENV=production):
npm.cmd run seed:demo
npm.cmd run dev
npm.cmd test
```

> **Test database note**: Backend tests load `backend/.env.test` (`DATABASE_URL="file:./test.db"`). Running `npm.cmd test` requires `npx.cmd prisma generate` and the versioned migration files in `backend/prisma/migrations/`, **not** the dev database (`dev.db`).

#### Local Demo Data (`npm run seed:demo` — Local Demo Data Only)

Running `npm.cmd run seed:demo` idempotently upserts 7 upcoming events across `concert`, `conference`, `sports`, and `theatre` (including a free event, a sold-out event, and a few-left event), one demo user, and two confirmed bookings. It refuses to execute when `NODE_ENV=production` and never targets `test.db` outside test runs:

- **Email**: `demo.user@example.com`
- **Password**: `DemoUser123!`
- **Role**: `USER` *(local demo account only — never use in production)*
- **Rerun behavior**: `seed:demo` can be re-run safely; it does **not** change `seatsAvailable` counts or create duplicate bookings, but its `upsert` update branch resets `name`, `venue`, `category`, `dateTime`, and `ticketPricePaise` of the demo events back to their defaults and shifts their `dateTime` values slightly later on each run (computed relative to the current time).

### 2. Frontend Setup (`http://localhost:5173`)

The backend runs on port `4000`. In development, Vite proxies `/api` requests to `http://localhost:4000` (`frontend/vite.config.ts`), so the frontend issues relative `/api/...` calls. For deployed builds, configure `VITE_API_URL` (`frontend/.env.example`, empty by default).

- **Windows PowerShell**:

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

- **POSIX (macOS / Linux / Git Bash)**:

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
npm test
npm run build
```

## Time Zone Behavior (`Asia/Kolkata` / IST)

- **Backend search filters**: Full ISO strings require an explicit timezone offset. Date-only `startDate` (`YYYY-MM-DD`) maps to `00:00:00.000+05:30` and date-only `endDate` maps to `23:59:59.999+05:30` in `Asia/Kolkata`, independent of server OS timezone.
- **Frontend display & admin forms**: Event and booking timestamps render in `Asia/Kolkata` (`IST` label via `src/lib/format.ts`). `EventFormModal` (`src/lib/dateTime.ts`) converts `datetime-local` values to/from `Asia/Kolkata` (`+05:30`) wall time regardless of browser/machine timezone, and automated suites are verified under both `TZ=UTC` and `TZ=America/Los_Angeles`.

## Running Tests & Test Reports

Ensure `npx.cmd prisma generate` has been run and `backend/.env.test` (`file:./test.db`) exists (tests use `.env.test` plus migration files, not `dev.db`):

```powershell
# Backend typecheck & suite
cd backend
npm.cmd run typecheck
npm.cmd test

# Frontend suite & typecheck/production build
cd ..\frontend
npm.cmd test
npm.cmd run build
```

Saved raw command outputs (normal runs, `TZ=UTC`, `TZ=America/Los_Angeles`, typecheck, and build verification) are archived in [test-reports/README.md](test-reports/README.md).

## Known Limitations

- **Single-process concurrency model**: Booking and cancellation rely on interactive Prisma transactions (`@prisma/adapter-better-sqlite3`, which serializes writes inside one Node.js process over a synchronous `better-sqlite3` handle). Multi-process contention across separate OS processes is not tested.
- **Admin past-events visibility**: `/admin` uses `GET /api/events`, which intentionally returns upcoming events (`dateTime > now`) only; past events are not listed in the admin view.
- **Initial commit bundling**: The initial repository commit (`be33a11`) bundled initial backend/frontend scaffolding together with the first persistence RED test before strict feature-by-feature RED/GREEN commits began.

## Screenshots

Placeholder references for UI screenshots (`docs/screenshots/.gitkeep` included; captures pending):

- ![Events](docs/screenshots/events.png)
- ![My Bookings](docs/screenshots/my-bookings.png)
- ![Admin](docs/screenshots/admin.png)
- ![Mobile View](docs/screenshots/mobile.png)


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
## AI Usage

AI tools were used as development assistants throughout this project. They supported the development process, while implementation decisions, code review, testing, and final validation were handled as part of my development workflow.

### How AI Was Used

- **Requirement Analysis:** Helped break down the assessment requirements into features, acceptance criteria, and implementation tasks.
- **Architecture and Planning:** Assisted in planning the frontend, backend, database structure, API endpoints, and project organisation.
- **Implementation Support:** Provided guidance and suggestions while implementing React components, Express APIs, authentication, event management, and booking workflows.
- **Debugging:** Helped investigate errors, understand unexpected behaviour, and explore possible fixes.
- **Testing:** Assisted in identifying test scenarios and edge cases, including booking validation, cancellation, authentication, and prevention of overbooking.
- **Documentation:** Assisted in organising project documentation, setup instructions, and README content.

### Validation and Ownership

AI-generated suggestions were not treated as automatically correct. I reviewed and adapted relevant suggestions, ran the application locally, executed the automated test suites, and verified the main user workflows.

The final implementation was validated with:

- Backend: 134 tests passed.
- Frontend: 110 tests passed.
- Production frontend build completed successfully.
- Manual verification of registration, login, event browsing, booking, cancellation, seat restoration, and admin functionality.

The development process followed a Test-Driven Development approach, using the Red-Green-Refactor cycle and incremental Git commits.

**AI tools were used to support learning, productivity, and problem-solving; responsibility for reviewing and validating the submitted implementation remained with me.**