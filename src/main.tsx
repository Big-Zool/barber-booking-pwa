import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/motion.css';
import { ToastProvider } from './ui/Toast';
import { Atmosphere, Grain } from './ui/Atmosphere';
import { I18nProvider } from './i18n';

const Kit = lazy(() => import('./screens/Kit'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
      <ToastProvider>
        <Grain />
        <Atmosphere />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/kit" element={<Kit />} />
            <Route path="*" element={<Kit />} />
          </Routes>
        </Suspense>
      </ToastProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);
