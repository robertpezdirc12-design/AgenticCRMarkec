import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// --- mock the db layer -------------------------------------------------------
vi.mock('@/lib/db', () => ({
  exec: vi.fn(async () => 0),
  query: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  requireAuth: vi.fn(async () => ({
    sub: 'user-1',
    companyId: 'co-1',
    email: 'admin@example.com',
    role: 'SUPER_ADMIN',
    firstName: 'Admin',
    lastName: 'User',
  })),
}));

vi.mock('@/lib/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ai')>();
  return {
    ...actual,
    chat: vi.fn(),
    extractInquiry: vi.fn(),
    aiConfigured: vi.fn(() => true),
  };
});

import { query } from '@/lib/db';
import { chat, extractInquiry } from '@/lib/ai';
import { POST } from './route';

let metadataLeadId: string | null = null;
let metadataQuoteId: string | null = null;

function makeFakeDb() {
  const fake = async (text: string): Promise<Record<string, unknown>[]> => {
    const t = text.toLowerCase();

    // most specific first
    if (t.includes('lead_claim') && t.includes('returning')) return [{ id: 'conv-1' }];
    if (t.includes('insert into "quotes"') || t.includes('insert into quotes')) return [{ id: 'quote-1' }];
    if (t.includes('insert into "quote_line_items"') || t.includes('insert into quote_line_items')) return [];
    if (t.includes('insert into "leads"') || t.includes('insert into leads')) return [{ id: 'lead-1' }];
    if (t.includes('insert into "contacts"') || t.includes('insert into contacts')) return [{ id: 'contact-1' }];
    if (t.includes('insert into "conversations"') || t.includes('insert into conversations')) return [{ id: 'conv-1' }];
    if (t.includes('insert into "messages"') || t.includes('insert into messages')) return [];

    if (t.includes('from "companies"') || t.includes('from companies')) {
      return [{
        id: 'co-1',
        name: 'Test podjetje',
        activity: 'serviser',
        services: [{ name: 'Servis klime', priceMinor: 49000, description: 'Klimatske naprave' }],
        ai_prompt: null,
      }];
    }

    if (t.includes('select metadata from') && t.includes('conversations')) {
      const meta: Record<string, string> = {};
      if (metadataLeadId) meta.lead_id = metadataLeadId;
      if (metadataQuoteId) meta.quote_id = metadataQuoteId;
      return [{ metadata: meta }];
    }

    if (t.includes('from "conversations"')) return [{ id: 'conv-1', company_id: 'co-1', contact_id: null }];

    if (t.includes('from "messages"')) return [{ direction: 'INBOUND', body: 'Pozdravljeni, potrebujem servis klime' }];

    if (t.includes('from "contacts"')) return [{ id: 'contact-1' }];

    if (t.includes('from "leads"')) return [{ id: 'lead-1', title: 'Servis klime', status: 'NEW' }];

    if (t.includes('from "quotes"') && t.includes('count(*)')) return [{ count: '3' }];
    if (t.includes('from "quotes"')) {
      return [{ id: 'quote-1', quote_number: 'PON-2026-0004', status: 'DRAFT', total: 49000, currency: 'EUR', title: 'Ponudba — Servis klime' }];
    }

    if (t.includes('update "conversations"') || t.includes('update conversations')) return [];
    if (t.includes('update "contacts"') || t.includes('update contacts')) return [];
    if (t.includes('update "messages"') || t.includes('update messages')) return [];

    throw new Error(`Unmatched query: ${text}`);
  };
  vi.mocked(query).mockImplementation(fake as never);
}

