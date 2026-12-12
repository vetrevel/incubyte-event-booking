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

The backend runs on port `4000`. In development, Vite proxies `/api` requests to `http://localhost:4000` (configured in `frontend/vite.config.ts`), so the frontend uses relative `/api/...` URLs. For deployed environments, configure `VITE_API_URL` (see `frontend/.env.example`, empty by default).

```powershell
cd frontend
copy .env.example .env
npm.cmd install
npm.cmd run dev
```

Implemented frontend capabilities:
- **Authentication & Routing**: Register, Login, AuthContext persistence, protected routes (`/`, `/bookings`), and admin route guard (`/admin`).
- **Events & Booking**: Upcoming event listing, multi-filter search with validation and stale-response cancellation, IST (`Asia/Kolkata`) dates, INR currency formatting, and an accessible ticket booking modal.
- **My Bookings (`/bookings`)**: View user reservations (status, price snapshot, IST booking/event timestamps) and cancel eligible bookings through a confirmation dialog using the shared accessible `Modal`.
- **Admin Event Management (`/admin`)**: View upcoming events, create and edit events (`EventFormModal` converting `datetime-local` values using explicit `Asia/Kolkata` `+05:30` offsets without modifying seats during edit), add seat capacity (`AddSeatsModal`), and delete events (`DeleteEventModal`, surfacing `409 EVENT_HAS_BOOKINGS` clearly). All mutation dialogs use synchronous submit locks and silent list refreshes.

To run frontend tests and typecheck/production build:

```powershell
cd frontend
npm.cmd test
npm.cmd run build
```

## API Endpoints

### Health
- `GET /api/health` — Returns `{ status: "ok" }`.

### Authentication
- `POST /api/auth/register` — Register a regular `USER` (`{ name, email, password }`). Returns `201` with `{ token, user }`.
- `POST /api/auth/login` — Authenticate user (`{ email, password }`). Returns `200` with `{ token, user }`.

### Events (Protected — requires `Authorization: Bearer <token>`)
- `POST /api/events` *(Admin only)* — Create event (`{ eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable }`). `ticketPrice` accepts rupees (max 2 decimals, stored as integer paise). `dateTime` requires an ISO timestamp with timezone in the future. Returns `201` with `{ event }`, `400` on validation error, `401` if unauthenticated, `403` for non-admin, `409` (`CONFLICT`) on duplicate `eventCode`.
- `GET /api/events` *(Authenticated)* — List all upcoming events (`dateTime > now`), ordered by `dateTime` ascending. Returns `200` with `{ events }`, `401` if unauthenticated.
- `GET /api/events/search` *(Authenticated)* — Search upcoming events by `name` (partial, case-insensitive), `venue` (partial, case-insensitive), `category` (exact, case-insensitive), `startDate`/`endDate` (ISO timestamp with timezone or `YYYY-MM-DD` in `Asia/Kolkata` `00:00:00.000`–`23:59:59.999`), and `minPrice`/`maxPrice` (rupees, inclusive). Filters combine with `AND`. Returns `200` with `{ events }`, `400` on invalid filters, `401` if unauthenticated.
- `PUT /api/events/:id` *(Admin only)* — Partial update of an event (at least one field required). `seatsAvailable` cannot be modified via `PUT` (returns `400` `VALIDATION_ERROR`; use `POST /api/events/:id/add-seats` instead). Returns `200` with `{ event }`, `400` on validation error, `401` if unauthenticated, `403` for non-admin, `404` if unknown, `409` on duplicate `eventCode`.
- `POST /api/events/:id/add-seats` *(Admin only)* — Atomically add seats (`{ seats }` safe integer from `1` to `1,000,000`). Admins may add seats even after an event has started. Returns `200` with `{ event }`, `400` (`VALIDATION_ERROR`) on invalid input, `401` if unauthenticated, `403` for non-admin, `404` if unknown, `409` (`SEATS_LIMIT_EXCEEDED`) if the total exceeds `2,147,483,647`.
- `DELETE /api/events/:id` *(Admin only)* — Delete an event that has no booking history. Returns `204` on success, `401` if unauthenticated, `403` for non-admin, `404` if unknown, `409` (`EVENT_HAS_BOOKINGS`) if any confirmed or cancelled booking exists.

### Bookings (Protected — requires `Authorization: Bearer <token>`)
- `POST /api/events/:id/book` *(Authenticated)* — Atomically book tickets (`{ tickets }` safe integer from `1` to `2,147,483,647`) for an upcoming event, locking in the current ticket price snapshot. Returns `201` with `{ booking }`, `400` (`VALIDATION_ERROR` or `BOOKING_TOTAL_TOO_LARGE`), `401` if unauthenticated, `404` if unknown event, `409` (`EVENT_STARTED` or `INSUFFICIENT_SEATS`).
- `GET /api/bookings/me` *(Authenticated)* — List the authenticated user's bookings (with event summary and `canCancel`), ordered by `bookedAt` descending. Returns `200` with `{ bookings }`, `401` if unauthenticated.
- `POST /api/bookings/:id/cancel` *(Authenticated owner)* — Atomically cancel a confirmed booking before the event starts and restore seats to the event. Returns `200` with `{ booking }`, `400` (`VALIDATION_ERROR`) on invalid ID, `401` if unauthenticated, `403` (`FORBIDDEN`) if not the booking owner, `404` if unknown booking, `409` (`BOOKING_ALREADY_CANCELLED` or `EVENT_STARTED`).

### Error Codes
All API errors return `{ "error": { "code": "...", "message": "..." } }`:

| Code | HTTP Status | Description |
|---|---|---|
| `VALIDATION_ERROR` | `400` | Invalid request parameters, body fields, or UUID |
| `INVALID_JSON` | `400` | Malformed JSON request body |
| `BOOKING_TOTAL_TOO_LARGE` | `400` | Computed booking total exceeds safe integer bounds |
| `UNAUTHORIZED` | `401` | Missing, invalid, or expired bearer token, or bad credentials |
| `FORBIDDEN` | `403` | Authenticated user lacks permission for the operation |
| `NOT_FOUND` | `404` | Requested route or resource does not exist |
| `CONFLICT` | `409` | Conflicting resource state (e.g. duplicate email or event code) |
| `EVENT_HAS_BOOKINGS` | `409` | Cannot delete an event that has booking history |
| `EVENT_STARTED` | `409` | Cannot book or cancel for an event that has already started |
| `INSUFFICIENT_SEATS` | `409` | Not enough seats available for the requested ticket count |
| `SEATS_LIMIT_EXCEEDED` | `409` | Adding seats would exceed signed 32-bit integer capacity (`2,147,483,647`) |
| `BOOKING_ALREADY_CANCELLED` | `409` | Booking has already been cancelled |
| `INTERNAL_SERVER_ERROR` | `500` | Unexpected server error |

### Concurrency notes
The booking and cancellation operations use atomic conditional updates inside interactive Prisma transactions (reading price/booking state and mutating seats within the same transaction). The concurrency tests execute simultaneous HTTP requests through a single Node.js process and a single Prisma client instance, where `@prisma/adapter-better-sqlite3` serializes transactions with an in-process mutex over a synchronous `better-sqlite3` connection; multi-process write contention is not tested.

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
