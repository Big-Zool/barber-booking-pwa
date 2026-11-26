import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useData } from '../data/context';
import { validateSignUp } from '../data/rules';
import { errorCode, type ErrorCode, type SessionUser } from '../data/types';
import { Input } from '../ui/Field';
import { Button, ButtonLink } from '../ui/Button';
import { Turnstile, TURNSTILE_SITE_KEY } from '../ui/Turnstile';
import s from './AuthForm.module.css';

type Field = 'name' | 'phone' | 'email' | 'password' | 'form';
const FIELD_OF: Partial<Record<ErrorCode, Field>> = {
  missing_name: 'name',
  missing_phone: 'phone',
  invalid_email: 'email',
  email_taken: 'email',
  weak_password: 'password',
  wrong_password: 'password',
};

/** Sign in / sign up with inline errors. Used on /login and inside the booking flow. */
export function AuthForm({
  initialMode = 'signup',
  onDone,
  onModeChange,
}: {
  initialMode?: 'signin' | 'signup';
  onDone?: (u: SessionUser) => void;
  onModeChange?: (m: 'signin' | 'signup') => void;
}) {
  const { t, lang } = useI18n();
  const { api } = useData();
  const [mode, setMode] = useState(initialMode);
  const [v, setV] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState('');
  // the human check only exists on the real backend, and only when a site key is configured
  const needsCaptcha = mode === 'signup' && api.mode === 'supabase' && !!TURNSTILE_SITE_KEY;

  const message = (c: ErrorCode) => (t.auth.errors as Record<string, string>)[c] ?? t.common.error;
  const fail = (c: ErrorCode) => setErrors({ [FIELD_OF[c] ?? 'form']: message(c) });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    if (Object.keys(errors).length) setErrors({});
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    try {
      if (mode === 'signup') validateSignUp(v);
    } catch (err) {
      return fail(errorCode(err));
    }
    if (needsCaptcha && !captcha) return fail('captcha_failed');
    setBusy(true);
    try {
      const u = mode === 'signup' ? await api.signUp({ ...v, captcha_token: captcha || undefined }) : await api.signIn(v.email, v.password);
      onDone?.(u);
    } catch (err) {
      fail(errorCode(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate>
      {mode === 'signup' && (
        <>
          <Input label={t.auth.name} autoComplete="name" value={v.full_name} onChange={set('full_name')} error={errors.name} required />
          <Input label={t.auth.phone} type="tel" autoComplete="tel" inputMode="tel" dir="ltr" value={v.phone} onChange={set('phone')} error={errors.phone} required />
        </>
      )}
      <Input label={t.auth.email} type="email" autoComplete="email" inputMode="email" dir="ltr" value={v.email} onChange={set('email')} error={errors.email} required />
      <Input
        label={t.auth.password}
        type="password"
        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        value={v.password}
        onChange={set('password')}
        hint={mode === 'signup' ? t.auth.passwordHint : undefined}
        error={errors.password}
        required
      />
      {needsCaptcha && <Turnstile onToken={setCaptcha} lang={lang} />}
      {errors.form && (
        <p className={s.formError} role="alert">
          {errors.form}
        </p>
      )}
      <Button type="submit" block loading={busy}>
        {mode === 'signup' ? t.auth.signUp : t.auth.signIn}
      </Button>
      {mode === 'signin' && (
        <ButtonLink to="/reset" variant="quiet" block>
          {t.auth.forgot}
        </ButtonLink>
      )}
      <Button
        variant="quiet"
        block
        onClick={() => {
          const m = mode === 'signup' ? 'signin' : 'signup';
          setMode(m);
          onModeChange?.(m);
          setErrors({});
        }}
      >
        {mode === 'signup' ? t.auth.toSignIn : t.auth.toSignUp}
      </Button>
      {api.mode === 'mock' && <p className={s.demo}>{t.auth.demo}</p>}
    </form>
  );
}
