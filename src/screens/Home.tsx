import { CalendarPlus, Car, Gift, House, MapPin, Phone, Scissors, Store } from 'lucide-react';
import { useI18n, fill, localized } from '../i18n';
import { useData } from '../data/context';
import { useAsync } from '../lib/useAsync';
import { dayKey, weekdayOf } from '../lib/time';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { Row } from '../ui/Row';
import { Kbd } from '../ui/Badge';
import { Logo, LogoMark } from '../ui/Logo';
import { Reveal } from '../ui/Reveal';
import { Skeleton, SkeletonList } from '../ui/Feedback';
import { Stamps } from '../ui/Stamps';
import { InstagramIcon } from '../ui/icons';
import s from './Home.module.css';

/** Monday-first week, as used in Cyprus. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export default function Home() {
  const { t, f, p, lang } = useI18n();
  const { pub, user, api } = useData();
  const settings = pub?.settings;
  const services = pub?.services ?? [];
  const minPrice = services.length ? Math.min(...services.map((x) => x.price)) : 0;
  const todayWd = weekdayOf(dayKey(Date.now()));
  const loyalty = useAsync(() => (user ? api.loyalty() : Promise.resolve(null)), [user?.id]);
  const target = settings?.loyalty_target ?? 5;

  return (
    <div className={s.page}>
      {/* hero */}
      <section className={s.hero} aria-labelledby="hero-title">
        <LogoMark size={64} className={`${s.heroMark} enter-logo`} />
        <p className={`t-eyebrow ${s.eyebrow} enter`} style={{ ['--i' as string]: 0 }}>
          {settings ? fill(t.home.eyebrow, { city: settings.city }) : ' '}
        </p>
        <h1 id="hero-title" className={`t-display ${s.title}`}>
          <span className="enter" style={{ ['--i' as string]: 1 }}>
            {t.home.title1}
          </span>
          <span className="enter" style={{ ['--i' as string]: 2 }}>
            {t.home.title2}
          </span>
        </h1>
        <p className={`t-body-lg t-ash ${s.lead} enter`} style={{ ['--i' as string]: 3 }}>
          {t.home.lead}
        </p>
        <div className={`${s.ctas} enter`} style={{ ['--i' as string]: 4 }}>
          <ButtonLink to="/book" sheen icon={<CalendarPlus />}>
            {t.home.book}
          </ButtonLink>
          {settings?.home_enabled !== false && (
            <ButtonLink to="/book?mode=home" variant="ghost" icon={<Car />}>
              {t.home.comeToMe}
            </ButtonLink>
          )}
        </div>
      </section>

      {/* barber */}
      <Reveal className={s.section}>
        <Card large pad="none" className={s.barber}>
          <img className={s.photo} src="/img/barber.jpg" alt={settings?.barber_name ?? ''} width={800} height={1000} loading="lazy" decoding="async" />
          <div className={s.barberText}>
            <p className="t-eyebrow t-ash">{t.home.barberRole}</p>
            {settings ? <h2 className="t-heading-sm" dir="auto">{settings.barber_name}</h2> : <Skeleton h={28} w="50%" />}
            {settings ? <p className="t-body t-ash" dir="auto">{settings.bio}</p> : <Skeleton h={44} />}
          </div>
        </Card>
      </Reveal>

      {/* studio and home */}
      <Reveal className={s.section} aria-labelledby="places-title">
        <h2 id="places-title" className="t-eyebrow t-ash">
          {t.home.placesTitle}
        </h2>
        <div className={s.places}>
          <Card className={s.place}>
            <span className={s.placeIcon} aria-hidden>
              <Store />
            </span>
            <h3 className="t-sub">{t.home.studioTitle}</h3>
            <p className="t-small t-ash">{t.home.studioBody}</p>
          </Card>
          <Card className={s.place}>
            <span className={s.placeIcon} aria-hidden>
              <House />
            </span>
            <h3 className="t-sub">{t.home.homeTitle}</h3>
            <p className="t-small t-ash">{settings?.home_enabled === false ? t.book.homeOff : t.home.homeBody}</p>
            {settings?.home_enabled !== false && (
              <Kbd className={s.feeChip}>
                {t.home.travelFee}
                {settings ? <> · {f.price(settings.travel_fee)}</> : null}
              </Kbd>
            )}
          </Card>
        </div>
      </Reveal>

      {/* services */}
      <Reveal className={s.section} aria-labelledby="services-title">
        <div className={s.head}>
          <h2 id="services-title" className="t-heading-sm">
            {t.home.servicesTitle}
          </h2>
          {minPrice > 0 && <span className="t-mono t-ash">{fill(t.home.servicesNote, { price: f.price(minPrice) })}</span>}
        </div>
        <Card pad="sm">
          {pub ? (
            <ul className={s.services}>
              {services.map((svc) => (
                <li key={svc.id}>
                  <Row
                    icon={<Scissors />}
                    title={localized(svc, 'name', lang)}
                    description={localized(svc, 'desc', lang)}
                    meta={f.price(svc.price)}
                    aside={<Kbd>{fill(t.common.minutes, { n: svc.duration_min })}</Kbd>}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <SkeletonList rows={4} label={t.common.loading} />
          )}
        </Card>
        <ButtonLink to="/book" variant="ghost" block>
          {t.home.book}
        </ButtonLink>
      </Reveal>

      {/* loyalty */}
      {user?.role !== 'owner' && (
      <Reveal className={s.section} aria-labelledby="loyalty-title">
        <Card large className={s.loyalty}>
          <div className={s.head}>
            <h2 id="loyalty-title" className="t-sub">
              {t.home.loyaltyTitle}
            </h2>
            {loyalty.data && (
              <Kbd dir="ltr">
                {loyalty.data.stamps} / {loyalty.data.target}
              </Kbd>
            )}
          </div>
          <Stamps
            filled={loyalty.data?.stamps ?? 0}
            total={loyalty.data?.target ?? target}
            label={fill(t.loyalty.progress, { n: loyalty.data?.stamps ?? 0, total: loyalty.data?.target ?? target })}
          />
          <p className="t-small t-ash">
            {loyalty.data?.available
              ? t.loyalty.ready
              : loyalty.data
                ? p(t.loyalty.remaining, loyalty.data.target - loyalty.data.stamps)
                : p(t.home.loyaltyBody, target)}
          </p>
          {loyalty.data?.available && (
            <span className={s.reward}>
              <Gift aria-hidden /> {t.loyalty.freeCut}
            </span>
          )}
        </Card>
      </Reveal>
      )}

      {/* hours */}
      <Reveal className={s.section} aria-labelledby="hours-title">
        <h2 id="hours-title" className="t-heading-sm">
          {t.home.hoursTitle}
        </h2>
        <Card variant="edge" pad="sm">
          {pub ? (
            <ul className={s.hours}>
              {WEEK.map((wd) => {
                const h = pub.hours.find((x) => x.weekday === wd);
                const isToday = wd === todayWd;
                const open = h?.is_open;
                return (
                  <li key={wd} className={[s.hourRow, isToday && s.today, !open && s.closedDay].filter(Boolean).join(' ')} aria-current={isToday ? 'date' : undefined}>
                    <span className={s.dayName}>
                      {f.weekday(wd)}
                      {isToday && <span className={s.todayTag}>{t.home.today}</span>}
                    </span>
                    <span className="t-mono">{open && h ? <span className="ltr-num">{h.open_time}–{h.close_time}</span> : t.home.closed}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <SkeletonList rows={7} h={28} label={t.common.loading} />
          )}
        </Card>
      </Reveal>

      {/* footer */}
      <footer className={s.footer}>
        <Logo />
        {settings && (
          <ul className={s.links}>
            {settings.instagram && (
              <li>
                <a href={`https://instagram.com/${settings.instagram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" className={s.link}>
                  <InstagramIcon /> <span dir="ltr">@{settings.instagram.replace(/^@/, '')}</span>
                </a>
              </li>
            )}
            {settings.studio_address && (
              <li>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.studio_address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={s.link}
                >
                  <MapPin aria-hidden /> <span dir="auto">{settings.studio_address}</span>
                </a>
              </li>
            )}
            {settings.phone && (
              <li>
                <a href={`tel:${settings.phone.replace(/\s/g, '')}`} className={s.link}>
                  <Phone aria-hidden /> <span className="ltr-num">{settings.phone}</span>
                </a>
              </li>
            )}
          </ul>
        )}
        <p className="t-mono t-ash">
          <bdi dir="ltr">{fill(t.home.rights, { year: new Date().getFullYear() })}</bdi>
        </p>
      </footer>
    </div>
  );
}
