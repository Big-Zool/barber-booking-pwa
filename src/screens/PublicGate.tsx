import type { ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { useI18n } from '../i18n';
import { useData } from '../data/context';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/Feedback';

/** If the studio details (settings, hours, services) failed to load, offer a retry instead of endless skeletons. */
export function PublicGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { pub, pubError, reloadPublic } = useData();
  if (!pub && pubError) {
    return (
      <EmptyState
        icon={<WifiOff />}
        title={t.common.loadError}
        action={
          <Button size="sm" onClick={() => void reloadPublic(true)}>
            {t.common.retry}
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
}
