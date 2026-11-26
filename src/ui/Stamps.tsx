import { useEffect, useState } from 'react';
import { Gift, Check } from 'lucide-react';
import s from './Stamps.module.css';

const SEEN_KEY = 'amb.stamps.seen';

/**
 * Loyalty stamp circles. Filled stamps are coral; the last circle carries the gift.
 * Stamps earned since this device last showed the card drop in with a short glow.
 */
export function Stamps({ filled, total, label, track = false }: { filled: number; total: number; label: string; track?: boolean }) {
  const [fresh, setFresh] = useState<number>(() => {
    if (!track) return filled;
    try {
      const seen = Number(localStorage.getItem(SEEN_KEY) ?? filled);
      return Math.min(seen, filled);
    } catch {
      return filled;
    }
  });

  useEffect(() => {
    if (!track) return;
    try {
      localStorage.setItem(SEEN_KEY, String(filled));
    } catch {
      /* ignore */
    }
    const id = window.setTimeout(() => setFresh(filled), 1600);
    return () => window.clearTimeout(id);
  }, [filled, track]);

  return (
    <ol className={s.stamps} aria-label={label} style={{ ['--n' as string]: total }}>
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled;
        const last = i === total - 1;
        const isNew = on && i >= fresh;
        return (
          <li
            key={i}
            className={[s.stamp, on && s.on, last && s.last, isNew && s.new].filter(Boolean).join(' ')}
            style={isNew ? { animationDelay: `${(i - fresh) * 120 + 300}ms` } : undefined}
            aria-hidden
          >
            {last ? <Gift /> : on ? <Check strokeWidth={3} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
