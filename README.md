# Sudoku Classroom Challenge

A real-time multiplayer Sudoku classroom challenge platform built for schools, teachers, and students. Teachers create timed rooms with zero login required, and 50–100+ students join via a 6-digit room code, invitation link, or QR code to compete live.

## Features

- **Zero-login classroom flow** for teachers and students using cryptographically hashed room and participant session tokens.
- **Customizable rooms**: difficulty (Easy, Medium, Hard, Expert), preset or custom timers (1–120 minutes), participant caps, late-join toggle, live leaderboard visibility toggle, pause/resume toggle, and immediate or manual start.
- **Real-time multiplayer**: Express + WebSocket (`ws`) server backed by PostgreSQL (Cloud SQL + Drizzle ORM) keeping every student synced to one authoritative server clock with independent 9×9 boards.
- **Server-side validation & ranking**: Puzzle solutions stay strictly on the server. Scores, completion times, tie-breakers (time → fewest mistakes), and Gold/Silver/Bronze podium rankings are calculated server-side.
- **Downloadable reports**: Export formatted classroom performance reports in **PDF**, **Excel (.xlsx)**, and **CSV**.
- **Optional Teacher History**: Teachers may optionally sign in with Google (Firebase Auth) to save and revisit past room leaderboards across devices.
- **Light & Dark Mode** with full responsive support for smartboards, desktops, tablets, and phones.

## Environment Variables

See `.env.example`:

- `SQL_HOST` — PostgreSQL host / Cloud SQL Unix domain socket directory
- `SQL_USER` — PostgreSQL data user
- `SQL_PASSWORD` — PostgreSQL password
- `SQL_DB_NAME` — PostgreSQL database name
- `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` — Schema migration credentials for Drizzle Kit (`src/db/drizzle.config.ts`)

## Scripts

- `npm run dev` — Starts the full-stack Express + WebSocket + Vite development server on port `3000`
- `npm run build` — Builds the production React bundle to `dist/`
- `npm start` — Starts the production server
- `npm run lint` — Type-checks with TypeScript
- `npx tsx --test src/lib/sudoku.test.ts src/lib/format.test.ts` — Runs unit tests for Sudoku generation, validation, scoring, ranking, timer math, and CSV sanitization
