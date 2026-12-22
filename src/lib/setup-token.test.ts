import { describe, it, expect } from 'vitest';
import { extractBearer, isValidSetupToken } from './setup-token';

describe('extractBearer', () => {
  it('extracts a bearer token', () => {
    const req = new Request('https://x', { headers: { authorization: 'Bearer abc123' } });
    expect(extractBearer(req)).toBe('abc123');
  });
  it('returns null when the header is missing or not a bearer', () => {
    expect(extractBearer(new Request('https://x'))).toBeNull();
    expect(extractBearer(new Request('https://x', { headers: { authorization: 'Basic abc' } }))).toBeNull();
  });
});

describe('isValidSetupToken', () => {
  it('accepts a matching token', () => {
    expect(isValidSetupToken('secret-token', 'secret-token')).toBe(true);
  });
  it('rejects a wrong token', () => {
    expect(isValidSetupToken('wrong', 'secret-token')).toBe(false);
  });
  it('rejects when the present token differs in length without throwing', () => {
    expect(isValidSetupToken('short', 'much-longer-token')).toBe(false);
  });
  it('rejects missing/empty tokens and missing expected token', () => {
    expect(isValidSetupToken(null, 'secret-token')).toBe(false);
    expect(isValidSetupToken('', 'secret-token')).toBe(false);
    expect(isValidSetupToken('secret-token', undefined)).toBe(false);
    expect(isValidSetupToken('secret-token', '')).toBe(false);
    expect(isValidSetupToken('secret-token', '  ')).toBe(false);
  });
});
