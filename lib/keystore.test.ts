import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { getDeviceKey, _resetKeyCache } from './keystore';
import { encrypt, decrypt } from './crypto';

describe('keystore', () => {
  beforeEach(() => {
    _resetKeyCache();
    indexedDB.deleteDatabase('mas-keystore');
  });

  it('returns a usable AES-GCM CryptoKey', async () => {
    const key = await getDeviceKey();
    expect(key).toBeInstanceOf(CryptoKey);
    expect(key.algorithm).toMatchObject({ name: 'AES-GCM' });
  });

  it('generates a non-extractable key', async () => {
    const key = await getDeviceKey();
    expect(key.extractable).toBe(false);
  });

  it('persists the same key across cache resets (re-read from IndexedDB)', async () => {
    const key1 = await getDeviceKey();
    const field = await encrypt('persisted', key1);
    _resetKeyCache();
    const key2 = await getDeviceKey();
    expect(await decrypt(field, key2)).toBe('persisted');
  });
});
