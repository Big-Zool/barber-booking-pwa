import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Gift, LayoutDashboard, LogOut, Share, SquarePlus, Smartphone, User } from 'lucide-react';
import { useI18n, fill, LANGS } from '../i18n';
import { NATIVE } from '../i18n/types';
import { useData } from '../data/context';
import { errorCode } from '../data/types';
import { useAsync } from '../lib/useAsync';
import { isIOS, useInstallPrompt } from '../lib/install';
import { Card } from '../ui/Card';
import { Button, ButtonLink } from '../ui/Button';
import { Input } from '../ui/Field';
import { Row } from '../ui/Row';
import { Kbd } from '../ui/Badge';
import { EmptyState, Skeleton } from '../ui/Feedback';
import { Stamps } from '../ui/Stamps';
import { useToast } from '../ui/Toast';
import { useVTNavigate } from '../ui/VTLink';
import { toAvatar } from '../lib/image';
import s from './Profile.module.css';

export default function Profile() {
  const { t, p } = useI18n();
  const { api, user } = useData();
  const go = useVTNavigate();
  const loyalty = useAsync(() => (user ? api.loyalty() : Promise.resolve(null)), [user?.id]);

  return (
    <div className={s.page}>
      <h1 className="t-heading">{t.profile.title}</h1>

      {user ? (
        <>
          <AvatarCard />
          {user.role !== 'owner' && (
          <Card large className={s.loyalty}>
            <div className={s.row}>
              <h2 className="t-sub">{t.loyalty.title}</h2>
              {loyalty.data && (
                <Kbd dir="ltr">
                  {loyalty.data.stamps} / {loyalty.data.target}
                </Kbd>
              )}
            </div>
            {loyalty.data ? (
              <>
                <Stamps track filled={loyalty.data.stamps} total={loyalty.data.target} label={fill(t.loyalty.progress, { n: loyalty.data.stamps, total: loyalty.data.target })} />
                <p className="t-body t-ash">
                  {loyalty.data.available ? t.loyalty.ready : p(t.loyalty.remaining, loyalty.data.target - loyalty.data.stamps)}
                </p>
                {loyalty.data.available && (
                  <ButtonLink to="/book" icon={<Gift />}>
                    {t.home.book}
                  </ButtonLink>
                )}
              </>
            ) : (
              <Skeleton h={52} />
            )}
          </Card>
          )}
          <DetailsForm key={user.id} />
        </>
      ) : (
        <EmptyState
          icon={<User />}
          title={t.profile.signedOutTitle}
          body={t.profile.signedOutBody}
          action={
            <div className={s.authActions}>
              <ButtonLink to="/login?next=/profile" size="sm">
                {t.profile.signIn}
              </ButtonLink>
              <ButtonLink to="/login?mode=signup&next=/profile" size="sm" variant="ghost">
                {t.auth.signUp}
              </ButtonLink>
            </div>
          }
        />
      )}

      <LanguageCard />
      <InstallCard />

      {user?.role === 'owner' && (
        <ButtonLink to="/admin" variant="ghost" block icon={<LayoutDashboard />}>
          {t.profile.dashboard}
        </ButtonLink>
      )}
      {user && (
        <Button
          variant="quiet"
          block
          icon={<LogOut className="flip-rtl" />}
          onClick={async () => {
            await api.signOut();
            go('/');
          }}
        >
          {t.profile.signOut}
        </Button>
      )}
    </div>
  );
}

