import { describe, it, expect } from 'vitest';
import { registrableDomain } from './domain';

describe('registrableDomain', () => {
  it('extracts eTLD+1 from a full URL', () => {
    expect(registrableDomain('https://www.facebook.com/login')).toBe('facebook.com');
  });
  it('collapses subdomains to the registrable domain', () => {
    expect(registrableDomain('admin.example.com')).toBe('example.com');
  });
  it('handles multi-part public suffixes', () => {
    expect(registrableDomain('https://a.foo.co.uk/x')).toBe('foo.co.uk');
  });
  it('treats private suffixes (github.io) as registrable', () => {
    expect(registrableDomain('https://alice.github.io')).toBe('alice.github.io');
  });
  it('returns "" for non-resolvable hosts', () => {
    expect(registrableDomain('localhost')).toBe('');
    expect(registrableDomain('')).toBe('');
  });
});
