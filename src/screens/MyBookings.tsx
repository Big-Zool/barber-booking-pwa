import { useMemo, useState } from 'react';
import { CalendarDays, History, X } from 'lucide-react';
import { useI18n, fill, localized } from '../i18n';
import { useData } from '../data/context';
import { errorCode, type BookingView } from '../data/types';
import { useAsync } from '../lib/useAsync';
import { Segmented } from '../ui/Controls';
import { Button, ButtonLink } from '../ui/Button';
import { EmptyState, SkeletonList } from '../ui/Feedback';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { BookingCard } from './BookingCard';
import s from './MyBookings.module.css';

export default function MyBookings() {
  const { t, f, lang } = useI18n();
  const { api, user } = useData();
  const toast = useToast();
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const [cancelling, setCancelling] = useState<BookingView | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useAsync(() => (user ? api.myBookings() : Promise.resolve([])), [user?.id]);

  const [upcoming, history] = useMemo(() => {
    const now = Date.now();
    const all = q.data ?? [];
    const up = all.filter((b) => b.status === 'booked' && Date.parse(b.starts_at) > now);
    const hist = all.filter((b) => !up.includes(b)).reverse();
    return [up, hist];
  }, [q.data]);

  if (!user) {
    return (
      <div className={s.page}>
        <h1 className="t-heading">{t.bookings.title}</h1>
        <EmptyState
          icon={<CalendarDays />}
          title={t.bookings.signedOutTitle}
          body={t.bookings.signedOutBody}
          action={
            <ButtonLink to="/login?next=/bookings" size="sm">
              {t.profile.signIn}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  async function doCancel() {
    if (!cancelling) return;
    setBusy(true);
    try {
      await api.cancelBooking(cancelling.id);
      q.setData((xs) => xs?.map((b) => (b.id === cancelling.id ? { ...b, status: 'cancelled' } : b)));
      toast.show(t.bookings.cancelled);
      setCancelling(null);
    } catch (e) {
      toast.show(errorCode(e) === 'not_signed_in' ? t.bookings.signedOutTitle : t.common.error, 'error');
    } finally {
      setBusy(false);
    }
  }

  const list = tab === 'upcoming' ? upcoming : history;
  return (
    <div className={s.page}>
      <h1 className="t-heading">{t.bookings.title}</h1>
      <Segmented
        label={t.bookings.title}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: t.bookings.upcoming },
          { value: 'history', label: t.bookings.history },
        ]}
      />
      {q.loading && !q.data ? (
        <SkeletonList rows={3} h={150} label={t.common.loading} />
      ) : list.length === 0 ? (
        tab === 'upcoming' ? (
          <EmptyState
            icon={<CalendarDays />}
            title={t.bookings.emptyUpcoming}
            body={t.bookings.emptyUpcomingBody}
            action={
              <ButtonLink to="/book" size="sm">
                {t.nav.book}
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState icon={<History />} title={t.bookings.emptyHistory} body={t.bookings.emptyHistoryBody} />
        )
      ) : (
        <ul key={tab} className={s.list}>
          {list.map((b, i) => (
            <BookingCard
              key={b.id}
              b={b}
              className={s.item}
              style={{ animationDelay: `${i * 60}ms` }}
              actions={
                tab === 'upcoming' ? (
                  <Button variant="ghost" size="sm" icon={<X />} onClick={() => setCancelling(b)}>
                    {t.bookings.cancel}
                  </Button>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}

      <Sheet open={!!cancelling} onClose={() => setCancelling(null)} title={t.bookings.cancelTitle} closeLabel={t.common.close}>
        {cancelling && (
          <p className="t-body t-ash">
            {fill(t.bookings.cancelBody, {
              service: cancelling.service ? localized(cancelling.service, 'name', lang) : '—',
              date: f.dateLong(Date.parse(cancelling.starts_at)),
              time: f.time(Date.parse(cancelling.starts_at)),
            })}
          </p>
        )}
        <Button block onClick={doCancel} loading={busy}>
          {t.bookings.cancelConfirm}
        </Button>
        <Button block variant="ghost" onClick={() => setCancelling(null)}>
          {t.bookings.keep}
        </Button>
      </Sheet>
    </div>
  );
}