function AvatarCard() {
  const { t } = useI18n();
  const { api, user, setUser } = useData();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const initials = (user?.full_name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase())
    .join('');

  return (
    <Card className={s.avatarCard}>
      <span className={s.avatar} aria-hidden={!user?.avatar_url}>
        {user?.avatar_url ? <img src={user.avatar_url} alt={t.profile.photo} /> : initials || <User />}
      </span>
      <div className={s.avatarBody}>
        <h2 className="t-sub">{user?.full_name}</h2>
        <Button size="sm" variant="ghost" icon={<Camera />} loading={busy} onClick={() => input.current?.click()}>
          {t.profile.changePhoto}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          try {
            setUser(await api.updateAvatar(await toAvatar(file)));
            toast.show(t.profile.photoSaved);
          } catch (ex) {
            toast.show(errorCode(ex) === 'invalid_image' ? t.profile.photoError : t.common.error, 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </Card>
  );
}

function DetailsForm() {
  const { t } = useI18n();
  const { api, user, setUser } = useData();
  const toast = useToast();
  const [v, setV] = useState({ full_name: user?.full_name ?? '', phone: user?.phone ?? '' });
  const [err, setErr] = useState<{ name?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => setV({ full_name: user?.full_name ?? '', phone: user?.phone ?? '' }), [user?.full_name, user?.phone]);
  const dirty = v.full_name !== user?.full_name || v.phone !== user?.phone;

  return (
    <Card>
      <form
        className={s.form}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setErr({});
          setBusy(true);
          try {
            // the adapter returns the saved profile; do not rely on an auth event arriving
            setUser(await api.updateProfile(v));
            toast.show(t.profile.saved);
          } catch (ex) {
            const c = errorCode(ex);
            if (c === 'missing_name') setErr({ name: t.auth.errors.missing_name });
            else if (c === 'missing_phone') setErr({ phone: t.auth.errors.missing_phone });
            else toast.show(t.common.error, 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 className="t-sub">{t.profile.details}</h2>
        <Input label={t.profile.name} autoComplete="name" value={v.full_name} error={err.name} onChange={(e) => setV((x) => ({ ...x, full_name: e.target.value }))} />
        <Input label={t.profile.phone} type="tel" dir="ltr" autoComplete="tel" value={v.phone} error={err.phone} onChange={(e) => setV((x) => ({ ...x, phone: e.target.value }))} />
        <Input label={t.profile.email} type="email" dir="ltr" value={user?.email ?? ''} readOnly disabled />
        <Button type="submit" disabled={!dirty} loading={busy}>
          {t.profile.save}
        </Button>
      </form>
    </Card>
  );
}

function LanguageCard() {
  const { t, lang, setLang } = useI18n();
  return (
    <Card pad="sm">
      <h2 className={`t-sub ${s.cardTitle}`} id="lang-title">
        {t.profile.language}
      </h2>
      <div role="radiogroup" aria-labelledby="lang-title" className={s.langs}>
        {LANGS.map((l) => (
          <Row key={l} title={<span lang={l}>{NATIVE[l]}</span>} selected={lang === l} onSelect={() => setLang(l)} />
        ))}
      </div>
    </Card>
  );
}

function InstallCard() {
  const { t } = useI18n();
  const { canPrompt, installed, prompt } = useInstallPrompt();
  return (
    <Card className={s.install}>
      <div className={s.installHead}>
        <span className={s.installIcon} aria-hidden>
          <Smartphone />
        </span>
        <div>
          <h2 className="t-sub">{t.profile.installTitle}</h2>
          <p className="t-small t-ash">{installed ? t.profile.installed : t.profile.installBody}</p>
        </div>
      </div>
      {!installed && (
        <>
          {canPrompt && (
            <Button icon={<Download />} onClick={prompt}>
              {t.profile.installButton}
            </Button>
          )}
          <details className={s.ios} open={isIOS()}>
            <summary>{t.profile.iosTitle}</summary>
            <ol className={s.steps}>
              <li>
                <Kbd>1</Kbd> {t.profile.iosStep1}
              </li>
              <li>
                <Kbd>2</Kbd> <Share aria-hidden className={s.inlineIcon} /> {t.profile.iosStep2}
              </li>
              <li>
                <Kbd>3</Kbd> <SquarePlus aria-hidden className={s.inlineIcon} /> {t.profile.iosStep3}
              </li>
            </ol>
          </details>
          {!canPrompt && !isIOS() && <p className="t-small t-ash">{t.profile.androidHint}</p>}
        </>
      )}
    </Card>
  );
}
