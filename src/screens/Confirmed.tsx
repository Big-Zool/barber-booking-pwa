import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useI18n, fill, localized } from '../i18n';
import type { BookingView } from '../data/types';
import { useData } from '../data/context';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { Summary } from './book/Summary';
import { LAST_BOOKING_KEY } from './book/draft';
import s from './Confirmed.module.css';

export default function Confirmed() {
  const { t, f, lang } = useI18n();
  const { user } = useData();
  const [booking] = useState<BookingView | null>(() => {
    try {
      const raw = sessionStorage.getItem(LAST_BOOKING_KEY);
      return raw ? (JSON.parse(raw) as BookingView) : null;
    } catch {
      return null;
    }
  });
  // one-time hand-off: read once, then forget it
  useEffect(() => {
    try {
      sessionStorage.removeItem(LAST_BOOKING_KEY);
    } catch {
      /* ignore */
    }
  }, []);
  if (!booking || !user || booking.customer_id !== user.id) return <Navigate to="/bookings" replace />;
  const start = Date.parse(booking.starts_at);

  return (
    <div className={s.page}>
      <div className={s.mark} aria-hidden>
        <span className={s.ping} />
        <span className={`${s.ping} ${s.ping2}`} />
        <svg viewBox="0 0 64 64" className={s.check}>
          <circle cx="32" cy="32" r="30" className={s.circle} />
          <path d="M20 33 L28.5 41.5 L44.5 24.5" className={s.tick} />
        </svg>
      </div>
      <div className={s.text}>
        <h1 className="t-heading">{t.confirmed.title}</h1>
        <p className="t-body-lg t-ash">{fill(t.confirmed.body, { date: f.dateLong(start), time: f.time(start) })}</p>
      </div>
      <Card large className={s.card}>
        <Summary
          data={{
            service: booking.service ? localized(booking.service, 'name', lang) : '—',
            start,
            mode: booking.mode,
            address: booking.address,
            price: booking.price,
            travelFee: booking.travel_fee,
            rewardUsed: booking.reward_used,
          }}
        />
      </Card>
      <div className={s.actions}>
        <ButtonLink to="/bookings" block>
          {t.confirmed.seeBookings}
        </ButtonLink>
        <ButtonLink to="/" variant="ghost" block>
          {t.confirmed.backHome}
        </ButtonLink>
      </div>
    </div>
  );
}
