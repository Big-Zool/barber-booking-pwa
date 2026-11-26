import s from './Atmosphere.module.css';

type Props = {
  /** full: hero / login / confirmed. dim: every other screen (30% opacity). */
  intensity?: 'full' | 'dim';
  /** fixed fills the viewport; hero sits at the top of the page and scrolls away. */
  placement?: 'fixed' | 'hero';
};

const BARS = [
  { x: '8%', w: 70, d: 17, delay: -3 },
  { x: '24%', w: 110, d: 21, delay: -9 },
  { x: '44%', w: 80, d: 14, delay: -5 },
  { x: '61%', w: 120, d: 19, delay: -12 },
  { x: '80%', w: 64, d: 22, delay: -7 },
];

/** Blue wash, cobalt glow and drifting coral light bars, behind all content. */
export function Atmosphere({ intensity = 'full', placement = 'fixed' }: Props) {
  return (
    <div className={[s.root, s[intensity], s[placement], 'no-motion-loop'].join(' ')} aria-hidden>
      <div className={s.wash} />
      <div className={s.glow} />
      <div className={s.bars}>
        {BARS.map((b, i) => (
          <span
            key={i}
            className={s.bar}
            style={{
              insetInlineStart: b.x,
              width: b.w,
              animationDuration: `${b.d}s`,
              animationDelay: `${b.delay}s`,
              ['--drift' as string]: `${20 + ((i * 7) % 21)}px`,
            }}
          />
        ))}
      </div>
      <div className={s.fade} />
    </div>
  );
}

/** Fixed full-screen film grain (feTurbulence), opacity .04, overlay blend. */
export function Grain() {
  return <div className={s.grain} aria-hidden />;
}
