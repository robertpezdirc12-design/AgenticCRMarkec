import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MIGRATION_SQL } from './migration-sql';

describe('MIGRATION_SQL', () => {
  it('is an exact copy of migrations/0001_init.sql (no drift)', () => {
    const file = readFileSync(resolve(process.cwd(), 'migrations/0001_init.sql'), 'utf8');
    expect(MIGRATION_SQL).toBe(file);
  });
  it('is idempotent (guards on create table / create index)', () => {
    expect(MIGRATION_SQL).toMatch(/create table if not exists/i);
    expect(MIGRATION_SQL).toMatch(/create index if not exists/i);
  });
});
