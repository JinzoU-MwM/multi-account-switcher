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
