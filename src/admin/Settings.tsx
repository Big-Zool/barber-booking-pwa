import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useI18n } from '../i18n';
import { useData } from '../data/context';
import type { Hours, Settings as SettingsT } from '../data/types';
import { badHoursDay, LIMITS } from '../data/rules';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select, Textarea } from '../ui/Field';
import { Toggle } from '../ui/Controls';
import { SkeletonList } from '../ui/Feedback';
import { useToast } from '../ui/Toast';
import s from './Admin.module.css';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const STEPS = [5, 10, 15, 20, 30, 45, 60];

export default function Settings() {
  const { t, f } = useI18n();
  const { api, pub, reloadPublic } = useData();
  const toast = useToast();
  const [hours, setHours] = useState<Hours[] | null>(null);
  const [v, setV] = useState<SettingsT | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<number | null>(null);

  useEffect(() => {
    if (pub && !v) {
      setV({ ...pub.settings });
      setHours(pub.hours.map((h) => ({ ...h })));
    }
  }, [pub, v]);

  if (!v || !hours) return <SkeletonList rows={6} h={64} label={t.common.loading} />;

  const set = <K extends keyof SettingsT>(k: K, val: SettingsT[K]) => setV((x) => (x ? { ...x, [k]: val } : x));
  // clamped to what the database accepts, so a save can never fail on a range check
  const num =
    (k: keyof SettingsT, min = 0, max = 1_000_000) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      set(k, Math.min(max, Math.max(min, Math.round(Number(e.target.value) || 0))) as never);
  const TIME = /^\d\d:\d\d/;
  const setDay = (wd: number, patch: Partial<Hours>) => {
    setBad(null);
    setHours((hs) => hs!.map((h) => (h.weekday === wd ? { ...h, ...patch } : h)));
  };

  async function save() {
    // a closed day with leftover odd times goes back to defaults, so a hidden value can never block saving
    const clean = hours!.map((h) => (h.is_open || badHoursDay([h]) === null ? h : { ...h, open_time: '08:00', close_time: '21:00' }));
    const wrong = badHoursDay(clean);
    if (wrong !== null) {
      setBad(wrong);
      return;
    }
    setBusy(true);
    try {
      await api.saveHours(clean);
      setHours(clean);
      await api.saveSettings({ ...v!, instagram: v!.instagram.replace(/^@/, '').trim() });
      await reloadPublic();
      toast.show(t.admin.settings.saved);
    } catch {
      toast.show(t.common.error, 'error');
      // hours and settings are two writes: show whatever did land
      void reloadPublic();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={s.page}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h1 className="t-heading">{t.admin.settings.title}</h1>
      <div className={s.settingsGrid}>
        <Card>
          <h2 className={`t-sub ${s.cardHead}`}>{t.admin.settings.hours}</h2>
          <ul className={s.hoursList}>
            {WEEK.map((wd) => {
              const h = hours.find((x) => x.weekday === wd)!;
              return (
                <li key={wd} className={s.hourRow}>
                  <Toggle checked={h.is_open} onChange={(x) => setDay(wd, { is_open: x })} label={<span className={s.hourDay}>{f.weekday(wd)}</span>} />
                  <span />
                  {h.is_open ? (
                    <div className={s.hourTimes}>
                      <Input label={t.admin.settings.from} type="time" step={300} value={h.open_time} onChange={(e) => setDay(wd, { open_time: e.target.value })} />
                      <Input
                        label={t.admin.settings.to}
                        type="time"
                        step={300}
                        value={h.close_time}
                        error={bad === wd ? (TIME.test(h.open_time) && TIME.test(h.close_time) ? t.admin.settings.badHours : t.admin.settings.badTime) : undefined}
                        onChange={(e) => setDay(wd, { close_time: e.target.value })}
                      />
                    </div>
                  ) : (
                    <span className={s.hourClosed}>{t.home.closed}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <div className={s.side}>
          <Card className={s.stack}>
            <h2 className="t-sub">{t.admin.settings.homeSection}</h2>
            <Toggle checked={v.home_enabled} onChange={(x) => set('home_enabled', x)} label={t.admin.settings.homeEnabled} description={t.admin.settings.homeEnabledDesc} />
            <div className={s.formRow}>
              <Input label={t.admin.settings.travelFee} type="number" inputMode="numeric" min={0} step={10} value={v.travel_fee} onChange={num('travel_fee')} />
              <Input label={t.admin.settings.homeBuffer} type="number" inputMode="numeric" min={0} step={5} value={v.home_buffer_min} max={LIMITS.home_buffer_min[1]} onChange={num('home_buffer_min', ...LIMITS.home_buffer_min)} />
            </div>
          </Card>

          <Card className={s.stack}>
            <h2 className="t-sub">{t.admin.settings.rulesSection}</h2>
            <Select label={t.admin.settings.slotStep} value={v.slot_step_min} onChange={(e) => set('slot_step_min', Number(e.target.value))}>
              {STEPS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
            <div className={s.formRow}>
              <Input label={t.admin.settings.daysAhead} type="number" inputMode="numeric" min={1} max={LIMITS.days_ahead[1]} value={v.days_ahead} onChange={num('days_ahead', ...LIMITS.days_ahead)} />
              <Input label={t.admin.settings.loyaltyTarget} type="number" inputMode="numeric" min={1} max={LIMITS.loyalty_target[1]} value={v.loyalty_target} onChange={num('loyalty_target', ...LIMITS.loyalty_target)} />
            </div>
          </Card>
        </div>

        <Card className={s.stack}>
          <h2 className="t-sub">{t.admin.settings.studioSection}</h2>
          <Input label={t.admin.settings.barberName} value={v.barber_name} onChange={(e) => set('barber_name', e.target.value)} />
          <Textarea label={t.admin.settings.bio} rows={3} value={v.bio} onChange={(e) => set('bio', e.target.value)} />
          <Input label={t.admin.settings.address} value={v.studio_address} onChange={(e) => set('studio_address', e.target.value)} />
          <div className={s.formRow}>
            <Input label={t.admin.settings.city} value={v.city} onChange={(e) => set('city', e.target.value)} />
            <Input label={t.admin.settings.instagram} dir="ltr" value={v.instagram} onChange={(e) => set('instagram', e.target.value)} />
          </div>
          <Input label={t.admin.settings.phone} type="tel" dir="ltr" value={v.phone} onChange={(e) => set('phone', e.target.value)} />
        </Card>
      </div>
      <div className={s.saveBar}>
        <Button type="submit" loading={busy} icon={<Save />}>
          {t.admin.settings.save}
        </Button>
      </div>
    </form>
  );
}
