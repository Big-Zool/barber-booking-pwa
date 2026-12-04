import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { CalendarClock, ExternalLink, Scissors, Settings as SettingsIcon, Users } from 'lucide-react';
import { useI18n } from '../i18n';
import { Atmosphere } from '../ui/Atmosphere';
import { TopBar } from '../ui/TopBar';
import { TabBar } from '../ui/TabBar';
import { LangSwitch } from '../ui/LangSwitch';
import Agenda from './Agenda';
import Clients from './Clients';
import Services from './Services';
import Settings from './Settings';
import { PublicGate } from '../screens/PublicGate';
import { ownerLanding } from '../lib/ownerLanding';
import s from './Admin.module.css';

/** Owner dashboard. Lazy-loaded; only reachable through the owner gate in App. */
export default function AdminApp() {
  const { t } = useI18n();
  useEffect(() => {
    ownerLanding.done = true;
  }, []);
  return (
    <div className={s.shell}>
      <Atmosphere intensity="dim" />
      <TopBar wide homeLabel={t.nav.homeLink} right={<LangSwitch />} />
      <main id="main" className={s.main}>
        <PublicGate>
        <Routes>
          <Route index element={<Agenda />} />
          <Route path="clients" element={<Clients />} />
          <Route path="services" element={<Services />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Agenda />} />
        </Routes>
        </PublicGate>
      </main>
      <TabBar
        label={t.nav.adminLabel}
        items={[
          { to: '/admin', label: t.nav.agenda, icon: <CalendarClock />, end: true },
          { to: '/admin/clients', label: t.nav.clients, icon: <Users /> },
          { to: '/admin/services', label: t.nav.services, icon: <Scissors /> },
          { to: '/admin/settings', label: t.nav.settings, icon: <SettingsIcon /> },
          { to: '/', label: t.nav.viewSite, icon: <ExternalLink />, end: true },
        ]}
      />
    </div>
  );
}
