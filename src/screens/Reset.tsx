import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useData } from '../data/context';
import { errorCode } from '../data/types';
import { Card } from '../ui/Card';
import { Input } from '../ui/Field';
import { Button, ButtonLink } from '../ui/Button';
import { LogoMark } from '../ui/Logo';
import { useToast } from '../ui/Toast';
import { useVTNavigate } from '../ui/VTLink';
import s from './Login.module.css';

/**
 * Password reset. Signed out: ask for the email and send a link. Signed in (which is how a
 * reset link lands here): choose the new password.
 */
export default function Reset() {
  const { t } = useI18n();
  const { api, user } = useData();
  const toast = useToast();
  const go = useVTNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [current, setCurrent] = useState('');
  // only a session that came from a reset link may skip the current password
  const needsCurrent = !!user && !api.inPasswordRecovery();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const message = (e: unknown) => (t.auth.errors as Record<string, string>)[errorCode(e)] ?? t.common.error;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (user) {
        await api.updatePassword(password, needsCurrent ? current : undefined);
        toast.show(t.auth.passwordSaved);
        go('/profile', { replace: true });
      } else {
        await api.requestPasswordReset(email);
        setSent(true);
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.page}>
      <div className={s.head}>
        <LogoMark size={48} />
        <h1 className="t-heading">{user ? t.auth.newPasswordTitle : t.auth.resetTitle}</h1>
        {!user && <p className="t-body t-ash">{t.auth.resetLead}</p>}
      </div>
      <Card large className={s.card}>
        {sent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p className="t-body" role="status">
              {t.auth.resetSent}
            </p>
            <ButtonLink to="/login" variant="ghost" block>
              {t.auth.backToSignIn}
            </ButtonLink>
          </div>
        ) : (
          <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {needsCurrent && (
              <Input
                label={t.auth.currentPassword}
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            )}
            {user ? (
              <Input
                label={t.auth.newPassword}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                hint={t.auth.passwordHint}
                error={error ?? undefined}
                required
              />
            ) : (
              <Input
                label={t.auth.email}
                type="email"
                autoComplete="email"
                inputMode="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error ?? undefined}
                required
              />
            )}
            <Button type="submit" block loading={busy}>
              {user ? t.auth.setPassword : t.auth.resetSend}
            </Button>
            {!user && (
              <ButtonLink to="/login" variant="quiet" block>
                {t.auth.backToSignIn}
              </ButtonLink>
            )}
          </form>
        )}
      </Card>
    </div>
  );
}
