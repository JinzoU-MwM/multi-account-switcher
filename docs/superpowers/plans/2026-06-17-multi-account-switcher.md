# Multi-Account Switcher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Manifest V3 browser extension (Chrome/Brave now, Firefox-ready) that switches between saved logins for the current site in one click — autofill + auto-submit — with passwords AES-GCM encrypted at rest, plus Chrome-CSV import and new-credential auto-detection. UI in Indonesian.

**Architecture:** WXT (Vite-based) extension with a background service worker as the single storage/crypto authority, a content script that detects/fills/submits login forms, and React+TanStack popup & options pages. A framework-free `lib/` core (crypto, keystore, vault, csv, domain, storage, messaging) is unit-tested with `WxtVitest` + `fakeBrowser`.

**Tech Stack:** WXT, React, TypeScript, Tailwind v4, TanStack (Router/Query/Table/Store), `@webext-core/messaging`, `tldts`, Web Crypto API (AES-GCM, non-extractable key in IndexedDB). Tests: Vitest + jsdom + `fake-indexeddb`.

**Spec:** `docs/superpowers/specs/2026-06-17-multi-account-switcher-design.md`

---

## File structure

```
multi-account-switcher/
├─ entrypoints/
│  ├─ background.ts              # message hub, badge, vault orchestration
│  ├─ content/
│  │  ├─ index.ts                # detect + messaging + fill + submit-intercept
│  │  ├─ formDetector.ts         # find username/password fields
│  │  ├─ filler.ts               # fill values + submit
│  │  └─ savePrompt.ts           # in-page "save credential?" banner
│  ├─ popup/                     # index.html + main.tsx + App.tsx
│  └─ options/                   # index.html + main.tsx + routeTree.tsx + routes/
├─ lib/                          # framework-free, unit-tested core
│  ├─ types.ts                   # Account, Settings, Credential, etc.
│  ├─ messaging.ts               # typed protocol (sendMessage/onMessage)
│  ├─ domain.ts                  # registrable domain (eTLD+1)
│  ├─ crypto.ts                  # AES-GCM encrypt/decrypt (key param)
│  ├─ keystore.ts                # non-extractable device key in IndexedDB
│  ├─ csv.ts                     # Chrome CSV parser
│  ├─ storage.ts                 # wxt/storage items
│  └─ vault.ts                   # account CRUD + dedupe + import
├─ components/                   # shared React UI
├─ assets/tailwind.css
├─ public/icon/{16,32,48,128}.png
├─ scripts/make-icons.mjs        # placeholder icon generator
├─ wxt.config.ts vitest.config.ts tailwind? tsconfig.json package.json
└─ docs/superpowers/…
```

Each `lib/` module has one responsibility and is imported explicitly via the `@/` alias (WXT maps `@` → project root). Entrypoints use WXT auto-imported globals (`defineBackground`, `defineContentScript`, `browser`).

---

## Phase 0 — Scaffolding

### Task 1: Project scaffold, dependencies, config, icons

**Files:**
- Create: `package.json`, `wxt.config.ts`, `vitest.config.ts`, `tsconfig.json`, `.gitignore`, `assets/tailwind.css`, `scripts/make-icons.mjs`, `entrypoints/background.ts` (stub), `entrypoints/popup/index.html`, `entrypoints/popup/main.tsx`, `entrypoints/popup/App.tsx`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "multi-account-switcher",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "compile": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "icons": "node scripts/make-icons.mjs",
    "postinstall": "wxt prepare"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run:
```bash
npm install react react-dom @webext-core/messaging tldts \
  @tanstack/react-query @tanstack/react-router @tanstack/react-table \
  @tanstack/store @tanstack/react-store
npm install -D wxt @wxt-dev/module-react @tailwindcss/vite tailwindcss \
  typescript @types/react @types/react-dom @types/node \
  vitest jsdom fake-indexeddb
```
Expected: installs complete; `postinstall` runs `wxt prepare` (may warn that no entrypoints exist yet — fine).

- [ ] **Step 3: Create `wxt.config.ts`**

```ts
import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Multi-Account Switcher',
    description: 'Beralih antar akun tersimpan dengan satu klik. Impor, isi otomatis, dan login instan.',
    permissions: ['storage', 'activeTab'],
    host_permissions: ['<all_urls>'],
    action: { default_title: 'Multi-Account Switcher' },
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    environment: 'node',
    globals: true,
  },
});
```

- [ ] **Step 5: Create `tsconfig.json`**

```json
{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true
  },
  "include": ["**/*.ts", "**/*.tsx"]
}
```

- [ ] **Step 6: Create `.gitignore`**

```gitignore
node_modules/
.wxt/
.output/
stats.html
*.zip
```

- [ ] **Step 7: Create `assets/tailwind.css`**

```css
@import "tailwindcss";

:root { color-scheme: light dark; }
html, body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
```

- [ ] **Step 8: Create `scripts/make-icons.mjs`** (valid PNGs, no native deps; uses stored-deflate)

```js
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) {
  let c = ~0 >>> 0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}
function adler32(buf) {
  let a = 1, b = 0;
  for (let i = 0; i < buf.length; i++) { a = (a + buf[i]) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
}
function solidPng(size, [r, g, b]) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])]));
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const len = raw.length; // < 65535 for size <= 128
  const stored = Buffer.from([0x01, len & 255, (len >> 8) & 255, (~len) & 255, ((~len) >> 8) & 255]);
  const zlib = Buffer.concat([Buffer.from([0x78, 0x01]), stored, raw, u32(adler32(raw))]);
  return Buffer.concat([sig, ihdr, chunk('IDAT', zlib), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('public/icon', { recursive: true });
for (const size of [16, 32, 48, 128]) writeFileSync(`public/icon/${size}.png`, solidPng(size, [37, 99, 235]));
console.log('icons written to public/icon/');
```

- [ ] **Step 9: Generate icons**

Run: `npm run icons`
Expected: `icons written to public/icon/` and four PNG files exist.

- [ ] **Step 10: Create a minimal popup so the project builds** — `entrypoints/popup/index.html`

```html
<!doctype html>
<html lang="id">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Multi-Account Switcher</title></head>
  <body><div id="root"></div><script type="module" src="./main.tsx"></script></body>
</html>
```

