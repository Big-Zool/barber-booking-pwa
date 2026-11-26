import { Compass } from 'lucide-react';
import { useI18n } from '../i18n';
import { EmptyState } from '../ui/Feedback';
import { ButtonLink } from '../ui/Button';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <EmptyState
      icon={<Compass />}
      title={t.common.notFound}
      action={
        <ButtonLink to="/" size="sm">
          {t.common.goHome}
        </ButtonLink>
      }
    />
  );
}
