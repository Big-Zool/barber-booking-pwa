import { useState } from 'react';
import { Scissors, House, Gift, CalendarDays, User, Store, Inbox } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Row } from '../ui/Row';
import { Input, Textarea } from '../ui/Field';
import { Badge, Kbd } from '../ui/Badge';
import { Stepper } from '../ui/Stepper';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { EmptyState, Skeleton, SkeletonList } from '../ui/Feedback';
import { Segmented, Stat, Toggle } from '../ui/Controls';
import { Logo } from '../ui/Logo';
import { LangSwitch } from '../ui/LangSwitch';
import s from './Kit.module.css';

/** Hidden page that shows every UI kit component. Not linked from the app. */
export default function Kit() {
  const [sel, setSel] = useState('a');
  const [step, setStep] = useState(1);
  const [seg, setSeg] = useState<'up' | 'hist'>('up');
  const [on, setOn] = useState(true);
  const [sheet, setSheet] = useState(false);
  const toast = useToast();

  return (
    <div className={s.page}>
      <LangSwitch />
      <Logo size="lg" />
      <h1 className="t-display">UI kit</h1>
      <p className="t-body-lg t-ash">Every building block, on the void.</p>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Type</h2>
        <p className="t-heading">Heading 28/32</p>
        <p className="t-heading-sm">Heading small 24</p>
        <p className="t-sub">Subheading 20</p>
        <p className="t-body">Body 16 — calm, confident, quick.</p>
        <p className="t-small t-ash">Small 14 secondary</p>
        <p className="t-mono">MONO 750 ₺ · 30 min · 14:45</p>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Buttons</h2>
        <div className={s.rowWrap}>
          <Button sheen>Primary with sheen</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="quiet">Quiet</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Cards</h2>
        <Card>
          <p className="t-sub">Feature card</p>
          <p className="t-small t-ash">Ink fill and the key ring.</p>
        </Card>
        <Card variant="edge">
          <p className="t-sub">Edge card</p>
        </Card>
        <Card variant="ember" pad="sm">
          <p className="t-small">Ember notice — a coral-tinted surface.</p>
        </Card>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Rows</h2>
        <div role="radiogroup" aria-label="Demo" className={s.stack}>
          <Row icon={<Scissors />} title="Men's cut" description="Clean lines, finished with a hot towel." meta="500 ₺" aside={<Kbd>30 min</Kbd>} selected={sel === 'a'} onSelect={() => setSel('a')} />
          <Row icon={<House />} title="At home" description="I come to you." meta="+200 ₺" selected={sel === 'b'} onSelect={() => setSel('b')} />
          <Row icon={<Store />} title="Disabled" description="Not offered at home." disabled onSelect={() => {}} />
        </div>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Inputs</h2>
        <Input label="Name" placeholder="Your name" />
        <Input label="Email" placeholder="you@example.com" error="This email is already in use." />
        <Textarea label="Address" placeholder="Street, building, flat" optional="Optional" />
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Badges and keys</h2>
        <div className={s.rowWrap}>
          <Badge tone="confirmed">Confirmed</Badge>
          <Badge tone="done">Done</Badge>
          <Badge tone="cancelled">Cancelled</Badge>
          <Badge tone="noshow">No-show</Badge>
          <Badge><Gift /> Free cut</Badge>
          <Kbd>30 min</Kbd>
          <Kbd>3 / 6</Kbd>
        </div>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Stepper</h2>
        <Stepper total={6} current={step} label="Progress" />
        <div className={s.rowWrap}>
          <Button variant="ghost" size="sm" onClick={() => setStep((n) => Math.max(0, n - 1))}>Back</Button>
          <Button size="sm" onClick={() => setStep((n) => Math.min(5, n + 1))}>Next</Button>
        </div>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Segmented, toggle, stats</h2>
        <Segmented label="Bookings" value={seg} onChange={setSeg} options={[{ value: 'up', label: 'Upcoming' }, { value: 'hist', label: 'History' }]} />
        <Toggle checked={on} onChange={setOn} label="Home service" description="Show the home visit option" />
        <div className={s.rowWrap}>
          <Stat value="7" label="Bookings today" />
          <Stat value="4 250 ₺" label="Expected revenue" />
        </div>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Sheet and toast</h2>
        <div className={s.rowWrap}>
          <Button variant="ghost" onClick={() => setSheet(true)}>Open sheet</Button>
          <Button variant="ghost" onClick={() => toast.show('Saved')}>Show toast</Button>
        </div>
        <Sheet open={sheet} onClose={() => setSheet(false)} title="Cancel this booking?" closeLabel="Close">
          <p className="t-small t-ash">The slot goes back on the calendar.</p>
          <Button block onClick={() => setSheet(false)}>Yes, cancel</Button>
          <Button block variant="ghost" onClick={() => setSheet(false)}>Keep it</Button>
        </Sheet>
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Loading and empty</h2>
        <Skeleton h={24} w="60%" />
        <SkeletonList label="Loading" rows={2} />
        <EmptyState icon={<Inbox />} title="Nothing here yet" body="Your bookings will show up here." action={<Button size="sm">Book</Button>} />
      </section>

      <section className={s.group}>
        <h2 className="t-eyebrow t-ash">Icons</h2>
        <div className={s.rowWrap}>
          <CalendarDays /> <User /> <Gift />
        </div>
      </section>
    </div>
  );
}
