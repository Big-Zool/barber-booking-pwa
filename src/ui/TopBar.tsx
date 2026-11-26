import type { ReactNode } from 'react';
import { VTLink } from './VTLink';
import { Logo } from './Logo';
import s from './TopBar.module.css';

export function TopBar({ right, homeLabel, wide }: { right?: ReactNode; homeLabel: string; wide?: boolean }) {
  return (
    <header className={s.bar}>
      <div className={[s.inner, wide && s.wide].filter(Boolean).join(' ')}>
        <VTLink to="/" className={s.home} aria-label={homeLabel}>
          <Logo />
        </VTLink>
        <div className={s.right}>{right}</div>
      </div>
    </header>
  );
}
