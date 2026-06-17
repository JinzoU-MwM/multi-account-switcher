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
