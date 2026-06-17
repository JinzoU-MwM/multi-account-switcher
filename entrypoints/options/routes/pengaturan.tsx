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
    if (changes.theme != null) applyTheme(next.theme);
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