- [ ] **Step 11: Create `entrypoints/popup/main.tsx`**

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@/assets/tailwind.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```

- [ ] **Step 12: Create `entrypoints/popup/App.tsx` (placeholder)**

```tsx
export default function App() {
  return <div className="w-[360px] p-4 text-sm">Multi-Account Switcher</div>;
}
```

- [ ] **Step 13: Create `entrypoints/background.ts` (stub)**

```ts
export default defineBackground(() => {
  // wired up in Task 9
});
```

- [ ] **Step 14: Verify the dev build compiles**

Run: `npm run build`
Expected: WXT builds successfully into `.output/chrome-mv3/` with no errors.

- [ ] **Step 15: Commit**

```bash
git add -A
git commit -m "chore: scaffold WXT + React + TanStack extension project"
```

---

## Phase 1 — Core (`lib/`), TDD

### Task 2: Shared types + messaging protocol

**Files:**
- Create: `lib/types.ts`, `lib/messaging.ts`

- [ ] **Step 1: Create `lib/types.ts`**

```ts
export interface EncryptedField {
  iv: string;          // base64
  ciphertext: string;  // base64
}

export interface Account {
  id: string;
  domain: string;                    // registrable domain (eTLD+1)
  username: string;                  // stored in clear
  encryptedPassword: EncryptedField; // AES-GCM
  createdAt: number;                 // epoch ms
  updatedAt: number;
}

/** Account without the password, for lists/tables. */
export interface AccountSummary {
  id: string;
  domain: string;
  username: string;
  updatedAt: number;
}

/** Decrypted credential — only ever passed in messages, never persisted. */
export interface Credential {
  username: string;
  password: string;
}

export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  autoSubmit: boolean;
  theme: Theme;
  syncEnabled: false; // reserved for v2
}

export const DEFAULT_SETTINGS: Settings = {
  autoSubmit: true,
  theme: 'system',
  syncEnabled: false,
};

/** A row parsed from a Chrome password-export CSV, reduced to what import needs. */
export interface ImportRow {
  url: string;
  username: string;
  password: string;
}
```

- [ ] **Step 2: Create `lib/messaging.ts`** (typed protocol via `@webext-core/messaging`)

```ts
import { defineExtensionMessaging } from '@webext-core/messaging';
import type { Account, AccountSummary, Credential, ImportRow, Settings } from './types';

interface ProtocolMap {
  // any context -> background
  getAccountsForDomain(domain: string): AccountSummary[];
  getAllAccounts(): AccountSummary[];
  pageInfo(data: { domain: string; hasLoginForm: boolean }): void;
  fillAccount(data: { accountId: string; tabId: number }): void;
  checkCredentialExists(data: { domain: string; username: string }): boolean;
  saveCredential(data: { domain: string; username: string; password: string }): Account;
  updateAccount(data: { id: string; username?: string; password?: string }): Account;
  deleteAccounts(ids: string[]): void;
  importCsv(rows: ImportRow[]): { imported: number; skipped: number };
  getSettings(): Settings;
  setSettings(patch: Partial<Settings>): Settings;
  // background -> content (sent with a tabId)
  fillCredential(data: { credential: Credential; autoSubmit: boolean }): void;
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
```

- [ ] **Step 3: Typecheck**

Run: `npm run compile`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat(core): shared types and typed messaging protocol"
```

---

### Task 3: `lib/domain.ts` — registrable domain (eTLD+1)

**Files:**
- Create: `lib/domain.ts`, `lib/domain.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/domain.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/domain.test.ts`
Expected: FAIL — `registrableDomain` is not defined.

- [ ] **Step 3: Write minimal implementation** — `lib/domain.ts`

```ts
import { getDomain } from 'tldts';

/** Registrable domain (eTLD+1) for a URL or hostname; '' if not resolvable. */
export function registrableDomain(input: string): string {
  if (!input) return '';
  return getDomain(input, { allowPrivateDomains: true }) ?? '';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/domain.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): registrable-domain matching with tldts"
```

---

### Task 4: `lib/crypto.ts` — AES-GCM encrypt/decrypt

**Files:**
- Create: `lib/crypto.ts`, `lib/crypto.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/crypto.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/crypto.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `lib/crypto.ts`

```ts
import type { EncryptedField } from './types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Generate an AES-GCM 256-bit key. Non-extractable unless extractable=true. */
export async function generateKey(extractable = false): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt']);
}

export async function encrypt(plaintext: string, key: CryptoKey): Promise<EncryptedField> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plaintext));
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ct)) };
}

export async function decrypt(field: EncryptedField, key: CryptoKey): Promise<string> {
  const iv = fromBase64(field.iv);
  const ct = fromBase64(field.ciphertext);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return decoder.decode(pt);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/crypto.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): AES-GCM encrypt/decrypt helpers"
```

---

### Task 5: `lib/keystore.ts` — non-extractable device key in IndexedDB

**Files:**
- Create: `lib/keystore.ts`, `lib/keystore.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/keystore.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/keystore.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `lib/keystore.ts`

```ts
import { generateKey } from './crypto';

const DB_NAME = 'mas-keystore';
const STORE = 'keys';
const KEY_ID = 'device-key';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<CryptoKey | undefined> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, key: string, value: CryptoKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

let cached: CryptoKey | null = null;

/** Device encryption key. Generates + persists a non-extractable key on first use. */
export async function getDeviceKey(): Promise<CryptoKey> {
  if (cached) return cached;
  const db = await openDb();
  try {
    let key = await idbGet(db, KEY_ID);
    if (!key) {
      key = await generateKey(false); // non-extractable
      await idbPut(db, KEY_ID, key);
    }
    cached = key;
    return key;
  } finally {
    db.close(); // don't leave the connection open (keeps deleteDatabase unblocked in tests)
  }
}

/** Test-only: clear the in-memory cache so the next call re-reads IndexedDB. */
export function _resetKeyCache(): void {
  cached = null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/keystore.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): non-extractable device key persisted in IndexedDB"
```

---

### Task 6: `lib/csv.ts` — Chrome password-export CSV parser

