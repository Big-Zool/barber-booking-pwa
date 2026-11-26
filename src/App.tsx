import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useI18n } from './i18n';
import { DataProvider, useData } from './data/context';
import { ToastProvider } from './ui/Toast';
import { Grain } from './ui/Atmosphere';
import { Splash } from './screens/Splash';
import ClientLayout from './screens/ClientLayout';
import Home from './screens/Home';
import Book from './screens/Book';
import Confirmed from './screens/Confirmed';
import MyBookings from './screens/MyBookings';
import Profile from './screens/Profile';
import Login from './screens/Login';
import Reset from './screens/Reset';
import { ErrorBoundary } from './ui/ErrorBoundary';
import NotFound from './screens/NotFound';

const Kit = lazy(() => import('./screens/Kit'));
const AdminApp = lazy(() => import('./admin/AdminApp'));

/** Owner only; everyone else is sent home (or to sign in). */
function OwnerGate() {
  const { user } = useData();
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (user.role !== 'owner') return <Navigate to="/" replace />;
  return (
    <Suspense fallback={<Splash />}>
      <AdminApp />
    </Suspense>
  );
}

export default function App() {
  const { t } = useI18n();
  return (
    <>
      <a href="#main" className="skip-link">
        {t.common.skip}
      </a>
      <Grain />
      <ErrorBoundary>
      <DataProvider splash={<Splash />}>
        <ToastProvider>
          <Routes>
            <Route element={<ClientLayout />}>
              <Route index element={<Home />} />
              <Route path="book" element={<Book />} />
              <Route path="confirmed" element={<Confirmed />} />
              <Route path="bookings" element={<MyBookings />} />
              <Route path="profile" element={<Profile />} />
              <Route path="login" element={<Login />} />
              <Route path="reset" element={<Reset />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="admin/*" element={<OwnerGate />} />
            <Route
              path="kit"
              element={
                <Suspense fallback={<Splash />}>
                  <Kit />
                </Suspense>
              }
            />
          </Routes>
        </ToastProvider>
      </DataProvider>
      </ErrorBoundary>
    </>
  );
}
