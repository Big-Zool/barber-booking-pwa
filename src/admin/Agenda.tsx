import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Car, Check, Gift, Navigation, Phone, RotateCcw, Store, UserX } from 'lucide-react';
import { useI18n, fill, localized } from '../i18n';
import { useData } from '../data/context';
import type { AgendaItem, BookingStatus } from '../data/types';
import { useAsync } from '../lib/useAsync';
import { addDays, dayKey, weekdayOf, zonedToUtc } from '../lib/time';
import { Stat, Toggle } from '../ui/Controls';
import { Button, ButtonAnchor } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { EmptyState, SkeletonList } from '../ui/Feedback';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { StatusBadge } from '../screens/BookingCard';
import s from './Admin.module.css';

const PAST_DAYS = 3;

export default function Agenda() {
  const { t, f } = useI18n();
  const { api, pub } = useData();
  const toast = useToast();
  const today = dayKey(Date.now());
  const [day, setDay] = useState(today);
  const [all, setAll] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [cancelling, setCancelling] = useState<AgendaItem | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const daysAhead = pub?.settings.days_ahead ?? 30;
  const strip = useMemo(() => Array.from({ length: PAST_DAYS + daysAhead }, (_, i) => addDays(today, i - PAST_DAYS)), [today, daysAhead]);

  const range = useMemo(
    () =>
      all
        ? { from: new Date(Date.now() - 60 * 60_000).toISOString(), to: new Date(zonedToUtc(addDays(today, daysAhead), 0)).toISOString() }
        : { from: new Date(zonedToUtc(day, 0)).toISOString(), to: new Date(zonedToUtc(addDays(day, 1), 0)).toISOString() },
    [all, day, today, daysAhead],
  );
  const q = useAsync(() => api.agenda(range), [range.from, range.to]);

  // live: new bookings slide in with a coral edge; cancellations drop out.
  // `t` and the reloader live in refs so switching language never tears the feed down.
  const reload = useRef(q.reload);
  reload.current = q.reload;
  const tRef = useRef(t);
  tRef.current = t;
  const [live, setLive] = useState(false);
  useEffect(
    () =>
      api.subscribeBookings(async (e) => {
        const rows = await reload.current();
        const words = tRef.current.admin.agenda;
        // the name comes from the reload we just did (it is absent if the booking is outside the view)
        const name = rows?.find((x) => x.id === e.booking.id)?.customer?.full_name ?? '';
        const say = (tpl: string) => toast.show(fill(tpl, { name }).replace(/[:：]\s*$/, ''));
        if (e.type === 'insert') {
          setFresh((x) => new Set(x).add(e.booking.id));
          window.setTimeout(
            () =>
              setFresh((x) => {
                const n = new Set(x);
                n.delete(e.booking.id);
                return n;
              }),
            2000,
          );
          say(words.newBooking);
        } else if (e.booking.status === 'cancelled') {
          say(words.cancelledBooking);
        }
      }, setLive),
    [api, toast],
  );

  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, []);

  async function setStatus(b: AgendaItem, status: BookingStatus) {
    q.setData((xs) => xs?.map((x) => (x.id === b.id ? { ...x, status } : x)));
    try {
      await api.setBookingStatus(b.id, status);
    } catch {
      toast.show(t.common.error, 'error');
      q.reload();
    }
  }

  const items = useMemo(() => q.data ?? [], [q.data]);
  const revenue = items.filter((b) => b.status === 'booked' || b.status === 'done').reduce((sum, b) => sum + b.price + b.travel_fee, 0);
  const groups = useMemo(() => {
    const m = new Map<string, AgendaItem[]>();
    for (const b of items) {
      const k = dayKey(Date.parse(b.starts_at));
      m.set(k, [...(m.get(k) ?? []), b]);
    }
    return [...m.entries()];
  }, [items]);

  return (
    <div className={s.page}>
      <div className={s.head}>
        <div className={s.headLeft}>
          <h1 className="t-heading">{t.admin.agenda.title}</h1>
          <span className={s.live} role="status">
            <span className={live ? s.liveDot : s.deadDot} aria-hidden />
            {live ? t.admin.agenda.live : t.admin.agenda.offline}
          </span>
        </div>
      </div>

      <div className={s.cols}>
        <aside className={s.side}>
          <div className={s.days} ref={stripRef} role="radiogroup" aria-label={t.book.dayTitle} aria-disabled={all}>
            {strip.map((d) => {
              const c = f.dayChip(d);
              const closed = !pub?.hours.find((h) => h.weekday === weekdayOf(d))?.is_open;
              const on = !all && d === day;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={f.dayLong(d)}
                  className={[s.day, on && s.dayOn, closed && s.dayClosed, d === today && s.dayToday].filter(Boolean).join(' ')}
                  onClick={() => {
                    setAll(false);
                    setDay(d);
                  }}
                >
                  <span className={s.dayWd}>{d === today ? t.book.today : c.weekday}</span>
                  <span className={s.dayNum}>{c.day}</span>
                </button>
              );
            })}
          </div>
          <Toggle checked={all} onChange={setAll} label={t.admin.agenda.allUpcoming} />
          <div className={s.stats}>
            <Stat value={q.data ? f.num(items.length) : '—'} label={t.admin.agenda.statBookings} />
            <Stat value={q.data ? f.price(revenue) : '—'} label={t.admin.agenda.statRevenue} />
          </div>
        </aside>

        <section className={s.stack} aria-live="polite">
          {q.loading && !q.data ? (
            <SkeletonList rows={4} h={120} label={t.common.loading} />
          ) : items.length === 0 ? (
            <EmptyState title={t.admin.agenda.empty} body={t.admin.agenda.emptyBody} />
          ) : (
            groups.map(([d, xs]) => (
              <div key={d} className={s.stack}>
                {all && <p className={`t-eyebrow t-ash ${s.dayHeader}`}>{f.dayLong(d)}</p>}
                {xs.map((b) => (
                  <AgendaRow key={b.id} b={b} fresh={fresh.has(b.id)} onStatus={setStatus} onCancel={() => setCancelling(b)} />
                ))}
              </div>
            ))
          )}
        </section>
      </div>

      <Sheet open={!!cancelling} onClose={() => setCancelling(null)} title={t.admin.agenda.cancelTitle} closeLabel={t.common.close}>
        <p className="t-body t-ash">{t.admin.agenda.cancelBody}</p>
        <Button
          block
          onClick={async () => {
            if (!cancelling) return;
            const id = cancelling.id;
            setCancelling(null);
            q.setData((xs) => xs?.filter((x) => x.id !== id));
            try {
              await api.cancelBooking(id);
            } catch {
              toast.show(t.common.error, 'error');
              q.reload();
            }
          }}
        >
          {t.bookings.cancelConfirm}
        </Button>
        <Button block variant="ghost" onClick={() => setCancelling(null)}>
          {t.bookings.keep}
        </Button>
      </Sheet>
    </div>
  );
}

