import { accountsItem } from './storage';
import { encrypt, decrypt } from './crypto';
import { getDeviceKey } from './keystore';
import { registrableDomain } from './domain';
import type { Account, AccountSummary, Credential, ImportRow } from './types';

const SEP = '\0';
const dedupeKey = (domain: string, username: string) => domain + SEP + username;
const toSummary = (a: Account): AccountSummary => ({
  id: a.id, domain: a.domain, username: a.username, updatedAt: a.updatedAt,
});

export async function listByDomain(domain: string): Promise<AccountSummary[]> {
  const all = await accountsItem.getValue();
  return all.filter((a) => a.domain === domain).map(toSummary).sort((x, y) => y.updatedAt - x.updatedAt);
}

export async function listAll(): Promise<AccountSummary[]> {
  const all = await accountsItem.getValue();
  return all.map(toSummary).sort((x, y) => x.domain.localeCompare(y.domain) || x.username.localeCompare(y.username));
}

export async function exists(domain: string, username: string): Promise<boolean> {
  const all = await accountsItem.getValue();
  return all.some((a) => a.domain === domain && a.username === username);
}

export async function getCredential(id: string): Promise<Credential | null> {
  const all = await accountsItem.getValue();
  const a = all.find((x) => x.id === id);
  if (!a) return null;
  const key = await getDeviceKey();
  return { username: a.username, password: await decrypt(a.encryptedPassword, key) };
}

export async function saveCredential(urlOrDomain: string, username: string, password: string): Promise<Account> {
  const domain = registrableDomain(urlOrDomain) || urlOrDomain;
  const key = await getDeviceKey();
  const encryptedPassword = await encrypt(password, key);
  const all = await accountsItem.getValue();
  // Ensure strictly increasing timestamps even if called in the same ms
  const maxExisting = all.reduce((m, a) => Math.max(m, a.updatedAt), 0);
  const now = Math.max(Date.now(), maxExisting + 1);
  const existing = all.find((a) => a.domain === domain && a.username === username);
  if (existing) {
    const saved: Account = { ...existing, encryptedPassword, updatedAt: now };
    await accountsItem.setValue(all.map((a) => (a.id === existing.id ? saved : a)));
    return saved;
  }
  const saved: Account = { id: crypto.randomUUID(), domain, username, encryptedPassword, createdAt: now, updatedAt: now };
  await accountsItem.setValue([...all, saved]);
  return saved;
}

export async function updateAccount(id: string, changes: { username?: string; password?: string }): Promise<Account> {
  const all = await accountsItem.getValue();
  const a = all.find((x) => x.id === id);
  if (!a) throw new Error(`Account not found: ${id}`);
  let encryptedPassword = a.encryptedPassword;
  if (changes.password != null) {
    encryptedPassword = await encrypt(changes.password, await getDeviceKey());
  }
  const updated: Account = {
    ...a,
    username: changes.username ?? a.username,
    encryptedPassword,
    updatedAt: Date.now(),
  };
  await accountsItem.setValue(all.map((x) => (x.id === id ? updated : x)));
  return updated;
}

export async function deleteAccounts(ids: string[]): Promise<void> {
  const all = await accountsItem.getValue();
  const set = new Set(ids);
  await accountsItem.setValue(all.filter((a) => !set.has(a.id)));
}

export async function importRows(rows: ImportRow[]): Promise<{ imported: number; skipped: number }> {
  const key = await getDeviceKey();
  const all = await accountsItem.getValue();
  const seen = new Set(all.map((a) => dedupeKey(a.domain, a.username)));
  const additions: Account[] = [];
  let imported = 0, skipped = 0;
  const now = Date.now();
  for (const row of rows) {
    const domain = registrableDomain(row.url);
    if (!domain || !row.username || !row.password) { skipped++; continue; }
    const dk = dedupeKey(domain, row.username);
    if (seen.has(dk)) { skipped++; continue; }
    seen.add(dk);
    additions.push({
      id: crypto.randomUUID(), domain, username: row.username,
      encryptedPassword: await encrypt(row.password, key),
      createdAt: now, updatedAt: now,
    });
    imported++;
  }
  if (additions.length) await accountsItem.setValue([...all, ...additions]);
  return { imported, skipped };
}
