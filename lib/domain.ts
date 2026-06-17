import { getDomain } from 'tldts';

/** Registrable domain (eTLD+1) for a URL or hostname; '' if not resolvable. */
export function registrableDomain(input: string): string {
  if (!input) return '';
  return getDomain(input, { allowPrivateDomains: true }) ?? '';
}
