import { flushSync } from 'react-dom';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Coral ripple from the pointer position. The host needs the `ripple-host` class. */
export function spawnRipple(e: React.PointerEvent<HTMLElement>): void {
  if (prefersReducedMotion()) return;
  const host = e.currentTarget;
  const rect = host.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2.2;
  const span = document.createElement('span');
  span.className = 'ripple';
  span.style.setProperty('--rx', `${e.clientX - rect.left}px`);
  span.style.setProperty('--ry', `${e.clientY - rect.top}px`);
  span.style.setProperty('--rs', `${size}px`);
  host.appendChild(span);
  span.addEventListener('animationend', () => span.remove(), { once: true });
}

type DocWithVT = Document & { startViewTransition?: (cb: () => void) => unknown };

/** Run a DOM-changing callback inside a view transition when the browser supports it. */
export function withViewTransition(update: () => void): void {
  const doc = document as DocWithVT;
  if (!doc.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }
  doc.startViewTransition(() => flushSync(update));
}
