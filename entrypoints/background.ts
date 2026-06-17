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
