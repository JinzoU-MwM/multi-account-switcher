import { Link, Outlet } from '@tanstack/react-router';

const tabs = [
  { to: '/', label: 'Akun' },
  { to: '/impor', label: 'Impor' },
  { to: '/pengaturan', label: 'Pengaturan' },
] as const;

export default function Shell() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <div className="max-w-4xl mx-auto p-6">
        <h1 className="text-xl font-semibold mb-1">Multi-Account Switcher</h1>
        <p className="text-sm text-gray-500 mb-5">Kelola akun tersimpan dan preferensi.</p>
        <nav className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-700">
          {tabs.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              activeOptions={{ exact: t.to === '/' }}
              activeProps={{ className: 'active' }}
              className="px-4 py-2 text-sm rounded-t-lg [&.active]:bg-white dark:[&.active]:bg-gray-800 [&.active]:font-semibold [&.active]:border [&.active]:border-b-0 [&.active]:border-gray-200 dark:[&.active]:border-gray-700"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <Outlet />
      </div>
    </div>
  );
}
