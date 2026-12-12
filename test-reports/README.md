# Test & Verification Reports

This directory preserves raw Vitest, TypeScript (`tsc`), and Vite build outputs captured during TDD implementation and final verification.

## Final Verification Reports (Step G3 — Node.js `v22.24.0`)

| Report File | Working Dir | Command | Outcome / Counts |
|---|---|---|---|
| `step-g3-backend-typecheck.txt` | `backend/` | `npm.cmd run typecheck` (`tsc --noEmit`) | Exit `0` |
| `step-g3-backend-test-1.txt` | `backend/` | `npm.cmd test` (Run 1) | `20 passed (20)` files, `134 passed (134)` tests |
| `step-g3-backend-test-2.txt` | `backend/` | `npm.cmd test` (Run 2) | `20 passed (20)` files, `134 passed (134)` tests |
| `step-g3-backend-tz-utc.txt` | `backend/` | `$env:TZ = "UTC"; npm.cmd test` | `20 passed (20)` files, `134 passed (134)` tests |
| `step-g3-frontend-test-1.txt` | `frontend/` | `npm.cmd test` (Run 1) | `23 passed (23)` files, `110 passed (110)` tests |
| `step-g3-frontend-test-2.txt` | `frontend/` | `npm.cmd test` (Run 2) | `23 passed (23)` files, `110 passed (110)` tests |
| `step-g3-frontend-tz-utc.txt` | `frontend/` | `$env:TZ = "UTC"; npm.cmd test` | `23 passed (23)` files, `110 passed (110)` tests |
| `step-g3-frontend-build.txt` | `frontend/` | `npm.cmd run build` (`tsc -b && vite build`) | Exit `0` (`✓ built in 2.54s`) |

## Additional Step Reports

- `step-g1-seed-demo-red.txt` / `step-g1-seed-demo-green.txt`: G1 `seed:demo` RED (`1 failed`) and GREEN (`4 passed`) runs + `typecheck`.
- `step-f1-*.txt`: Step F.1 form and backend price-cap TDD runs, `TZ=UTC` / `TZ=America/Los_Angeles` runs, and final verification (`20` backend files / `130` tests prior to G1; `23` frontend files / `110` tests).
- `step-f-*.txt`: Step F My Bookings, Cancellation, and Admin UI TDD runs, timezone checks (`UTC`, `America/Los_Angeles`), and production build.
- `step-e*.txt`: Step E / E.1 frontend foundation, modal, and booking runs.
- `step-c*.txt` / `step-d*.txt`: Backend Step C / D / D.1 full verification and concurrency suite outputs.
