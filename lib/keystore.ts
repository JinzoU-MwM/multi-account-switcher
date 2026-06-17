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
