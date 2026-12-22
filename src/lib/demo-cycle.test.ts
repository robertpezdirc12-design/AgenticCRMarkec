import { describe, it, expect } from 'vitest';
import { cycle } from './demo-cycle';

const LEAD_FLOW = ['NEW', 'CONTACTED', 'QUALIFIED', 'QUOTE_SENT', 'WON'] as const;
const QUOTE_FLOW = ['DRAFT', 'SENT', 'ACCEPTED'] as const;

describe('demo status cycle', () => {
  it('advances through the lead flow', () => {
    expect(cycle(LEAD_FLOW, 'NEW')).toBe('CONTACTED');
    expect(cycle(LEAD_FLOW, 'CONTACTED')).toBe('QUALIFIED');
    expect(cycle(LEAD_FLOW, 'QUALIFIED')).toBe('QUOTE_SENT');
    expect(cycle(LEAD_FLOW, 'QUOTE_SENT')).toBe('WON');
  });

  it('never wraps a terminal lead status back to start', () => {
    expect(cycle(LEAD_FLOW, 'WON')).toBe('WON');
  });

  it('never wraps a terminal quote status back to start', () => {
    expect(cycle(QUOTE_FLOW, 'DRAFT')).toBe('SENT');
    expect(cycle(QUOTE_FLOW, 'SENT')).toBe('ACCEPTED');
    expect(cycle(QUOTE_FLOW, 'ACCEPTED')).toBe('ACCEPTED');
  });

  it('unknown status restarts at flow start', () => {
    expect(cycle(LEAD_FLOW, 'NOT_A_STATUS')).toBe('NEW');
  });
});
