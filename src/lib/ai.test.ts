import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from '@/lib/ai';

describe('buildSystemPrompt', () => {
  it('includes the company name, activity and services', () => {
    const prompt = buildSystemPrompt({
      companyName: 'Testpodjetje',
      activity: 'serviser',
      services: [
        { name: 'Servis', description: 'Tesni', priceMinor: 4900 },
        { name: 'Montaža', priceMinor: 5900 },
      ],
    });
    expect(prompt).toContain('Testpodjetje');
    expect(prompt).toContain('serviser');
    expect(prompt).toContain('Servis');
    expect(prompt).toContain('Montaža');
    expect(prompt).toContain('kaj');
    expect(prompt.toLowerCase()).toContain('telefon');
    expect(prompt.toLowerCase()).toContain('osnutek');
  });

  it('uses the override when provided', () => {
    const prompt = buildSystemPrompt({
      companyName: 'X',
      activity: 'generale',
      services: [],
      aiPromptOverride: 'Custom Slovenian prompt.',
    });
    expect(prompt).toBe('Custom Slovenian prompt.');
  });
});

describe('classifyAiError + default model', () => {
  it('maps 401/403 to invalid_key', async () => {
    const { classifyAiError } = await import('@/lib/ai');
    expect(classifyAiError({ status: 401, message: 'Invalid authentication credentials' })).toBe('invalid_key');
    expect(classifyAiError({ status: 403, message: 'Forbidden' })).toBe('invalid_key');
    expect(classifyAiError({ message: 'Request failed: [403] Forbidden: API key not valid.' })).toBe('invalid_key');
  });

  it('maps 404 to model_not_found', async () => {
    const { classifyAiError } = await import('@/lib/ai');
    expect(classifyAiError({ status: 404, message: 'Model not found' })).toBe('model_not_found');
    expect(classifyAiError({ message: 'Not found: model gemini-2.5-flash-lite is no longer available to new users' })).toBe('model_not_found');
  });

  it('maps 429/quota/rate-limit messages to quota', async () => {
    const { classifyAiError } = await import('@/lib/ai');
    expect(classifyAiError({ status: 429, message: 'Resource has been exhausted' })).toBe('quota');
    expect(classifyAiError({ message: 'HTTP 429 — quota_exceeded' })).toBe('quota');
    expect(classifyAiError({ message: 'rate limit exceeded for project' })).toBe('quota');
  });

  it('falls back to network for unknown errors', async () => {
    const { classifyAiError } = await import('@/lib/ai');
    expect(classifyAiError(new Error('socket hang up'))).toBe('network');
    expect(classifyAiError({ message: 'ECONNRESET' })).toBe('network');
    expect(classifyAiError(undefined)).toBe('network');
  });

  it('defaults gemini to gemini-3.1-flash-lite', async () => {
    const { defaultModelFor } = await import('@/lib/ai');
    expect(defaultModelFor('gemini')).toBe('gemini-3.1-flash-lite');
    expect(defaultModelFor('anthropic')).toBeDefined();
    expect(defaultModelFor('openai')).toBeDefined();
  });
});
