import { describe, it, expect } from 'vitest';
import { formatMinor, formatRelativeTime, LEAD_STATUS_LABELS, QUOTE_STATUS_LABELS, truncate } from '@/lib/utils';

describe('formatMinor', () => {
  it('formats minor units as EUR', () => {
    expect(formatMinor(12900)).toMatch(/129[,.]00/);
    expect(formatMinor(0)).toContain('0');
  });
});

describe('formatRelativeTime', () => {
  it('returns pravkar for < 60s', () => {
    expect(formatRelativeTime(new Date())).toBe('pravkar');
  });
  it('returns a non-empty string for minutes', () => {
    const d = new Date(Date.now() - 5 * 60 * 1000);
    expect(formatRelativeTime(d)).toContain('5');
  });
});

describe('status labels', () => {
  it('has Slovenian labels for all lead statuses', () => {
    for (const key of ['NEW', 'CONTACTED', 'QUALIFIED', 'QUOTE_SENT', 'WON', 'LOST', 'DISQUALIFIED']) {
      expect(LEAD_STATUS_LABELS[key]).toBeTruthy();
    }
  });
  it('has Slovenian labels for quote statuses', () => {
    for (const key of ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED']) {
      expect(QUOTE_STATUS_LABELS[key]).toBeTruthy();
    }
  });
});

describe('truncate', () => {
  it('truncates long text with ellipsis', () => {
    expect(truncate('abcdefghij', 5)).toBe('abcde…');
  });
  it('leaves short text untouched', () => {
    expect(truncate('short', 20)).toBe('short');
  });
});
