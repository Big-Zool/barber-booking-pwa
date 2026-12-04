import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadApi, type DataApi } from './index';
import type { Hours, Service, SessionUser, Settings } from './types';
import { clearBookingStorage } from '../screens/book/draft';

type Public = { settings: Settings; hours: Hours[]; services: Service[] };

type Ctx = {
  api: DataApi;
  user: SessionUser | null;
  /** settings, hours and active services, loaded once and shared by every screen */
  pub: Public | null;
  /** true when the last load of settings/hours/services failed */
  pubError: boolean;
  /** `manual` = the user pressed Retry: if the app's own code failed to load, reload the page. */
  reloadPublic: (manual?: boolean) => Promise<void>;
  setUser: (u: SessionUser | null) => void;
};

const DataCtx = createContext<Ctx | null>(null);

export function DataProvider({ children, splash }: { children: ReactNode; splash: ReactNode }) {
  const [api, setApi] = useState<DataApi | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [pub, setPub] = useState<Public | null>(null);
  const [pubError, setPubError] = useState(false);
  const [ready, setReady] = useState(false);

  const reloadPublic = useCallback(async (manual = false) => {
    setPubError(false);
    try {
      let a;
      try {
        a = await loadApi();
      } catch (e) {
        // the app's code is out of date (removed by a deploy): only a fresh page load fixes it
        if (manual) window.location.reload();
        throw e;
      }
      const [settings, hours, services] = await Promise.all([a.getSettings(), a.getHours(), a.listServices()]);
      setPub({ settings, hours, services });
    } catch {
      // screens show a retry (PublicGate) instead of loading forever
      setPubError(true);
    }
  }, []);

  useEffect(() => {
    let off: (() => void) | undefined;
    let alive = true;
    loadApi().then(async (a) => {
      const u = await a.getSession();
      if (!alive) return;
      setApi(a);
      setUser(u);
      setReady(true);
      off = a.onAuthChange((nu) => {
        // a booking draft may carry an address: never hand it to the next person on this device
        if (!nu) clearBookingStorage();
        setUser(nu);
      });
      void reloadPublic();
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [reloadPublic]);

  const value = useMemo(() => (api ? { api, user, pub, pubError, reloadPublic, setUser } : null), [api, user, pub, pubError, reloadPublic]);
  if (!ready || !value) return <>{splash}</>;
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function useData(): Ctx {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData outside DataProvider');
  return c;
}
