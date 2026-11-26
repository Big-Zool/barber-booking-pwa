import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { VTLink } from './VTLink';
import s from './TabBar.module.css';

export type TabItem = { to: string; label: string; icon: ReactNode; end?: boolean };

function isActive(path: string, item: TabItem) {
  if (item.end) return path === item.to;
  return path === item.to || path.startsWith(item.to + '/');
}

/** Floating glass pill; the active item sits on a mist pill that springs between tabs. */
export function TabBar({ items, label }: { items: TabItem[]; label: string }) {
  const { pathname } = useLocation();
  const idx = items.findIndex((it) => isActive(pathname, it));
  return (
    <nav className={s.wrap} aria-label={label}>
      <div className={s.bar} style={{ ['--n' as string]: items.length, ['--i' as string]: Math.max(idx, 0) }}>
        {idx >= 0 && <span className={s.pill} aria-hidden />}
        {items.map((it, i) => (
          <VTLink
            key={it.to}
            to={it.to}
            className={[s.item, i === idx && s.active].filter(Boolean).join(' ')}
            aria-current={i === idx ? 'page' : undefined}
          >
            <span className={s.icon} aria-hidden>
              {it.icon}
            </span>
            <span className={s.label}>{it.label}</span>
          </VTLink>
        ))}
      </div>
    </nav>
  );
}
