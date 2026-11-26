import type { ReactNode } from 'react';
import { useI18n } from '../../i18n';
import s from './Summary.module.css';

export type SummaryData = {
  service: string;
  start: number;
  mode: 'studio' | 'home';
  address?: string | null;
  price: number;
  travelFee: number;
  rewardUsed?: boolean;
};

/** Service, date, time, place, price, travel fee, total. */
export function Summary({ data, extra }: { data: SummaryData; extra?: ReactNode }) {
  const { t, f } = useI18n();
  const rows: [string, ReactNode][] = [
    [t.book.service, data.service],
    [t.book.date, f.dateLong(data.start)],
    [t.book.time, <span className="t-mono t-white">{f.time(data.start)}</span>],
    [
      t.book.place,
      data.mode === 'home' && data.address ? (
        <>
          {t.common.home} · <bdi dir="auto">{data.address}</bdi>
        </>
      ) : data.mode === 'home' ? (
        t.common.home
      ) : (
        t.common.studio
      ),
    ],
    [t.book.price, <span className="t-mono t-white">{data.rewardUsed ? t.common.free : f.price(data.price)}</span>],
  ];
  if (data.mode === 'home') rows.push([t.book.travelFee, <span className="t-mono t-white">{f.price(data.travelFee)}</span>]);
  return (
    <div className={s.summary}>
      <dl className={s.list}>
        {rows.map(([k, v]) => (
          <div key={k} className={s.row}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {extra}
      <div className={s.total}>
        <span>{t.book.total}</span>
        <span className={s.totalValue}>{f.price(data.price + data.travelFee)}</span>
      </div>
    </div>
  );
}
