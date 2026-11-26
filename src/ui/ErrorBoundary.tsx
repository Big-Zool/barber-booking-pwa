import { Component, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { useI18n } from '../i18n';
import { Button } from './Button';
import { EmptyState } from './Feedback';

function Fallback() {
  const { t } = useI18n();
  return (
    <div style={{ maxWidth: 460, margin: '0 auto', padding: '96px 16px' }}>
      <EmptyState
        icon={<RotateCcw />}
        title={t.common.crash}
        action={
          <Button size="sm" onClick={() => window.location.reload()}>
            {t.common.reload}
          </Button>
        }
      />
    </div>
  );
}

/** Catches render errors (including a lazy chunk that vanished after a deploy) instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}

const RELOAD_FLAG = 'amb.chunk-reload';

/**
 * After a deploy, an open tab may ask for a chunk that no longer exists. Reload once to
 * pick up the new build; the flag stops a reload loop if the failure is something else.
 */
export function installChunkReload() {
  window.addEventListener('vite:preloadError', (e) => {
    try {
      if (sessionStorage.getItem(RELOAD_FLAG)) return;
      sessionStorage.setItem(RELOAD_FLAG, '1');
    } catch {
      return;
    }
    e.preventDefault();
    window.location.reload();
  });
  window.addEventListener('load', () => {
    window.setTimeout(() => {
      try {
        sessionStorage.removeItem(RELOAD_FLAG);
      } catch {
        /* ignore */
      }
    }, 10_000);
  });
}
