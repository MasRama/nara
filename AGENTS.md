# AGENTS.md

Nara is a TypeScript application kit organised by Feature: Hono, Vue 3 + Vite, SQLite through `better-sqlite3` with raw SQL, Zod, Vitest.

`npm run check` is the gate: server and Vue types, the test suite, and `nara doctor`. It enforces Feature boundaries, browser/server separation, route guards, declared refusal codes, SQL ownership, the locked stack, and official Feature lineage; each failure names the fix. Run it before you hand off, plus `npm run test:heavy` when you touch the database lifecycle, setup scripts, or Feature transitions.

What the checks cannot decide:

- A new business capability is a new Feature (`npm run nara -- make feature <name>`), composed in `src/app/` (`server.ts`, `router.ts`, `bindings/`). Follow an existing Feature's shape; `src/features/activity` is the smallest with routes and a page.
- A Feature that needs another Feature's behaviour declares a typed host interface, and the application binding supplies it. `src/shared/` stays business-neutral.
- Validate input with the contract's Zod schema through `jsonInput`/`queryInput`, and answer `{ success: true, message, data? }` or `{ success: false, message, code }`.
- An edit of a shared record sends the `revision` it was based on; a stale one gets 409 `STALE_REVISION` with `current`.
- Interface text is English and sits in the template.
- Add no abstraction, wrapper, cache, or dependency the task does not need.
