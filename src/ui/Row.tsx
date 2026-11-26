import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { spawnRipple } from '../lib/motion';
import s from './Row.module.css';

type Props = {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  aside?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  note?: ReactNode;
  onSelect?: () => void;
  role?: 'radio' | 'button';
  name?: string;
};

/** Selectable list item. Rendered as a radio when it is part of a choice group. */
export function Row({ icon, title, description, meta, aside, selected, disabled, note, onSelect, role = 'radio' }: Props) {
  const interactive = !!onSelect;
  const content = (
    <>
      {icon && <span className={s.icon} aria-hidden>{icon}</span>}
      <span className={s.text}>
        <span className={s.title}>{title}</span>
        {description && <span className={s.desc}>{description}</span>}
        {note && <span className={s.note}>{note}</span>}
      </span>
      {(meta || aside) && (
        <span className={s.meta}>
          {meta}
          {aside}
        </span>
      )}
      {selected && (
        <span className={s.dot} aria-hidden>
          <Check strokeWidth={3} />
        </span>
      )}
    </>
  );
  if (!interactive) return <div className={[s.row, s.static].join(' ')}>{content}</div>;
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'radio' ? !!selected : undefined}
      aria-pressed={role === 'button' ? !!selected : undefined}
      disabled={disabled}
      className={[s.row, 'ripple-host', selected && s.selected].filter(Boolean).join(' ')}
      onPointerDown={disabled ? undefined : spawnRipple}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}
