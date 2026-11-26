import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Section that rises 16px and fades in once, at 15% visibility. Children stagger by 60ms. */
export function Reveal({ children, className, as: Tag = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div'; 'aria-labelledby'?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as never} className={['reveal', inView && 'is-in', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}
