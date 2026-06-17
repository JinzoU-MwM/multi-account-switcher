import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useReactTable, getCoreRowModel, getFilteredRowModel, flexRender,
  createColumnHelper, type RowSelectionState,
} from '@tanstack/react-table';
import { sendMessage } from '@/lib/messaging';
import type { AccountSummary } from '@/lib/types';
import EditAccountDialog from '../EditAccountDialog';

const col = createColumnHelper<AccountSummary>();

export default function AkunPage() {
  const qc = useQueryClient();
  const [globalFilter, setGlobalFilter] = useState('');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [editing, setEditing] = useState<AccountSummary | null>(null);

  const accountsQuery = useQuery<AccountSummary[]>({
    queryKey: ['allAccounts'],
    queryFn: () => sendMessage('getAllAccounts'),
  });
  const data = accountsQuery.data ?? [];

  const remove = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      if (!confirm(`Hapus ${ids.length} akun?`)) return;
      await sendMessage('deleteAccounts', ids);
      setRowSelection({});
      await qc.invalidateQueries();
    },
    [qc],
  );

  const columns = useMemo(
    () => [
      col.display({
        id: 'select',
        header: ({ table }) => (
          <input type="checkbox" checked={table.getIsAllRowsSelected()} onChange={table.getToggleAllRowsSelectedHandler()} />
        ),
        cell: ({ row }) => (
          <input type="checkbox" checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
        ),
      }),
      col.accessor('domain', { header: 'Domain' }),
      col.accessor('username', { header: 'Username' }),
      col.accessor('updatedAt', {
        header: 'Diperbarui',
        cell: (c) => new Date(c.getValue()).toLocaleDateString('id-ID'),
      }),
      col.display({
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex gap-2 justify-end">
            <button onClick={() => setEditing(row.original)} className="text-xs text-blue-600 hover:underline">Edit</button>
            <button onClick={() => remove([row.original.id])} className="text-xs text-red-600 hover:underline">Hapus</button>
          </div>
        ),
      }),
    ],
    [remove, setEditing],
  );

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter, rowSelection },
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  return (
    <section>
      <div className="flex items-center gap-3 mb-3">
        <input
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="Cari domain atau username…"
          className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
        />
        <button
          disabled={selectedIds.length === 0}
          onClick={() => remove(selectedIds)}
          className="px-3 py-2 text-sm rounded-lg bg-red-600 text-white disabled:opacity-40"
        >
          Hapus terpilih ({selectedIds.length})
        </button>
      </div>

      {data.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">Belum ada akun. Impor dari tab "Impor".</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 dark:bg-gray-800 text-left">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th key={h.id} className="px-3 py-2 font-medium">
                      {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100 dark:border-gray-700">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <EditAccountDialog
          account={editing}
          onClose={() => setEditing(null)}
          onSave={async (changes) => {
            if (changes.username != null || changes.password != null) {
              await sendMessage('updateAccount', { id: editing.id, ...changes });
              await qc.invalidateQueries();
            }
          }}
        />
      )}
    </section>
  );
}
