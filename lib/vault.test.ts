import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import * as vault from './vault';
import { _resetKeyCache } from './keystore';

describe('vault', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    _resetKeyCache();
    indexedDB.deleteDatabase('mas-keystore');
  });

  it('saves and reads back a credential (round-trips the password)', async () => {
    const acc = await vault.saveCredential('https://x.com/login', 'alice', 'pw1');
    expect(acc.domain).toBe('x.com');
    const cred = await vault.getCredential(acc.id);
    expect(cred).toEqual({ username: 'alice', password: 'pw1' });
  });

  it('lists accounts by domain, newest first', async () => {
    await vault.saveCredential('https://x.com', 'a', 'p');
    await vault.saveCredential('https://x.com', 'b', 'p');
    const list = await vault.listByDomain('x.com');
    expect(list.map((a) => a.username)).toEqual(['b', 'a']);
  });

  it('exists() detects a stored (domain, username)', async () => {
    await vault.saveCredential('https://x.com', 'alice', 'p');
    expect(await vault.exists('x.com', 'alice')).toBe(true);
    expect(await vault.exists('x.com', 'bob')).toBe(false);
  });

  it('saveCredential updates the password for an existing (domain, username)', async () => {
    const a1 = await vault.saveCredential('https://x.com', 'alice', 'old');
    const a2 = await vault.saveCredential('https://x.com', 'alice', 'new');
    expect(a2.id).toBe(a1.id);
    expect((await vault.getCredential(a1.id))?.password).toBe('new');
    expect((await vault.listAll()).length).toBe(1);
  });

  it('updateAccount changes username and/or password', async () => {
    const a = await vault.saveCredential('https://x.com', 'alice', 'p');
    const up = await vault.updateAccount(a.id, { username: 'alice2', password: 'p2' });
    expect(up.username).toBe('alice2');
    expect((await vault.getCredential(a.id))?.password).toBe('p2');
  });

  it('deleteAccounts removes by id', async () => {
    const a = await vault.saveCredential('https://x.com', 'alice', 'p');
    await vault.deleteAccounts([a.id]);
    expect(await vault.listAll()).toEqual([]);
  });

  it('importRows dedupes and skips invalid rows', async () => {
    await vault.saveCredential('https://x.com', 'alice', 'p');
    const res = await vault.importRows([
      { url: 'https://x.com/login', username: 'alice', password: 'p' }, // dup
      { url: 'https://y.com', username: 'bob', password: 'p' },         // new
      { url: 'not-a-url', username: 'c', password: 'p' },               // bad domain
      { url: 'https://z.com', username: '', password: 'p' },            // no username
    ]);
    expect(res).toEqual({ imported: 1, skipped: 3 });
    expect((await vault.listAll()).map((a) => a.domain).sort()).toEqual(['x.com', 'y.com']);
  });
});
