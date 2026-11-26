import { useMemo, useState } from 'react';
import { Gift, Phone, Search, Users } from 'lucide-react';
import { useI18n, fill } from '../i18n';
import { useData } from '../data/context';
import { useAsync } from '../lib/useAsync';
import { foldForSearch } from '../lib/search';
import { Card } from '../ui/Card';
import { Kbd } from '../ui/Badge';
import { EmptyState, SkeletonList } from '../ui/Feedback';
import s from './Admin.module.css';

export default function Clients() {
  const { t, f, p } = useI18n();
  const { api } = useData();
  const [query, setQuery] = useState('');
  const q = useAsync(() => api.customersOverview(), []);

  const list = useMemo(() => {
    // folded so "igor" finds "Igor" in a Turkish UI and "ismail" finds "İsmail" in an English one
    const needle = foldForSearch(query);
    const digits = needle.replace(/\D/g, '');
    return (q.data ?? []).filter(
      (c) => !needle || foldForSearch(c.full_name).includes(needle) || (digits && c.phone.replace(/\D/g, '').includes(digits)),
    );
  }, [q.data, query]);

  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className="t-heading">{t.admin.clients.title}</h1>
        {q.data && <Kbd>{p(t.admin.clients.count, list.length)}</Kbd>}
      </div>
      <label className={s.search}>
        <span className="sr-only">{t.admin.clients.search}</span>
        <Search className={s.searchIcon} aria-hidden />
        <input
          className={s.searchInput}
          type="search"
          value={query}
          placeholder={t.admin.clients.search}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {q.loading && !q.data ? (
        <SkeletonList rows={4} h={96} label={t.common.loading} />
      ) : list.length === 0 ? (
        <EmptyState icon={<Users />} title={t.admin.clients.empty} />
      ) : (
        <ul className={s.clientGrid}>
          {list.map((c) => (
            <Card as="li" key={c.id} pad="sm" className={s.client}>
              <div className={s.clientTop}>
                <span className={s.clientName}>{c.full_name}</span>
                {c.reward_available && (
                  <span className={s.rewardFlag}>
                    <Gift aria-hidden /> {t.admin.clients.rewardReady}
                  </span>
                )}
              </div>
              <a className={s.phone} href={`tel:${c.phone.replace(/\s/g, '')}`}>
                <Phone aria-hidden /> <span className="ltr-num">{c.phone}</span>
              </a>
              <div className={s.clientMeta}>
                <span>{p(t.admin.clients.visits, c.visits)}</span>
                <span>{fill(t.admin.clients.joined, { date: f.dateJoin(Date.parse(c.created_at)) })}</span>
              </div>
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
