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
