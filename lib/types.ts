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
