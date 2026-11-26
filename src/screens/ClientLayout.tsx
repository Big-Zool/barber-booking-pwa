import { Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, CalendarPlus, House, User } from 'lucide-react';
import { useI18n } from '../i18n';
import { Atmosphere } from '../ui/Atmosphere';
import { TopBar } from '../ui/TopBar';
import { TabBar } from '../ui/TabBar';
import { LangSwitch } from '../ui/LangSwitch';
import { PublicGate } from './PublicGate';
import s from './ClientLayout.module.css';

const FULL = new Set(['/login', '/confirmed', '/reset']);

export default function ClientLayout() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  return (
    <div className={s.shell}>
      {isHome ? (
        <Atmosphere intensity="full" placement="hero" />
      ) : (
        <Atmosphere intensity={FULL.has(pathname) ? 'full' : 'dim'} />
      )}
      <TopBar homeLabel={t.nav.homeLink} right={<LangSwitch />} />
      <main id="main" className={s.main}>
        <PublicGate>
          <Outlet />
        </PublicGate>
      </main>
      <TabBar
        label={t.nav.mainLabel}
        items={[
          { to: '/', label: t.nav.home, icon: <House />, end: true },
          { to: '/book', label: t.nav.book, icon: <CalendarPlus /> },
          { to: '/bookings', label: t.nav.bookings, icon: <CalendarDays /> },
          { to: '/profile', label: t.nav.profile, icon: <User /> },
        ]}
      />
    </div>
  );
}
