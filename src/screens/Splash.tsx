import { Atmosphere } from '../ui/Atmosphere';
import { LogoMark } from '../ui/Logo';
import { useI18n } from '../i18n';
import s from './Splash.module.css';

/** Shown while the data adapter loads. Never a blank screen. */
export function Splash() {
  const { t } = useI18n();
  return (
    <div className={s.splash} role="status" aria-label={t.common.loading}>
      <Atmosphere intensity="dim" />
      <LogoMark size={56} className={s.mark} />
      <span className={s.bar} aria-hidden />
    </div>
  );
}
