# Progress

Read this first when somebody writes "continue".

## Done
- Tools: Next.js 16, MariaDB 10.6 (local, port 3307, only this computer), places list, kundali maths.
- Database: `db/migrations/001_start.sql` (all tables), `scripts/migrate.ts`.
- Permission layer: `server/data/access.ts`. All server code: `server/data/*`, all routes in `server/api.ts`.
- Tests: `npm test` (static check, 13 rules, payment, live mode, tools).

## In progress
- Website pages (`app/`, `ui/`).

## Left
- Sample families, admin pages, Hindi check, sizes 1600/1366/900/390, keyboard check, production build, Hostinger guide.

## Decisions
- One API door: `app/api/v1/[...path]/route.ts` -> `server/api.ts`. The website uses the same API as the later phone app (cookie on the web, token in the app).
- Rules live in the server only. The browser only hides what the server refuses anyway.
