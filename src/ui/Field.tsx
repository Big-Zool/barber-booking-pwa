import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import s from './Field.module.css';

type FieldShell = { label: ReactNode; error?: ReactNode; hint?: ReactNode; optional?: ReactNode };

export function Input({ label, error, hint, optional, className, id, dir = 'auto', ...rest }: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  const eid = `${fid}-err`;
  return (
    <div className={[s.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={fid} className={s.label}>
        {label}
        {optional && <span className={s.optional}>{optional}</span>}
      </label>
      <input
        id={fid}
        dir={dir}
        className={[s.control, error && s.invalid].filter(Boolean).join(' ')}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? eid : undefined}
        {...rest}
      />
      {hint && !error && <p className={s.hint}>{hint}</p>}
      {error && (
        <p id={eid} className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Textarea({ label, error, hint, optional, className, id, dir = 'auto', ...rest }: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  const eid = `${fid}-err`;
  return (
    <div className={[s.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={fid} className={s.label}>
        {label}
        {optional && <span className={s.optional}>{optional}</span>}
      </label>
      <textarea
        id={fid}
        dir={dir}
        className={[s.control, s.area, error && s.invalid].filter(Boolean).join(' ')}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? eid : undefined}
        {...rest}
      />
      {hint && !error && <p className={s.hint}>{hint}</p>}
      {error && (
        <p id={eid} className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  className,
  id,
  children,
  ...rest
}: { label: ReactNode } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={[s.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={fid} className={s.label}>
        {label}
      </label>
      <select id={fid} className={[s.control, s.select].join(' ')} {...rest}>
        {children}
      </select>
    </div>
  );
}
