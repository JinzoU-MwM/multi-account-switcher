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
          <Empty
            text={
              q
                ? `Tidak ada akun yang cocok dengan "${q}".`
                : `Belum ada akun tersimpan untuk ${domain}.`
            }
          />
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