function AgendaRow({ b, fresh, onStatus, onCancel }: { b: AgendaItem; fresh: boolean; onStatus: (b: AgendaItem, s: BookingStatus) => void; onCancel: () => void }) {
  const { t, f, lang } = useI18n();
  const start = Date.parse(b.starts_at);
  const isPast = Date.parse(b.ends_at) < Date.now();
  const phone = b.customer?.phone?.replace(/\s/g, '');
  return (
    <Card as="article" pad="none" className={[s.booking, fresh && s.fresh, b.status !== 'booked' && isPast && s.past].filter(Boolean).join(' ')}>
      <span className={s.bTime}>{f.time(start)}</span>
      <div className={s.bMain}>
        <span className={s.bName}>{b.customer?.full_name ?? '—'}</span>
        <span className={s.bMeta}>
          <span>{b.service ? localized(b.service, 'name', lang) : '—'}</span>
          <span className={s.bPrice}>{f.price(b.price + b.travel_fee)}</span>
        </span>
        <span className={`${s.bMeta} ${s.bPlace}`}>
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
        </span>
        <span className={s.bBadges}>
          <StatusBadge status={b.status} />
          {b.reward_used && (
            <Badge>
              <Gift aria-hidden /> {t.loyalty.freeCut}
            </Badge>
          )}
        </span>
      </div>
      <div className={s.bActions}>
        {b.status === 'booked' ? (
          <>
            <Button size="sm" icon={<Check />} onClick={() => onStatus(b, 'done')}>
              {t.admin.agenda.done}
            </Button>
            <Button size="sm" variant="ghost" icon={<UserX />} onClick={() => onStatus(b, 'noshow')}>
              {t.admin.agenda.noshow}
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={() => onStatus(b, 'booked')}>
            {t.admin.agenda.undo}
          </Button>
        )}
        {phone && (
          <ButtonAnchor size="sm" variant="ghost" href={`tel:${phone}`} icon={<Phone />}>
            {t.admin.agenda.call}
          </ButtonAnchor>
        )}
        {b.mode === 'home' && b.address && (
          <ButtonAnchor
            size="sm"
            variant="ghost"
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(b.address)}`}
            target="_blank"
            rel="noreferrer"
            icon={<Navigation />}
          >
            {t.admin.agenda.directions}
          </ButtonAnchor>
        )}
        {b.status === 'booked' && !isPast && (
          <Button size="sm" variant="quiet" icon={<Ban />} onClick={onCancel}>
            {t.admin.agenda.cancel}
          </Button>
        )}
      </div>
    </Card>
  );
}
