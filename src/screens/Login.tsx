import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { Card } from '../ui/Card';
import { LogoMark } from '../ui/Logo';
import { useVTNavigate } from '../ui/VTLink';
import { AuthForm } from './AuthForm';
import { safeNext } from '../lib/nav';
import s from './Login.module.css';

export default function Login() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const go = useVTNavigate();
  const [mode, setMode] = useState<'signin' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const next = params.get('next');
  const next_ = safeNext(next);

  return (
    <div className={s.page}>
      <div className={s.head}>
        <LogoMark size={48} className="enter-logo" />
        <h1 className="t-heading enter" style={{ ['--i' as string]: 0 }}>
          {mode === 'signin' ? t.auth.signInTitle : t.auth.signUpTitle}
        </h1>
        <p className="t-body t-ash enter" style={{ ['--i' as string]: 1 }}>
          {mode === 'signin' ? t.auth.signInLead : t.auth.signUpLead}
        </p>
      </div>
      <Card large className={`${s.card} enter`} style={{ ['--i' as string]: 2 }}>
        <AuthForm
          initialMode={mode}
          onModeChange={setMode}
          onDone={(u) =>
            go(u.role === 'owner' ? (next_?.startsWith('/admin') ? next_ : '/admin') : (next_ ?? '/bookings'), { replace: true })
          }
        />
      </Card>
    </div>
  );
}
