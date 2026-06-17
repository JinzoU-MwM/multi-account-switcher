import { describe, it, expect } from 'vitest';
import { encrypt, decrypt, generateKey } from './crypto';

describe('crypto', () => {
  it('round-trips plaintext through encrypt/decrypt', async () => {
    const key = await generateKey();
    const field = await encrypt('s3cr3t-pass', key);
    expect(field.iv).toBeTruthy();
    expect(field.ciphertext).toBeTruthy();
    expect(await decrypt(field, key)).toBe('s3cr3t-pass');
  });
  it('uses a fresh IV each call', async () => {
    const key = await generateKey();
    const a = await encrypt('same', key);
    const b = await encrypt('same', key);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });
  it('fails to decrypt with the wrong key', async () => {
    const k1 = await generateKey();
    const k2 = await generateKey();
    const field = await encrypt('hello', k1);
    await expect(decrypt(field, k2)).rejects.toBeTruthy();
  });
  it('round-trips unicode', async () => {
    const key = await generateKey();
    expect(await decrypt(await encrypt('pä$$wörd🔐', key), key)).toBe('pä$$wörd🔐');
  });
});