**Files:**
- Create: `lib/csv.ts`, `lib/csv.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/csv.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { parseCsv, parseChromeCsv } from './csv';

describe('parseCsv', () => {
  it('parses simple rows', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('handles quoted fields with commas and escaped quotes', () => {
    expect(parseCsv('a,b\n"x,y","he said ""hi"""')).toEqual([
      ['a', 'b'],
      ['x,y', 'he said "hi"'],
    ]);
  });
  it('handles embedded newlines inside quotes', () => {
    expect(parseCsv('a\n"line1\nline2"')).toEqual([['a'], ['line1\nline2']]);
  });
  it('ignores a trailing newline', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('parseChromeCsv', () => {
  const header = 'name,url,username,password,note';
  it('maps columns by header regardless of order/case', () => {
    const text = `URL,Username,Password\nhttps://x.com,alice,secret`;
    expect(parseChromeCsv(text)).toEqual([
      { name: '', url: 'https://x.com', username: 'alice', password: 'secret', note: '' },
    ]);
  });
  it('parses the standard Chrome export', () => {
    const text = `${header}\nGitHub,https://github.com/login,bob,pw123,note here`;
    expect(parseChromeCsv(text)).toEqual([
      { name: 'GitHub', url: 'https://github.com/login', username: 'bob', password: 'pw123', note: 'note here' },
    ]);
  });
  it('skips blank lines', () => {
    const text = `${header}\nA,https://a.com,u,p,\n\n`;
    expect(parseChromeCsv(text)).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/csv.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `lib/csv.ts`

```ts
export interface ChromeCsvRow {
  name: string;
  url: string;
  username: string;
  password: string;
  note: string;
}

/** Minimal RFC-4180-ish CSV parser: quotes, escaped quotes, embedded commas/newlines. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  row.push(field);
  rows.push(row);
  // drop a trailing empty row from a trailing newline
  const last = rows[rows.length - 1];
  if (last && last.length === 1 && last[0] === '') rows.pop();
  return rows;
}

function at(row: string[], i: number): string {
  return i >= 0 && i < row.length ? row[i] : '';
}

/** Parse a Chrome password-export CSV into typed rows, mapping columns by header. */
export function parseChromeCsv(text: string): ChromeCsvRow[] {
  const records = parseCsv(text);
  if (records.length === 0) return [];
  const header = records[0].map((h) => h.trim().toLowerCase());
  const idx = {
    name: header.indexOf('name'),
    url: header.indexOf('url'),
    username: header.indexOf('username'),
    password: header.indexOf('password'),
    note: header.indexOf('note'),
  };
  const out: ChromeCsvRow[] = [];
  for (let i = 1; i < records.length; i++) {
    const r = records[i];
    if (r.length === 1 && r[0].trim() === '') continue;
    out.push({
      name: at(r, idx.name),
      url: at(r, idx.url),
      username: at(r, idx.username),
      password: at(r, idx.password),
      note: at(r, idx.note),
    });
  }
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/csv.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): Chrome password-export CSV parser"
```

---

### Task 7: `lib/storage.ts` — typed wxt/storage items

**Files:**
- Create: `lib/storage.ts`, `lib/storage.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/storage.test.ts`

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { accountsItem, settingsItem } from './storage';
import { DEFAULT_SETTINGS } from './types';

describe('storage items', () => {
  beforeEach(() => fakeBrowser.reset());

  it('accounts falls back to []', async () => {
    expect(await accountsItem.getValue()).toEqual([]);
  });
  it('settings falls back to defaults', async () => {
    expect(await settingsItem.getValue()).toEqual(DEFAULT_SETTINGS);
  });
  it('round-trips a settings change', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, autoSubmit: false });
    expect((await settingsItem.getValue()).autoSubmit).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/storage.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `lib/storage.ts`

```ts
import { storage } from '#imports';
import type { Account, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';

export const accountsItem = storage.defineItem<Account[]>('local:accounts', {
  fallback: [],
});

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/storage.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): typed local storage items for accounts and settings"
```

---

### Task 8: `lib/vault.ts` — account CRUD, dedupe, import

**Files:**
- Create: `lib/vault.ts`, `lib/vault.test.ts`

- [ ] **Step 1: Write the failing test** — `lib/vault.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/vault.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `lib/vault.ts`

```ts
import { accountsItem } from './storage';
import { encrypt, decrypt } from './crypto';
import { getDeviceKey } from './keystore';
import { registrableDomain } from './domain';
import type { Account, AccountSummary, Credential, ImportRow } from './types';

const SEP = ' ';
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
  const now = Date.now();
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/vault.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Run the whole core suite**

Run: `npm test`
Expected: all `lib/*.test.ts` pass.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(core): vault CRUD, dedupe, and CSV import"
```

---

## Phase 2 — Background service worker

### Task 9: `entrypoints/background.ts` — message hub + badge

**Files:**
- Modify: `entrypoints/background.ts`

- [ ] **Step 1: Replace the stub with the full background** — `entrypoints/background.ts`

```ts
import { onMessage, sendMessage } from '@/lib/messaging';
import * as vault from '@/lib/vault';
import { settingsItem } from '@/lib/storage';

async function updateBadge(tabId: number, domain: string, hasLoginForm: boolean): Promise<void> {
  const count = hasLoginForm ? (await vault.listByDomain(domain)).length : 0;
  await browser.action.setBadgeText({ tabId, text: count > 0 ? String(count) : '' });
}

export default defineBackground(() => {
  browser.action.setBadgeBackgroundColor({ color: '#2563eb' });

  onMessage('pageInfo', async ({ data, sender }) => {
    const tabId = sender.tab?.id;
    if (tabId == null) return;
    await updateBadge(tabId, data.domain, data.hasLoginForm);
  });

  onMessage('getAccountsForDomain', ({ data }) => vault.listByDomain(data));
  onMessage('getAllAccounts', () => vault.listAll());

  onMessage('fillAccount', async ({ data }) => {
    const credential = await vault.getCredential(data.accountId);
    if (!credential) return;
    const { autoSubmit } = await settingsItem.getValue();
    await sendMessage('fillCredential', { credential, autoSubmit }, data.tabId);
  });

  onMessage('checkCredentialExists', ({ data }) => vault.exists(data.domain, data.username));
  onMessage('saveCredential', ({ data }) => vault.saveCredential(data.domain, data.username, data.password));
  onMessage('updateAccount', ({ data }) => vault.updateAccount(data.id, { username: data.username, password: data.password }));
  onMessage('deleteAccounts', ({ data }) => vault.deleteAccounts(data));
  onMessage('importCsv', ({ data }) => vault.importRows(data));
  onMessage('getSettings', () => settingsItem.getValue());
  onMessage('setSettings', async ({ data }) => {
    const next = { ...(await settingsItem.getValue()), ...data };
    await settingsItem.setValue(next);
    return next;
  });
});
```

- [ ] **Step 2: Typecheck**

Run: `npm run compile`
Expected: no errors.

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: builds with a background service worker entry.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat(background): message hub, badge updates, vault orchestration"
```

---

## Phase 3 — Content script

### Task 10: `entrypoints/content/formDetector.ts`

**Files:**
- Create: `entrypoints/content/formDetector.ts`, `entrypoints/content/formDetector.test.ts`

- [ ] **Step 1: Write the failing test** — `entrypoints/content/formDetector.test.ts`

```ts
// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { detectLoginForm } from './formDetector';

function setBody(html: string) { document.body.innerHTML = html; }

describe('detectLoginForm', () => {
  beforeEach(() => setBody(''));

  it('finds username (text) and password in a standard form', () => {
    setBody(`<form><input name="user" type="text"><input name="pass" type="password"></form>`);
    const d = detectLoginForm(document)!;
    expect(d).not.toBeNull();
    expect(d.password.name).toBe('pass');
    expect(d.username?.name).toBe('user');
  });

  it('prefers an email input as username', () => {
    setBody(`<form><input type="email" id="em"><input type="password"></form>`);
    expect(detectLoginForm(document)!.username?.id).toBe('em');
  });

  it('returns null when there is no password field', () => {
    setBody(`<form><input type="text"></form>`);
    expect(detectLoginForm(document)).toBeNull();
  });

  it('finds the password even with no username field', () => {
    setBody(`<form><input type="password" id="p"></form>`);
    const d = detectLoginForm(document)!;
    expect(d.password.id).toBe('p');
    expect(d.username).toBeNull();
  });

  it('ignores display:none fields', () => {
    setBody(`<form><input type="text" id="real"><input type="text" id="hid" style="display:none"><input type="password"></form>`);
    expect(detectLoginForm(document)!.username?.id).toBe('real');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run entrypoints/content/formDetector.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `entrypoints/content/formDetector.ts`

```ts
export interface DetectedForm {
  form: HTMLFormElement | null;
  username: HTMLInputElement | null;
  password: HTMLInputElement;
}

/** Detect a login form. If `scope` is given, search only within that form. */
export function detectLoginForm(root: Document, scope?: HTMLFormElement): DetectedForm | null {
  const container: ParentNode = scope ?? root;
  const password = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="password"]'))
    .find(isVisible);
  if (!password) return null;
  const form = scope ?? password.closest('form');
  const username = findUsernameField(form ?? root, password);
  return { form, username, password };
}

function findUsernameField(scope: ParentNode, password: HTMLInputElement): HTMLInputElement | null {
  const candidates = Array.from(
    scope.querySelectorAll<HTMLInputElement>(
      'input[autocomplete*="username"], input[type="email"], input[type="text"], input[type="tel"], input:not([type])',
    ),
  ).filter(isVisible);
  if (candidates.length === 0) return null;
  const before = candidates.filter(
    (c) => (password.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
  );
  const pool = before.length ? before : candidates;
  return pool.slice().sort((a, b) => usernameScore(b) - usernameScore(a))[0] ?? null;
}

function usernameScore(el: HTMLInputElement): number {
  const hay = `${el.autocomplete} ${el.name} ${el.id} ${el.type}`.toLowerCase();
  let s = 0;
  if (el.autocomplete && el.autocomplete.includes('username')) s += 5;
  if (el.type === 'email') s += 4;
  if (/email/.test(hay)) s += 3;
  if (/user|login|account/.test(hay)) s += 2;
  return s;
}

function isVisible(el: HTMLInputElement): boolean {
  if (el.type === 'hidden' || el.hidden || el.disabled) return false;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  return true;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run entrypoints/content/formDetector.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(content): login form detection heuristics"
```

---

### Task 11: `entrypoints/content/filler.ts`

**Files:**
- Create: `entrypoints/content/filler.ts`, `entrypoints/content/filler.test.ts`

- [ ] **Step 1: Write the failing test** — `entrypoints/content/filler.test.ts`

```ts
// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setNativeValue, fillAndMaybeSubmit } from './filler';
import { detectLoginForm } from './formDetector';

beforeEach(() => { document.body.innerHTML = ''; });

describe('setNativeValue', () => {
  it('sets the value and dispatches input + change', () => {
    document.body.innerHTML = `<input id="x" type="text">`;
    const el = document.getElementById('x') as HTMLInputElement;
    const input = vi.fn(), change = vi.fn();
    el.addEventListener('input', input);
    el.addEventListener('change', change);
    setNativeValue(el, 'hello');
    expect(el.value).toBe('hello');
    expect(input).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledOnce();
  });
});

describe('fillAndMaybeSubmit', () => {
  it('fills username + password', () => {
    document.body.innerHTML = `<form><input type="text" id="u"><input type="password" id="p"><button type="submit">Go</button></form>`;
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: 'alice', password: 'secret' }, false);
    expect((document.getElementById('u') as HTMLInputElement).value).toBe('alice');
    expect((document.getElementById('p') as HTMLInputElement).value).toBe('secret');
  });

  it('clicks submit when autoSubmit is true', () => {
    document.body.innerHTML = `<form><input type="password"><button type="submit" id="b">Go</button></form>`;
    const click = vi.fn();
    document.getElementById('b')!.addEventListener('click', click);
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: '', password: 'x' }, true);
    expect(click).toHaveBeenCalledOnce();
  });

  it('does not submit when autoSubmit is false', () => {
    document.body.innerHTML = `<form><input type="password"><button type="submit" id="b">Go</button></form>`;
    const click = vi.fn();
    document.getElementById('b')!.addEventListener('click', click);
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: '', password: 'x' }, false);
    expect(click).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run entrypoints/content/filler.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `entrypoints/content/filler.ts`

```ts
import type { Credential } from '@/lib/types';
import type { DetectedForm } from './formDetector';

/** Set an input's value via the native setter so framework-controlled inputs register it. */
export function setNativeValue(el: HTMLInputElement, value: string): void {
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function fillAndMaybeSubmit(detected: DetectedForm, cred: Credential, autoSubmit: boolean): void {
  if (detected.username) setNativeValue(detected.username, cred.username);
  setNativeValue(detected.password, cred.password);
  if (!autoSubmit) return;
  const form = detected.form;
  if (!form) return;
  const submitBtn = form.querySelector<HTMLElement>(
    'button[type="submit"], input[type="submit"], button:not([type])',
  );
  if (submitBtn) submitBtn.click();
  else if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.submit();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run entrypoints/content/filler.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(content): fill values via native setter and submit"
```

---

### Task 12: `entrypoints/content/savePrompt.ts`

**Files:**
- Create: `entrypoints/content/savePrompt.ts`, `entrypoints/content/savePrompt.test.ts`

- [ ] **Step 1: Write the failing test** — `entrypoints/content/savePrompt.test.ts`

```ts
// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { showSavePrompt } from './savePrompt';

beforeEach(() => { document.body.innerHTML = ''; });

describe('showSavePrompt', () => {
  it('mounts a host element and calls onSave when Simpan is clicked', () => {
    const onSave = vi.fn();
    showSavePrompt('example.com', 'alice', onSave);
    const host = document.body.lastElementChild as HTMLElement;
    expect(host.shadowRoot).toBeTruthy();
    const yes = host.shadowRoot!.getElementById('mas-save-yes') as HTMLButtonElement;
    yes.click();
    expect(onSave).toHaveBeenCalledOnce();
    expect(document.body.contains(host)).toBe(false); // closed after save
  });

  it('removes itself without calling onSave when Tidak is clicked', () => {
    const onSave = vi.fn();
    showSavePrompt('example.com', 'alice', onSave);
    const host = document.body.lastElementChild as HTMLElement;
    (host.shadowRoot!.getElementById('mas-save-no') as HTMLButtonElement).click();
    expect(onSave).not.toHaveBeenCalled();
    expect(document.body.contains(host)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run entrypoints/content/savePrompt.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write implementation** — `entrypoints/content/savePrompt.ts`

```ts
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!),
  );
}

