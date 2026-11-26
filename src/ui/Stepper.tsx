import { Check } from 'lucide-react';
import s from './Stepper.module.css';

type Props = { total: number; current: number; labels?: string[]; label: string };

/** Numbered dots joined by a 1px line that fills from the start edge. */
export function Stepper({ total, current, labels, label }: Props) {
  const fill = total > 1 ? current / (total - 1) : 0;
  return (
    <div className={s.wrap} style={{ ['--fill' as string]: fill }}>
      <span className={s.track} aria-hidden>
        <span className={s.fill} />
      </span>
      <ol className={s.stepper} aria-label={label}>
        {Array.from({ length: total }, (_, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo';
          return (
            <li key={i} className={[s.dot, s[state]].join(' ')} aria-current={state === 'current' ? 'step' : undefined}>
              {state === 'done' ? <Check strokeWidth={3} aria-hidden /> : <span className="ltr-num" aria-hidden>{i + 1}</span>}
              <span className="sr-only">{labels?.[i] ?? i + 1}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
