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