function makeRequest(body: Record<string, unknown> = {}): Request {
  return new Request('https://x/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeFullInquiry() {
  return { kaj: 'Servis klime', kje: 'Ljubljana, Trnova 12', kdaj: 'Naslednji teden', ime: 'Luka Novak', telefon: '+386 41 234 567' };
}

describe('POST /api/chat', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.clearAllMocks();
    metadataLeadId = null;
    metadataQuoteId = null;
    makeFakeDb();
    vi.mocked(chat).mockResolvedValue({
      text: 'Pozdravljeni! Z veseljem vam pomagam. O podjetju vam sporočam zdaj:',
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      latencyMs: 1,
    });
    vi.mocked(extractInquiry).mockResolvedValue(makeFullInquiry());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates lead + draft quote when the AI has all five fields', async () => {
    const res = await POST(makeRequest({ message: 'Želim servis klime', conversationId: 'conv-1' }));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.fromAi).toBe(true);
    expect(body.aiUnavailable).toBe(false);
    expect(body.reply).toBeTruthy();

    expect(body.lead).toMatchObject({ id: 'lead-1', status: 'NEW', alreadyExisted: false });
    expect(body.quote).toMatchObject({ id: 'quote-1', quoteNumber: 'PON-2026-0004', status: 'DRAFT', total: 49000, alreadyExisted: false });

    // lead inserted exactly once, quote inserted exactly once, contact not duplicated (found existing)
    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.filter((t) => /insert into "leads"/i.test(t)).length).toBe(1);
    expect(calls.filter((t) => /insert into "quotes"/i.test(t)).length).toBe(1);
    expect(calls.filter((t) => /insert into "quote_line_items"/i.test(t)).length).toBe(1);
  });

  it('does not double-create the lead on repeated sends (double-click)', async () => {
    const first = await POST(makeRequest({ message: 'Želim servis klime', conversationId: 'conv-1' }));
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.lead.alreadyExisted).toBe(false);

    // simulate the conversation metadata having stored the lead this time
    metadataLeadId = 'lead-1';
    metadataQuoteId = 'quote-1';

    const second = await POST(makeRequest({ message: 'Kdaj bo servis?', conversationId: 'conv-1' }));
    const secondBody = await second.json();
    expect(secondBody.fromAi).toBe(true);
    expect(secondBody.lead.alreadyExisted).toBe(true);
    expect(secondBody.quote?.id).toBe('quote-1');

    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    const leadInserts = calls.filter((t) => /insert into "leads"/i.test(t)).length;
    const quoteInserts = calls.filter((t) => /insert into "quotes"/i.test(t)).length;
    expect(leadInserts).toBe(1); // only from the first call
    expect(quoteInserts).toBe(1);
  });

  it('does not create a lead when the AI has not collected all five fields', async () => {
    vi.mocked(extractInquiry).mockResolvedValue({ kaj: 'Servis klime', kje: null, kdaj: null, ime: 'Luka Novak', telefon: null });

    const res = await POST(makeRequest({ message: 'Potrebujem servis klime', conversationId: 'conv-1' }));
    const body = await res.json();

    expect(body.fromAi).toBe(true);
    expect(body.lead).toBeNull();
    expect(body.quote).toBeNull();

    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.some((t) => /insert into "leads"/i.test(t))).toBe(false);
  });

  it('does not create a lead on an incomplete conversation that already has a lead via confirm', async () => {
    // conversation already has a lead (created via confirm/manual path with metadata)
    metadataLeadId = 'lead-1';
    metadataQuoteId = 'quote-1';

    const res = await POST(makeRequest({ message: 'Kdaj bo servis?', conversationId: 'conv-1' }));
    const body = await res.json();

    expect(body.fromAi).toBe(true);
    expect(body.lead.alreadyExisted).toBe(true);

    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.filter((t) => /insert into "leads"/i.test(t)).length).toBe(0);
  });

  it('returns the safe error code when the AI call fails', async () => {
    const { AiUnavailableError } = await import('@/lib/ai');
    vi.mocked(chat).mockRejectedValue(new AiUnavailableError('quota'));

    const res = await POST(makeRequest({ message: 'Želim servis klime', conversationId: 'conv-1' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.fromAi).toBe(false);
    expect(body.aiUnavailable).toBe(true);
    expect(body.aiError).toBe('quota');
    expect(body.reply).toMatch(/AI je trenutno nedosegljiv/i);

    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.some((t) => /insert into "leads"/i.test(t))).toBe(false);
  });
});
