import { NavLink, Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { UserGroupIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/ui/Icon';
import { AccountPanel } from '@/features/auth/components/AccountPanel';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
    isActive ? 'bg-lagon-600 text-white' : 'text-ocean-200 hover:bg-ocean-900 hover:text-white'
  }`;

export function CaptainLayout() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="bg-ocean-950 flex shrink-0 flex-col p-4 md:sticky md:top-0 md:h-screen md:w-56">
        <p className="font-display mb-6 text-lg font-semibold text-white">FenuaSmash</p>
        <nav className="flex-1 space-y-1">
          <NavLink to="/captain" className={linkClass}>
            <Icon icon={UserGroupIcon} size={18} />
            {t('captain.nav')}
          </NavLink>
        </nav>
        <AccountPanel />
      </aside>
      <main className="bg-sable-50 flex-1 p-4 md:p-6">
        <Outlet />
      </main>
    </div>
  );
}