/** Show a small in-page banner asking to save a new credential. */
export function showSavePrompt(domain: string, username: string, onSave: () => void): void {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      .card { font-family: system-ui, sans-serif; width: 300px; background:#fff; color:#111;
        border:1px solid #e5e7eb; border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,.18); padding:14px; }
      p { margin:0 0 10px; font-size:13px; line-height:1.4; }
      b { color:#2563eb; } .u { color:#6b7280; }
      .row { display:flex; gap:8px; justify-content:flex-end; }
      button { font-size:13px; padding:6px 12px; border-radius:8px; border:1px solid #d1d5db; cursor:pointer; background:#fff; }
      #mas-save-yes { background:#2563eb; color:#fff; border-color:#2563eb; }
    </style>
    <div class="card">
      <p>Simpan login untuk <b>${escapeHtml(domain)}</b>?<br><span class="u">${escapeHtml(username)}</span></p>
      <div class="row">
        <button id="mas-save-no" type="button">Tidak</button>
        <button id="mas-save-yes" type="button">Simpan</button>
      </div>
    </div>`;
  document.body.appendChild(host);
  const close = () => host.remove();
  shadow.getElementById('mas-save-no')!.addEventListener('click', close);
  shadow.getElementById('mas-save-yes')!.addEventListener('click', () => { onSave(); close(); });
  setTimeout(close, 15000);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run entrypoints/content/savePrompt.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(content): in-page save-credential prompt"
```

---

### Task 13: `entrypoints/content/index.ts` — wire detection, messaging, fill, submit-intercept

**Files:**
- Create: `entrypoints/content/index.ts`

- [ ] **Step 1: Write the content entrypoint** — `entrypoints/content/index.ts`

```ts
import { onMessage, sendMessage } from '@/lib/messaging';
import { registrableDomain } from '@/lib/domain';
import { detectLoginForm } from './formDetector';
import { fillAndMaybeSubmit } from './filler';
import { showSavePrompt } from './savePrompt';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const domain = registrableDomain(location.href);
    if (!domain) return;

    const reportPageInfo = async () => {
      const hasLoginForm = detectLoginForm(document) !== null;
      try {
        await sendMessage('pageInfo', { domain, hasLoginForm });
      } catch {
        /* background may be asleep; ignored */
      }
    };

    reportPageInfo();

    // Re-scan on SPA DOM changes (debounced).
    let timer: ReturnType<typeof setTimeout> | undefined;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(reportPageInfo, 500);
    }).observe(document.documentElement, { childList: true, subtree: true });

    // Fill on command from the background (triggered by the popup).
    onMessage('fillCredential', ({ data }) => {
      const detected = detectLoginForm(document);
      if (detected) fillAndMaybeSubmit(detected, data.credential, data.autoSubmit);
    });

    // Detect new credentials on manual submit (capture phase, before the form navigates).
    document.addEventListener(
      'submit',
      async (e) => {
        const form = e.target;
        if (!(form instanceof HTMLFormElement)) return;
        const detected = detectLoginForm(document, form);
        if (!detected) return;
        const username = detected.username?.value.trim() ?? '';
        const password = detected.password.value;
        if (!username || !password) return;
        try {
          if (await sendMessage('checkCredentialExists', { domain, username })) return;
          showSavePrompt(domain, username, async () => {
            await sendMessage('saveCredential', { domain, username, password });
            await reportPageInfo();
          });
        } catch {
          /* ignore messaging errors */
        }
      },
      true,
    );
  },
});
```

- [ ] **Step 2: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors; content script appears in the build output.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat(content): wire detection, badge reporting, fill, and save-on-submit"
```

---

## Phase 4 — Popup

### Task 14: Popup account switcher

**Files:**
- Modify: `entrypoints/popup/main.tsx`, `entrypoints/popup/App.tsx`
- Create: `entrypoints/popup/useActiveDomain.ts`

- [ ] **Step 1: Add the TanStack Query provider** — replace `entrypoints/popup/main.tsx`

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import '@/assets/tailwind.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
```

- [ ] **Step 2: Create the active-tab hook** — `entrypoints/popup/useActiveDomain.ts`

```ts
import { useQuery } from '@tanstack/react-query';
import { registrableDomain } from '@/lib/domain';

export interface ActiveTab {
  tabId: number | undefined;
  domain: string;
}

export function useActiveTab() {
  return useQuery<ActiveTab>({
    queryKey: ['activeTab'],
    queryFn: async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      return { tabId: tab?.id, domain: tab?.url ? registrableDomain(tab.url) : '' };
    },
  });
}
```

- [ ] **Step 3: Write the popup UI** — replace `entrypoints/popup/App.tsx`

```tsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { sendMessage } from '@/lib/messaging';
import type { AccountSummary } from '@/lib/types';
import { useActiveTab } from './useActiveDomain';

function monogram(username: string): string {
  return (username.trim()[0] ?? '?').toUpperCase();
}

export default function App() {
  const [q, setQ] = useState('');
  const tab = useActiveTab();
  const domain = tab.data?.domain ?? '';

  const accountsQuery = useQuery<AccountSummary[]>({
    queryKey: ['accounts', domain],
    queryFn: () => sendMessage('getAccountsForDomain', domain),
    enabled: !!domain,
  });

  const accounts = (accountsQuery.data ?? []).filter((a) =>
    a.username.toLowerCase().includes(q.toLowerCase()),
  );

  async function pick(id: string) {
    const tabId = tab.data?.tabId;
    if (tabId == null) return;
    await sendMessage('fillAccount', { accountId: id, tabId });
    window.close();
  }

  return (
    <div className="w-[360px] max-h-[520px] flex flex-col bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <header className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <h1 className="text-sm font-semibold">Multi-Account Switcher</h1>
        <p className="text-xs text-gray-500 truncate">{domain || 'Tidak ada situs aktif'}</p>
      </header>

      {domain && (
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari akun…"
          className="m-3 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent outline-none focus:ring-2 focus:ring-blue-500"
        />
      )}

      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {!domain && <Empty text="Buka halaman login sebuah situs untuk melihat akun tersimpan." />}
        {domain && accountsQuery.isLoading && <Empty text="Memuat…" />}
        {domain && !accountsQuery.isLoading && accounts.length === 0 && (
          <Empty text={`Belum ada akun tersimpan untuk ${domain}.`} />
        )}
        <ul className="space-y-1">
          {accounts.map((a) => (
            <li key={a.id}>
              <button
                onClick={() => pick(a.id)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-blue-50 dark:hover:bg-gray-800 transition"
              >
                <span className="flex-none w-8 h-8 rounded-full bg-blue-600 text-white grid place-items-center text-sm font-semibold">
                  {monogram(a.username)}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm truncate">{a.username}</span>
                  <span className="block text-xs text-gray-500">Klik untuk login</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <footer className="px-4 py-2 border-t border-gray-200 dark:border-gray-700">
        <button
          onClick={() => browser.runtime.openOptionsPage()}
          className="text-xs text-blue-600 hover:underline"
        >
          Kelola akun &amp; pengaturan →
        </button>
      </footer>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-4 py-8 text-center text-sm text-gray-500">{text}</p>;
}
```

- [ ] **Step 4: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(popup): account switcher with search and one-click fill"
```

---

## Phase 5 — Options page

### Task 15: Options shell + TanStack Router

**Files:**
- Create: `entrypoints/options/index.html`, `entrypoints/options/main.tsx`, `entrypoints/options/routeTree.tsx`, `entrypoints/options/Shell.tsx`, `entrypoints/options/routes/akun.tsx` (placeholder), `entrypoints/options/routes/impor.tsx` (placeholder), `entrypoints/options/routes/pengaturan.tsx` (placeholder)

- [ ] **Step 1: Create `entrypoints/options/index.html`**

```html
<!doctype html>
<html lang="id">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Multi-Account Switcher — Pengaturan</title></head>
  <body><div id="root"></div><script type="module" src="./main.tsx"></script></body>
</html>
```

- [ ] **Step 2: Create placeholder route components**

`entrypoints/options/routes/akun.tsx`:
```tsx
export default function AkunPage() { return <div>Akun</div>; }
```
`entrypoints/options/routes/impor.tsx`:
```tsx
export default function ImporPage() { return <div>Impor</div>; }
```
`entrypoints/options/routes/pengaturan.tsx`:
```tsx
export default function PengaturanPage() { return <div>Pengaturan</div>; }
```

- [ ] **Step 3: Create the shell** — `entrypoints/options/Shell.tsx`

```tsx
import { Link, Outlet } from '@tanstack/react-router';

const tabs = [
  { to: '/', label: 'Akun' },
  { to: '/impor', label: 'Impor' },
  { to: '/pengaturan', label: 'Pengaturan' },
] as const;

export default function Shell() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <div className="max-w-4xl mx-auto p-6">
        <h1 className="text-xl font-semibold mb-1">Multi-Account Switcher</h1>
        <p className="text-sm text-gray-500 mb-5">Kelola akun tersimpan dan preferensi.</p>
        <nav className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-700">
          {tabs.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              activeOptions={{ exact: t.to === '/' }}
              activeProps={{ className: 'active' }}
              className="px-4 py-2 text-sm rounded-t-lg [&.active]:bg-white dark:[&.active]:bg-gray-800 [&.active]:font-semibold [&.active]:border [&.active]:border-b-0 [&.active]:border-gray-200 dark:[&.active]:border-gray-700"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <Outlet />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Create the route tree** — `entrypoints/options/routeTree.tsx`

```tsx
import { createRootRoute, createRoute } from '@tanstack/react-router';
import Shell from './Shell';
import AkunPage from './routes/akun';
import ImporPage from './routes/impor';
import PengaturanPage from './routes/pengaturan';

const rootRoute = createRootRoute({ component: Shell });
const akunRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: AkunPage });
const imporRoute = createRoute({ getParentRoute: () => rootRoute, path: '/impor', component: ImporPage });
const pengaturanRoute = createRoute({ getParentRoute: () => rootRoute, path: '/pengaturan', component: PengaturanPage });

export const routeTree = rootRoute.addChildren([akunRoute, imporRoute, pengaturanRoute]);
```

- [ ] **Step 5: Create the entry** — `entrypoints/options/main.tsx`

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider, createRouter, createHashHistory } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { routeTree } from './routeTree';
import '@/assets/tailwind.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const router = createRouter({ routeTree, history: createHashHistory() });

declare module '@tanstack/react-router' {
  interface Register { router: typeof router; }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>,
);
```

- [ ] **Step 6: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors; an options page entry is produced.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat(options): router shell with Akun/Impor/Pengaturan tabs"
```

---

### Task 16: Import route (CSV upload + preview + save)

**Files:**
- Modify: `entrypoints/options/routes/impor.tsx`

- [ ] **Step 1: Implement the import route** — replace `entrypoints/options/routes/impor.tsx`

```tsx
import { useState, type ChangeEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { parseChromeCsv } from '@/lib/csv';
import { sendMessage } from '@/lib/messaging';
import type { ImportRow } from '@/lib/types';

type Status =
  | { kind: 'idle' }
  | { kind: 'preview'; rows: ImportRow[]; fileName: string }
  | { kind: 'done'; imported: number; skipped: number }
  | { kind: 'error'; message: string };

export default function ImporPage() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseChromeCsv(text);
      const rows: ImportRow[] = parsed
        .filter((r) => r.url && r.username && r.password)
        .map((r) => ({ url: r.url, username: r.username, password: r.password }));
      if (rows.length === 0) {
        setStatus({ kind: 'error', message: 'Tidak ada baris valid pada file. Pastikan ini ekspor CSV dari Chrome.' });
        return;
      }
      setStatus({ kind: 'preview', rows, fileName: file.name });
    } catch {
      setStatus({ kind: 'error', message: 'Gagal membaca file.' });
    } finally {
      e.target.value = '';
    }
  }

  async function doImport(rows: ImportRow[]) {
    setBusy(true);
    try {
      const res = await sendMessage('importCsv', rows);
      await qc.invalidateQueries();
      setStatus({ kind: 'done', imported: res.imported, skipped: res.skipped });
    } catch {
      setStatus({ kind: 'error', message: 'Gagal mengimpor data.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 max-w-2xl">
      <h2 className="text-base font-semibold mb-2">Impor dari Chrome</h2>
      <ol className="text-sm text-gray-600 dark:text-gray-300 list-decimal ml-5 space-y-1 mb-4">
        <li>Buka <code>chrome://password-manager/passwords</code> → Setelan → Ekspor sandi.</li>
        <li>Simpan file CSV, lalu pilih di bawah ini.</li>
      </ol>

      <label className="inline-block">
        <span className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm cursor-pointer hover:bg-blue-700">Pilih file CSV…</span>
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      </label>

      {status.kind === 'preview' && (
        <div className="mt-5">
          <p className="text-sm mb-3">
            <b>{status.rows.length}</b> akun terbaca dari <i>{status.fileName}</i>.
          </p>
          <button
            disabled={busy}
            onClick={() => doImport(status.rows)}
            className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm hover:bg-green-700 disabled:opacity-50"
          >
            {busy ? 'Mengimpor…' : `Impor ${status.rows.length} akun`}
          </button>
        </div>
      )}

      {status.kind === 'done' && (
        <p className="mt-5 text-sm text-green-700 dark:text-green-400">
          Selesai — {status.imported} akun diimpor{status.skipped ? `, ${status.skipped} dilewati (duplikat/invalid)` : ''}.
        </p>
      )}
      {status.kind === 'error' && <p className="mt-5 text-sm text-red-600">{status.message}</p>}
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat(options): CSV import with preview and result toast"
```

---

### Task 17: Accounts route (TanStack Table: search/edit/delete/bulk)

**Files:**
- Modify: `entrypoints/options/routes/akun.tsx`
- Create: `entrypoints/options/EditAccountDialog.tsx`

- [ ] **Step 1: Create the edit dialog** — `entrypoints/options/EditAccountDialog.tsx`

```tsx
import { useState } from 'react';
import type { AccountSummary } from '@/lib/types';

interface Props {
  account: AccountSummary;
  onClose: () => void;
  onSave: (changes: { username?: string; password?: string }) => Promise<void>;
}

export default function EditAccountDialog({ account, onClose, onSave }: Props) {
  const [username, setUsername] = useState(account.username);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    await onSave({
      username: username !== account.username ? username : undefined,
      password: password ? password : undefined,
    });
    setBusy(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-xl p-5 w-[360px]" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-semibold mb-3">Edit akun — {account.domain}</h3>
        <label className="block text-xs mb-1">Username</label>
        <input value={username} onChange={(e) => setUsername(e.target.value)}
          className="w-full mb-3 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent" />
        <label className="block text-xs mb-1">Password baru (kosongkan jika tak diubah)</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full mb-4 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent" />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600">Batal</button>
          <button disabled={busy} onClick={submit} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">Simpan</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement the accounts table** — replace `entrypoints/options/routes/akun.tsx`

```tsx
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useReactTable, getCoreRowModel, getFilteredRowModel, flexRender,
  createColumnHelper, type RowSelectionState,
} from '@tanstack/react-table';
import { sendMessage } from '@/lib/messaging';
import type { AccountSummary } from '@/lib/types';
import EditAccountDialog from '../EditAccountDialog';

const col = createColumnHelper<AccountSummary>();

export default function AkunPage() {
  const qc = useQueryClient();
  const [globalFilter, setGlobalFilter] = useState('');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [editing, setEditing] = useState<AccountSummary | null>(null);

  const accountsQuery = useQuery<AccountSummary[]>({
    queryKey: ['allAccounts'],
    queryFn: () => sendMessage('getAllAccounts'),
  });
  const data = accountsQuery.data ?? [];

  async function remove(ids: string[]) {
    if (ids.length === 0) return;
    if (!confirm(`Hapus ${ids.length} akun?`)) return;
    await sendMessage('deleteAccounts', ids);
    setRowSelection({});
    await qc.invalidateQueries();
  }

  const columns = useMemo(
    () => [
      col.display({
        id: 'select',
        header: ({ table }) => (
          <input type="checkbox" checked={table.getIsAllRowsSelected()} onChange={table.getToggleAllRowsSelectedHandler()} />
        ),
        cell: ({ row }) => (
          <input type="checkbox" checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
        ),
      }),
      col.accessor('domain', { header: 'Domain' }),
      col.accessor('username', { header: 'Username' }),
      col.accessor('updatedAt', {
        header: 'Diperbarui',
        cell: (c) => new Date(c.getValue()).toLocaleDateString('id-ID'),
      }),
      col.display({
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex gap-2 justify-end">
            <button onClick={() => setEditing(row.original)} className="text-xs text-blue-600 hover:underline">Edit</button>
            <button onClick={() => remove([row.original.id])} className="text-xs text-red-600 hover:underline">Hapus</button>
          </div>
        ),
      }),
    ],
    [],
  );

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter, rowSelection },
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  return (
    <section>
      <div className="flex items-center gap-3 mb-3">
        <input
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="Cari domain atau username…"
          className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
        />
        <button
          disabled={selectedIds.length === 0}
          onClick={() => remove(selectedIds)}
          className="px-3 py-2 text-sm rounded-lg bg-red-600 text-white disabled:opacity-40"
        >
          Hapus terpilih ({selectedIds.length})
        </button>
      </div>

      {data.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">Belum ada akun. Impor dari tab “Impor”.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 dark:bg-gray-800 text-left">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th key={h.id} className="px-3 py-2 font-medium">
                      {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100 dark:border-gray-700">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <EditAccountDialog
          account={editing}
          onClose={() => setEditing(null)}
          onSave={async (changes) => {
            if (changes.username != null || changes.password != null) {
              await sendMessage('updateAccount', { id: editing.id, ...changes });
              await qc.invalidateQueries();
            }
          }}
        />
      )}
    </section>
  );
}
```

- [ ] **Step 3: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat(options): accounts table with search, edit, delete, and bulk-delete"
```

---

### Task 18: Settings route (auto-submit, theme)

**Files:**
- Modify: `entrypoints/options/routes/pengaturan.tsx`
- Create: `lib/theme.ts`
- Modify: `entrypoints/options/main.tsx`, `entrypoints/popup/main.tsx` (apply theme on load)

- [ ] **Step 1: Create the theme helper** — `lib/theme.ts`

```ts
import type { Theme } from './types';
import { settingsItem } from './storage';

/** Apply a theme by toggling the `dark` class on <html>. */
export function applyTheme(theme: Theme): void {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
}

/** Read the saved theme and apply it. Call once on page load. */
export async function initTheme(): Promise<void> {
  const { theme } = await settingsItem.getValue();
  applyTheme(theme);
}
```

- [ ] **Step 2: Enable Tailwind's class-based dark mode** — append to `assets/tailwind.css`

```css
@custom-variant dark (&:where(.dark, .dark *));
```

- [ ] **Step 3: Apply theme on popup load** — add to `entrypoints/popup/main.tsx` (after imports, before render)

```tsx
import { initTheme } from '@/lib/theme';
initTheme();
```

- [ ] **Step 4: Apply theme on options load** — add to `entrypoints/options/main.tsx` (after imports, before render)

```tsx
import { initTheme } from '@/lib/theme';
initTheme();
```

- [ ] **Step 5: Implement the settings route** — replace `entrypoints/options/routes/pengaturan.tsx`

```tsx
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { sendMessage } from '@/lib/messaging';
import type { Settings, Theme } from '@/lib/types';
import { applyTheme } from '@/lib/theme';

export default function PengaturanPage() {
  const qc = useQueryClient();
  const settingsQuery = useQuery<Settings>({ queryKey: ['settings'], queryFn: () => sendMessage('getSettings') });
  const s = settingsQuery.data;

  async function patch(changes: Partial<Settings>) {
    const next = await sendMessage('setSettings', changes);
    if (changes.theme) applyTheme(next.theme);
    qc.setQueryData(['settings'], next);
  }

  if (!s) return <p className="text-sm text-gray-500">Memuat…</p>;

  return (
    <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 max-w-2xl space-y-6">
      <Row title="Login otomatis (auto-submit)" desc="Langsung submit form setelah memilih akun dari popup.">
        <label className="inline-flex items-center cursor-pointer">
          <input type="checkbox" className="sr-only peer" checked={s.autoSubmit}
            onChange={(e) => patch({ autoSubmit: e.target.checked })} />
          <span className="w-11 h-6 bg-gray-300 peer-checked:bg-blue-600 rounded-full relative transition after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:bg-white after:rounded-full after:transition peer-checked:after:translate-x-5" />
        </label>
      </Row>

      <Row title="Tema" desc="Tampilan terang, gelap, atau ikuti sistem.">
        <select value={s.theme} onChange={(e) => patch({ theme: e.target.value as Theme })}
          className="px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent">
          <option value="system">Sistem</option>
          <option value="light">Terang</option>
          <option value="dark">Gelap</option>
        </select>
      </Row>

      <Row title="Sinkronisasi antar perangkat" desc="Tersedia pada versi berikutnya.">
        <span className="text-xs px-2 py-1 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-500">Segera hadir</span>
      </Row>
    </section>
  );
}

function Row({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-gray-500">{desc}</p>
      </div>
      {children}
    </div>
  );
}
```

- [ ] **Step 6: Typecheck + build**

Run: `npm run compile && npm run build`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat(options): settings for auto-submit and theme, with dark mode"
```

---

## Phase 6 — Integration, docs, verification

### Task 19: README + manual smoke-test checklist

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write `README.md`**

```markdown
# Multi-Account Switcher

Ekstensi peramban (Manifest V3) untuk berpindah antar akun tersimpan di sebuah
situs dengan satu klik — isi otomatis **dan** submit. Dibangun dengan WXT +
React + TanStack. Password dienkripsi (AES-GCM) di perangkat.

## Pengembangan

```bash
npm install
npm run dev            # Chrome (load otomatis)
npm run dev:firefox    # Firefox
npm test               # unit test (vitest)
```

## Build

```bash
npm run build          # → .output/chrome-mv3
npm run build:firefox  # → .output/firefox-mv3
npm run zip            # paket untuk diunggah ke store
```

## Memuat manual (Chrome/Brave)

1. `npm run build`
2. Buka `chrome://extensions`, aktifkan **Developer mode**.
3. **Load unpacked** → pilih folder `.output/chrome-mv3`.

## Fitur (v1)

- Impor CSV ekspor Chrome (Pengaturan → Impor).
- Badge angka jumlah akun untuk domain aktif.
- Klik akun di popup → isi form + auto-submit.
- Deteksi kredensial baru saat login manual → tawaran simpan.
- Kelola akun (cari, edit, hapus, hapus massal).
- Tema terang/gelap/sistem.

Sinkronisasi antar perangkat direncanakan untuk v2 (lihat
`docs/superpowers/specs`).
```

- [ ] **Step 2: Commit**

```bash
git add -A && git commit -m "docs: project README with dev/build/load instructions"
```

- [ ] **Step 3: Manual smoke test (record results)**

Run: `npm run dev` (loads Chrome). Then verify, in order:
1. Open the options page → **Impor** → import a small Chrome CSV → see "X akun diimpor."
2. Open a login page for an imported domain → the toolbar icon shows a **count badge**.
3. Click the icon → popup lists the account(s) → click one → fields fill and the form submits.
4. Log out → click the icon → pick a different account → logs in as that account.
5. Log in manually with a brand-new credential → submit → the **"Simpan login…"** banner appears → Simpan → re-opening the popup shows the new account.
6. Options → **Akun**: search, edit (change password), delete, bulk-delete all reflect immediately.
7. Options → **Pengaturan**: toggle auto-submit off → picking an account now fills but does **not** submit. Switch theme → UI updates.

Expected: all 7 pass. Note any failures for follow-up.

---

### Task 20: Cross-browser build verification

- [ ] **Step 1: Full test suite**

Run: `npm test`
Expected: all unit tests pass.

- [ ] **Step 2: Typecheck**

Run: `npm run compile`
Expected: no errors.

- [ ] **Step 3: Chromium build**

Run: `npm run build`
Expected: `.output/chrome-mv3/` produced, no errors.

- [ ] **Step 4: Firefox build (verify cross-browser readiness)**

Run: `npm run build:firefox`
Expected: `.output/firefox-mv3/` produced, no errors. (Note any Firefox-specific warnings for v2 follow-up; Firefox testing itself is a later step.)

- [ ] **Step 5: Final commit**

```bash
git add -A && git commit -m "chore: verify Chromium + Firefox builds and full test suite"
```

---

## Self-review notes (filled during planning)

- **Spec coverage:** Import (T16/T6), encrypted local storage (T4/T5/T7/T8), badge + account switcher (T9/T14), autofill + auto-submit (T11/T13/T14), new-credential detect+save (T12/T13/T9), search (T14/T17), manage/edit/delete (T17), settings incl. auto-submit + theme (T18), Indonesian UI (all UI tasks), cross-browser (T1/T20). Sync explicitly deferred to v2 (spec §12).
- **Type consistency:** `AccountSummary`, `Account`, `Credential`, `ImportRow`, `Settings` defined in T2 and used unchanged across vault/messaging/UI. Message names in `ProtocolMap` (T2) match `onMessage` handlers (T9) and `sendMessage` callers (T13/T14/T16/T17/T18).
- **No placeholders:** every code step contains complete code. Placeholder route components in T15 are intentionally replaced in T16–T18.
```
