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
    try {
      await onSave({
        username: username !== account.username ? username : undefined,
        password: password ? password : undefined,
      });
      onClose();
    } finally {
      setBusy(false);
    }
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
