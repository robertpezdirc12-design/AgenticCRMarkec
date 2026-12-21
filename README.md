# AgenticCRM — Slovenian AI-powered CRM MVP

Single Next.js app (dashboard + API routes) hosted on Vercel, with a hosted Supabase PostgreSQL database. UI in Slovenian.

## Scope (MVP)

- Auth (email/password, JWT access + refresh)
- Dashboard (KPIs)
- Leads / inquiries with statuses (NEW → CONTACTED → QUALIFIED → QUOTE_SENT → WON/LOST)
- Quotes / offers (line items, discount, tax, validity)
- AI-assisted chat: guided inquiry (kaj / kje / kdaj / ime / telefon), reply & offer drafts — **nothing auto-sends**, every action requires human confirmation
- Analytics (KPIs, charts, revenue)
- Settings (company profile, services/cenik, AI prompt)
- Public read-only demo page at `/demo` (no registration)

Out of scope / removed: WhatsApp, worker, Redis/BullMQ, Grafana/Loki/Prometheus/Traefik, payments, broadcast campaigns.

## Stack

- Next.js 16 (Turbopack) + React 19 + TypeScript, `src/app` router
- Tailwind CSS 3 + lucide-react, recharts, sonner, zustand, @tanstack/react-query
- PostgreSQL via `pg` (hosted Supabase) — migrations in `supabase/migrations/`
- AI providers (env-var only): `anthropic` | `openai` | `gemini`
- Auth: bcryptjs + jose (HS256 JWT)
- Tests: vitest + @testing-library/react

## Getting started

```bash
npm install
cp .env.local.example .env.local   # fill in DATABASE_URL, JWT_SECRET, ADMIN_*, AI_*
npm run seed                       # idempotent: company + admin + demo leads/quote
npm run dev
```

- App at `http://localhost:3000`
- Demo (no login): `/demo`
- Login: `/login` (seeded admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`)

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | dev server on :3000 |
| `npm run build` / `npm start` | production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | vitest |
| `npm run seed` | idempotent demo seed |

## Environment variables (never commit real values)

See `.env.local.example`: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `COMPANY_NAME`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `DEMO_ENABLED`.

## Database

Migrations: `supabase/migrations/0001_init.sql` — run against the hosted Supabase project (direct connection string). The seed script is idempotent and safe to re-run.

## Deployment (Vercel)

1. New Vercel project from this repo (framework: Next.js).
2. Set env vars per `.env.local.example` (production + preview) — never commit them.
3. Run the migration + seed once (against the hosted Supabase) before the app can serve real data.
4. Deploy preview for the working branch; do not merge to `main` without confirmation.

## Notes

- Human-confirm flow: chat collects inquiry → stages a lead → human confirms → draft reply/offer. Nothing auto-sends.
- The `AgenticCRM/` directory is a read-only legacy reference clone (NestJS MVP) and is intentionally excluded from builds.
