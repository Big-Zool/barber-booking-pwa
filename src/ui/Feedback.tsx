import type { CSSProperties, ReactNode } from 'react';
import s from './Feedback.module.css';

export function Skeleton({ h = 16, w = '100%', r = 8, style }: { h?: number; w?: number | string; r?: number; style?: CSSProperties }) {
  return <span className={s.skeleton} style={{ height: h, width: w, borderRadius: r, ...style }} aria-hidden />;
}

/** A few stacked skeleton rows, used while any list loads. Never a blank screen. */
export function SkeletonList({ rows = 3, h = 64, label }: { rows?: number; h?: number; label: string }) {
  return (
    <div className={s.list} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={h} r={12} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      {icon && <span className={s.emptyIcon} aria-hidden>{icon}</span>}
      <p className={s.emptyTitle}>{title}</p>
      {body && <p className={s.emptyBody}>{body}</p>}
      {action}
    </div>
  );
}
