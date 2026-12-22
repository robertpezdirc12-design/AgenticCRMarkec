/**
 * Embedded copy of migrations/0001_init.sql for the protected /api/setup route.
 * The file is the canonical source — this constant is verified by
 * `src/lib/migration-sql.test.ts` so the two never drift.
 */
export const MIGRATION_SQL = `-- ─────────────────────────────────────────────────────────────────────────────
-- AgenticCRM MVP — initial schema
-- Run manually against hosted PostgreSQL (Vercel Neon free tier / any Postgres).
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists "companies" (
  id          text primary key default gen_random_uuid()::text,
  name        text not null,
  slug        text not null unique,
  email       text,
  phone       text,
  website     text,
  logo_url    text,
  description text,
  timezone    text not null default 'Europe/Ljubljana',
  activity    text not null default 'generale',
  services    jsonb not null default '[]',
  ai_prompt   text,
  setup_done  boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists "users" (
  id          text primary key default gen_random_uuid()::text,
  company_id  text not null references "companies"(id) on delete cascade,
  email       text not null,
  password_hash text not null,
  first_name  text not null default '',
  last_name   text not null default '',
  role        text not null default 'AGENT',
  is_active   boolean not null default true,
  refresh_token_hash text,
  last_login_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, email)
);
create index if not exists "users_company_id_idx" on "users"(company_id);
create index if not exists "users_email_idx" on "users"(email);

create table if not exists "contacts" (
  id          text primary key default gen_random_uuid()::text,
  company_id  text not null references "companies"(id) on delete cascade,
  phone_number text not null,
  display_name text,
  first_name  text,
  last_name   text,
  email       text,
  address     text,
  tags        text[] not null default '{}',
  notes       text,
  custom_fields jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (company_id, phone_number)
);
create index if not exists "contacts_company_id_idx" on "contacts"(company_id);

create table if not exists "leads" (
  id              text primary key default gen_random_uuid()::text,
  company_id      text not null references "companies"(id) on delete cascade,
  contact_id      text references "contacts"(id) on delete set null,
  assigned_agent_id text references "users"(id) on delete set null,
  title           text not null,
  status          text not null default 'NEW',      -- NEW|CONTACTED|QUALIFIED|QUOTE_SENT|WON|LOST|DISQUALIFIED
  source          text not null default 'MANUAL',    -- AI_CHAT|WEB_FORM|REFERRAL|MANUAL|OTHER
  priority        text not null default 'MEDIUM',    -- LOW|MEDIUM|HIGH|URGENT
  notes           text,
  inquiry         jsonb not null default '{}',       -- {kaj,kje,kdaj,ime,telefon}
  estimated_value double precision,
  currency        text not null default 'EUR',
  expected_close_at timestamptz,
  next_action_at  timestamptz,
  won_at          timestamptz,
  lost_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index if not exists "leads_company_id_idx" on "leads"(company_id);
create index if not exists "leads_status_idx" on "leads"(company_id, status);
create index if not exists "leads_contact_id_idx" on "leads"(contact_id);

create table if not exists "quotes" (
  id          text primary key default gen_random_uuid()::text,
  company_id  text not null references "companies"(id) on delete cascade,
  contact_id  text references "contacts"(id) on delete set null,
  lead_id     text references "leads"(id) on delete set null,
  quote_number text not null,
  status      text not null default 'DRAFT',   -- DRAFT|SENT|ACCEPTED|REJECTED|EXPIRED|CANCELLED
  title       text,
  description text,
  subtotal    integer not null default 0,      -- minor units (cents)
  discount    integer not null default 0,
  tax_bps     integer not null default 0,
  tax         integer not null default 0,
  total       integer not null default 0,
  currency    text not null default 'EUR',
  valid_until timestamptz,
  sent_at     timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, quote_number)
);
create index if not exists "quotes_company_id_idx" on "quotes"(company_id);
create index if not exists "quotes_status_idx" on "quotes"(company_id, status);

create table if not exists "quote_line_items" (
  id             text primary key default gen_random_uuid()::text,
  quote_id       text not null references "quotes"(id) on delete cascade,
  description    text not null,
  quantity       integer not null default 1,
  unit_price_minor integer not null default 0,
  line_total_minor integer not null default 0
);
create index if not exists "quote_line_items_quote_id_idx" on "quote_line_items"(quote_id);

create table if not exists "conversations" (
  id            text primary key default gen_random_uuid()::text,
  company_id    text not null references "companies"(id) on delete cascade,
  contact_id    text references "contacts"(id) on delete set null,
  status        text not null default 'OPEN',   -- OPEN|AI_HANDLING|WAITING_HUMAN|RESOLVED|CLOSED
  last_reply_text text,
  last_message_at timestamptz,
  metadata      jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists "conversations_company_id_idx" on "conversations"(company_id);

create table if not exists "messages" (
  id             text primary key default gen_random_uuid()::text,
  company_id     text not null references "companies"(id) on delete cascade,
  conversation_id text not null references "conversations"(id) on delete cascade,
  direction      text not null,                 -- INBOUND|OUTBOUND
  body           text,
  is_ai_generated boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists "messages_conversation_id_idx" on "messages"(conversation_id);
create index if not exists "messages_company_created_at_idx" on "messages"(company_id, created_at);
`;
