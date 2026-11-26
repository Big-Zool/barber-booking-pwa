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
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={[s.kbd, className].filter(Boolean).join(' ')}>{children}</kbd>;
}
