import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { LinkProps } from 'react-router-dom';
import { VTLink } from './VTLink';
import s from './Button.module.css';

type Common = {
  variant?: 'primary' | 'ghost' | 'quiet';
  size?: 'md' | 'sm';
  block?: boolean;
  sheen?: boolean;
  loading?: boolean;
  icon?: ReactNode;
};

function cls({ variant = 'primary', size = 'md', block, sheen, loading }: Common, extra?: string) {
  return [s.btn, s[variant], s[size], block && s.block, sheen && s.sheen, loading && s.loading, extra]
    .filter(Boolean)
    .join(' ');
}

export type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, block, sheen, loading, icon, className, children, type = 'button', disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cls({ variant, size, block, sheen, loading }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {icon}
      <span className={s.label}>{children}</span>
    </button>
  );
});

export function ButtonLink({ variant, size, block, sheen, icon, className, children, ...rest }: Common & LinkProps) {
  return (
    <VTLink className={cls({ variant, size, block, sheen }, className)} {...rest}>
      {icon}
      <span className={s.label}>{children}</span>
    </VTLink>
  );
}

export function ButtonAnchor({
  variant,
  size,
  block,
  icon,
  className,
  children,
  ...rest
}: Common & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={cls({ variant, size, block }, className)} {...rest}>
      {icon}
      <span className={s.label}>{children}</span>
    </a>
  );
}
