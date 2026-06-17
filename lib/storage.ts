import { storage } from '#imports';
import type { Account, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';

export const accountsItem = storage.defineItem<Account[]>('local:accounts', {
  fallback: [],
});

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
});
