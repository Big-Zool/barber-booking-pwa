import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/motion.css';
import { I18nProvider } from './i18n';
import App from './App';
import { installChunkReload } from './ui/ErrorBoundary';

// a tab left open across a deploy reloads once instead of failing on a missing chunk
installChunkReload();

// offline worker: app shell and fonts cached, data from the network first
if ('serviceWorker' in navigator && import.meta.env.PROD) registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <App />
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);
