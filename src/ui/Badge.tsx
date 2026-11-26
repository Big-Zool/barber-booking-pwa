import type { HTMLAttributes, ReactNode } from 'react';
import s from './Badge.module.css';

export type BadgeTone = 'neutral' | 'confirmed' | 'done' | 'cancelled' | 'noshow' | 'coral';

export function Badge({ tone = 'neutral', children, className, ...rest }: { tone?: BadgeTone; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={[s.badge, s[tone], className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </span>
  );
}

/** Small Geist Mono key cap for durations and counters. */
export function Kbd({ children, className, dir }: { children: ReactNode; className?: string; dir?: 'ltr' | 'rtl' | 'auto' }) {
  // pass dir="ltr" for pure counters like "3 / 6"; phrases keep the page direction
  return (
    <kbd className={[s.kbd, className].filter(Boolean).join(' ')} dir={dir}>
      {children}
    </kbd>
  );
}
