# AgenticCRM — Slovenian AI-powered CRM MVP

Single Next.js app (dashboard + API routes) deployed on Vercel, with a hosted free Postgres (Vercel Neon) for production data. UI in Slovenian. MVP includes a no-registration demo page (`/demo`) with in-code demo data + interactive localStorage-backed flow (no DB needed).

## Scope (MVP)

- Auth (email/password, JWT access + refresh)
- Dashboard (KPIs)
- Leads / inquiries with statuses (NEW → CONTACTED → QUALIFIED → QUOTE_SENT → WON/LOST)
- Quotes / offers (line items, discount, tax, validity)
- AI-assisted chat: guided inquiry (kaj / kje / kdaj / ime / telefon), reply & offer drafts — **nothing auto-sends**, every action requires human confirmation
- Analytics (KPIs, charts, revenue)
- Settings (company profile, services/cenik, AI prompt)
- Public read-write-in-localStorage demo page at `/demo` (no registration, safe without a database)

Out of scope / removed: WhatsApp, worker, Redis/BullMQ, Grafana/Loki/Prometheus/Traefik, payments, broadcast campaigns, NestJS coexistence.

## Stack

- Next.js 16 (Turbopack) + React 19 + TypeScript, `src/app` router
- Tailwind CSS 3 + lucide-react, recharts, sonner, zustand, @tanstack/react-query
- PostgreSQL via `pg` (Neon free via Vercel / any Postgres) — schema in `migrations/0001_init.sql`
- AI providers (env-var only): `anthropic` | `openai` | `gemini`
- Auth: bcryptjs + jose (HS256 JWT)
- Tests: vitest + @testing-library/react

## Getting started

```bash
npm install
cp .env.local.example .env.local   # fill in DATABASE_URL, JWT_SECRET, ADMIN_*, SETUP_TOKEN, AI_*
npm run seed                       # idempotent: company + admin + demo leads/quote (requires ADMIN_PASSWORD)
npm run dev
```

- App at `http://localhost:3000`
- Demo (no login): `/demo` — works fully without a database (localStorage-backed)
- Login: `/login` (seeded admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`) — redirects to the dashboard

Without `DATABASE_URL` the dashboard pages show a fetch error, but `/demo` and `/login` still work — that is the supported "MVP test" path when no free hosted Postgres is wired yet.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | dev server on :3000 |
| `npm run build` / `npm start` | production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | vitest |
| `npm run seed` | idempotent demo seed (requires `ADMIN_PASSWORD`) |

## Environment variables (never commit real values)

See `.env.local.example`: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (no default), `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `COMPANY_NAME`, `SETUP_TOKEN` (protected setup route), `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `DEMO_ENABLED`.

## Database (free hosted Postgres)

- Schema: `migrations/0001_init.sql` — run against the Vercel-hosted Neon Postgres (SQL editor) — idempotent, safe to re-run.
- Seed: `npm run seed` (idempotent; requires `ADMIN_PASSWORD` — there is no default password).
- One-call protected setup: `POST /api/setup` — runs the migration + seed in one call.
  Protected by `SETUP_TOKEN` (env): wrong/missing token → `401`; `ADMIN_PASSWORD` missing → `400` (nothing is created or updated);
  admin already exists → `200 { status: 'admin_reset' }` — the admin password is refreshed from `ADMIN_PASSWORD`
  and the email is updated from `ADMIN_EMAIL` when it differs (existing sessions are revoked);
  otherwise → `201 { status: 'set_up' }` — company + admin + demo data are seeded (requires `ADMIN_EMAIL`).
  The `SETUP_TOKEN` is read from the environment, never committed.
- Without a configured `DATABASE_URL`, the app still runs `/demo` and `/login` (the supported MVP test path).
- Postgres free tier costs money only after the free envelope — no payment card required for MVP.

## Deployment (Vercel)

1. New Vercel project from this repo (framework: Next.js).
2. Set env vars per `.env.local.example` (production + preview) — never commit them.
3. Redeploy. `main` in this repo is untouched until a PR/merge is confirmed by Robert.

## Notes

- Human-confirm flow: chat collects inquiry → stages a lead → human confirms → draft reply/offer. Nothing auto-sends.
- The `AgenticCRM/` directory is a read-only legacy reference clone (NestJS MVP) and is intentionally excluded from builds.
