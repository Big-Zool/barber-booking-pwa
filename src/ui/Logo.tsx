import { useId } from 'react';
import s from './Logo.module.css';

export const BRAND_NAME = 'AM BARBER';
export const BRAND_SUB = 'Barber Studio';

/** Placeholder mark: a coral tile with two diagonal pole stripes. Replace /public/img/logo.svg later. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  const clip = 'am' + useId().replace(/:/g, '');
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <defs>
        <clipPath id={clip}>
          <rect x="2" y="2" width="28" height="28" rx="8" />
        </clipPath>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#ff6363" />
      <g clipPath={`url(#${clip})`} fill="#040506">
        <path d="M-2 22 L22 -2 L26 -2 L-2 26 Z" opacity=".9" />
        <path d="M6 34 L34 6 L34 11 L11 34 Z" opacity=".9" />
      </g>
      <rect x="2.5" y="2.5" width="27" height="27" rx="7.5" fill="none" stroke="rgba(255,255,255,.35)" />
    </svg>
  );
}

export function Logo({ size = 'md', sub = true }: { size?: 'md' | 'lg'; sub?: boolean }) {
  return (
    <span className={[s.logo, s[size]].join(' ')}>
      <LogoMark size={size === 'lg' ? 56 : 28} className={s.mark} />
      <span className={s.words} lang="en">
        <span className={s.name}>{BRAND_NAME}</span>
        {sub && <span className={s.sub}>{BRAND_SUB}</span>}
      </span>
    </span>
  );
}
