import { useId, type ReactNode } from 'react';
import s from './Controls.module.css';

/** Two-or-more option switch, e.g. "Upcoming / History". */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      className={s.segmented}
      role="tablist"
      aria-label={label}
      style={{ ['--n' as string]: options.length, ['--i' as string]: idx }}
    >
      <span className={s.segPill} aria-hidden />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={[s.segItem, o.value === value && s.segActive].filter(Boolean).join(' ')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label className={[s.toggleRow, disabled && s.disabled].filter(Boolean).join(' ')} htmlFor={id}>
      <span className={s.toggleText}>
        <span className={s.toggleLabel}>{label}</span>
        {description && <span className={s.toggleDesc}>{description}</span>}
      </span>
      <span className={s.toggle}>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className={s.track} aria-hidden>
          <span className={s.knob} />
        </span>
      </span>
    </label>
  );
}

/** Large Geist Mono number with an 11px uppercase label at 50% white, no box. */
export function Stat({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div className={s.stat}>
      <span className={s.statValue}>{value}</span>
      <span className={s.statLabel}>{label}</span>
    </div>
  );
}
