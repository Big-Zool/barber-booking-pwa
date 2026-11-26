import type { CSSProperties, ReactNode } from 'react';
import { Car, Gift, Store } from 'lucide-react';
import { useI18n, localized } from '../i18n';
import type { BookingStatus, BookingView } from '../data/types';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Card } from '../ui/Card';
import s from './BookingCard.module.css';

const TONE: Record<BookingStatus, BadgeTone> = { booked: 'confirmed', done: 'done', cancelled: 'cancelled', noshow: 'noshow' };

export function StatusBadge({ status }: { status: BookingStatus }) {
  const { t } = useI18n();
  return <Badge tone={TONE[status]}>{t.status[status]}</Badge>;
}

export function BookingCard({ b, actions, className, style }: { b: BookingView; actions?: ReactNode; className?: string; style?: CSSProperties }) {
  const { t, f, lang } = useI18n();
  const start = Date.parse(b.starts_at);
  const total = b.price + b.travel_fee;
  return (
    <Card as="li" style={style} className={[s.card, b.status === 'cancelled' && s.dim, className].filter(Boolean).join(' ')}>
      <div className={s.top}>
        <div className={s.when}>
          <span className={s.time}>{f.time(start)}</span>
          <span className="t-small t-ash">{f.dateLong(start)}</span>
        </div>
        <StatusBadge status={b.status} />
      </div>
      <div className={s.mid}>
        <p className={s.service}>{b.service ? localized(b.service, 'name', lang) : '—'}</p>
        <p className={s.place}>
          {b.mode === 'home' ? <Car aria-hidden /> : <Store aria-hidden />}
          <span>
            {b.mode === 'home' ? t.common.home : t.common.studio}
            {b.mode === 'home' && b.address && (
              <>
                {' · '}
                <bdi dir="auto">{b.address}</bdi>
              </>
            )}
          </span>
        </p>
      </div>
      <div className={s.bottom}>
        <span className={s.price}>{f.price(total)}</span>
        {b.reward_used && (
          <Badge>
            <Gift aria-hidden /> {t.loyalty.freeCut}
          </Badge>
        )}
      </div>
      {actions && <div className={s.actions}>{actions}</div>}
    </Card>
  );
}
