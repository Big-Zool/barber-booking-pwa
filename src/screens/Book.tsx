import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Car, Check, Gift, Scissors, Store } from 'lucide-react';
import { useI18n, fill, localized } from '../i18n';
import { useData } from '../data/context';
import { errorCode, type ErrorCode } from '../data/types';
import { useAsync } from '../lib/useAsync';
import { computeSlots, MIN_LEAD_MIN } from '../lib/slots';
import { useNow } from '../lib/useNow';
import { MAX_ACTIVE_BOOKINGS } from '../data/rules';
import { dayKey, localMinutes, nextDays, weekdayOf } from '../lib/time';
import { spawnRipple } from '../lib/motion';
import { Stepper } from '../ui/Stepper';
import { Row } from '../ui/Row';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Kbd } from '../ui/Badge';
import { Textarea } from '../ui/Field';
import { Toggle } from '../ui/Controls';
import { EmptyState, Skeleton, SkeletonList } from '../ui/Feedback';
import { useVTNavigate } from '../ui/VTLink';
import { AuthForm } from './AuthForm';
import { Summary } from './book/Summary';
import { EMPTY_DRAFT, LAST_BOOKING_KEY, stepsFor, useDraft, type Draft, type StepKey } from './book/draft';
import s from './Book.module.css';

const ADVANCE_MS = 260;

export default function Book() {
  const { t, f, lang } = useI18n();
  const { api, user, pub } = useData();
  const [params, setParams] = useSearchParams();
  const go = useVTNavigate();
  const [draft, setDraft, clearDraft] = useDraft();
  const [motion, setMotion] = useState<'forward' | 'back'>('forward');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const advanceTimer = useRef<number>();

  const settings = pub?.settings;
  const services = useMemo(() => pub?.services ?? [], [pub]);
  const steps = stepsFor(draft.mode);
  const stepIndex = Math.min(draft.step, steps.length - 1);
  const step: StepKey = steps[stepIndex]!;
  const service = services.find((x) => x.id === draft.serviceId);
  // a clock that ticks every minute, so "today" and the 30-minute cut-off stay true in a tab left open
  const now = useNow();
  const today = dayKey(now);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only the calendar day matters here
  const days = useMemo(() => (settings ? nextDays(settings.days_ahead, now) : []), [settings, today]);

  // "I come to you" lands here with ?mode=home: preselect and skip the first step.
  useEffect(() => {
    if (!settings) return;
    const m = params.get('mode');
    if (m === 'home' || m === 'studio') {
      if (m === 'home' && !settings.home_enabled) return;
      setDraft({ ...EMPTY_DRAFT, mode: m, step: 1 });
      params.delete('mode');
      setParams(params, { replace: true });
    }
  }, [settings, params, setParams, setDraft]);

  // Drop restored choices that are no longer valid (service hidden, day out of range).
  useEffect(() => {
    if (!pub) return;
    setDraft((d) => {
      let n = d;
      if (n.serviceId && !services.some((x) => x.id === n.serviceId)) n = { ...n, serviceId: null, slot: null, step: Math.min(n.step, 1) };
      if (n.day && !days.includes(n.day)) n = { ...n, day: null, slot: null, step: Math.min(n.step, 2) };
      if (n.slot && Date.parse(n.slot) < Date.now() + MIN_LEAD_MIN * 60_000) n = { ...n, slot: null, step: Math.min(n.step, 3) };
      if (n.mode === 'home' && settings && !settings.home_enabled) n = { ...EMPTY_DRAFT };
      return n;
    });
  }, [pub, services, days, settings, setDraft]);

  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);

  function goTo(i: number, keepError = false) {
    window.clearTimeout(advanceTimer.current);
    setMotion(i >= stepIndex ? 'forward' : 'back');
    if (!keepError) setError(null);
    setDraft((d) => ({ ...d, step: i }));
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }
  /** Select, let the pop play, then move on. */
  function pick(patch: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...patch }));
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => goTo(stepIndex + 1), ADVANCE_MS);
  }

  // time step data
  const busyQ = useAsync(() => (draft.day && step === 'time' ? api.getBusy(draft.day) : Promise.resolve(null)), [draft.day, step]);
  const slots = useMemo(() => {
    if (!busyQ.data || !draft.day || !service || !settings || !pub) return null;
    return computeSlots({
      day: draft.day,
      hours: pub.hours.find((h) => h.weekday === weekdayOf(draft.day!)),
      stepMin: settings.slot_step_min,
      durationMin: service.duration_min,
      bufferMin: draft.mode === 'home' ? settings.home_buffer_min : 0,
      busy: busyQ.data.map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) })),
      now,
    });
  }, [busyQ.data, draft.day, draft.mode, service, settings, pub, now]);

  const loyalty = useAsync(() => (user ? api.loyalty() : Promise.resolve(null)), [user?.id]);
  const rewardOk = !!loyalty.data?.available;

  async function confirm() {
    if (!service || !draft.slot || !draft.mode || !settings) return;
    setBusy(true);
    setError(null);
    try {
      const useReward = draft.useReward && rewardOk;
      const b = await api.book({
        service_id: service.id,
        mode: draft.mode,
        starts_at: draft.slot,
        address: draft.mode === 'home' ? draft.address : null,
        note: draft.note || null,
        use_reward: useReward,
      });
      sessionStorage.setItem(
        LAST_BOOKING_KEY,
        JSON.stringify({ ...b, service: { id: service.id, name_en: service.name_en, name_ar: service.name_ar, name_tr: service.name_tr, name_ru: service.name_ru, duration_min: service.duration_min } }),
      );
      clearDraft();
      go('/confirmed', { replace: true });
    } catch (e) {
      const c: ErrorCode = errorCode(e);
      if (c === 'slot_taken' || c === 'in_past') {
        // back to the time step, keeping the reason on screen
        setDraft((d) => ({ ...d, slot: null }));
        goTo(steps.indexOf('time'), true);
        void busyQ.reload();
      }
      setError(fill((t.book.errors as Record<string, string>)[c] ?? t.common.error, { n: MAX_ACTIVE_BOOKINGS }));
    } finally {
      setBusy(false);
    }
  }

  if (!pub || !settings) {
    return (
      <div className={s.page}>
        <Skeleton h={24} />
        <Skeleton h={32} w="60%" />
        <SkeletonList rows={3} label={t.common.loading} />
      </div>
    );
  }

  const stepLabels = steps.map((k) => t.book.steps[k]);
  const chips: { label: string; to: number }[] = [];
  if (stepIndex > 0 && draft.mode) chips.push({ label: draft.mode === 'home' ? t.common.home : t.common.studio, to: 0 });
  if (stepIndex > 1 && service) chips.push({ label: localized(service, 'name', lang), to: 1 });
  if (stepIndex > 2 && draft.day) {
    const c = f.dayChip(draft.day);
    chips.push({ label: `${c.weekday} ${c.day} ${c.month}`, to: 2 });
  }
  if (stepIndex > 3 && draft.slot) chips.push({ label: f.time(Date.parse(draft.slot)), to: 3 });

  const price = service ? (draft.useReward && rewardOk ? 0 : service.price) : 0;
  const travel = draft.mode === 'home' ? settings.travel_fee : 0;

  return (
    <div className={s.page}>
      <div className={s.top}>
        <div className={s.counter}>
          <h1 className="t-eyebrow t-ash">{t.book.title}</h1>
          <Kbd dir="ltr">
            {stepIndex + 1} / {steps.length}
          </Kbd>
        </div>
        <Stepper total={steps.length} current={stepIndex} labels={stepLabels} label={t.book.progress} />
        {stepIndex > 0 && (
          <div className={s.nav}>
            <Button variant="ghost" size="sm" onClick={() => goTo(stepIndex - 1)} icon={<ArrowLeft className="flip-rtl" />}>
              {t.common.back}
            </Button>
            <ul className={s.chips} aria-label={t.book.choices}>
              {chips.map((c) => (
                <li key={c.to}>
                  <button type="button" className={s.chip} onClick={() => goTo(c.to)}>
                    <span>{c.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <section key={step} className={`${s.step} ${motion === 'forward' ? 'step-forward' : 'step-back'}`} aria-labelledby="step-title">
        <h2 id="step-title" ref={headingRef} tabIndex={-1} className="t-heading-sm">
          {step === 'where' && t.book.whereTitle}
          {step === 'service' && t.book.serviceTitle}
          {step === 'day' && t.book.dayTitle}
          {step === 'time' && t.book.timeTitle}
          {step === 'address' && t.book.addressTitle}
          {step === 'confirm' && t.book.confirmTitle}
        </h2>

        {error && step !== 'address' && (
          <Card variant="ember" pad="sm" role="alert">
            <p className="t-small">{error}</p>
          </Card>
        )}

        {step === 'where' && (
          <div role="radiogroup" aria-labelledby="step-title" className={s.list}>
            <Row
              icon={<Store />}
              title={t.book.studio}
              description={fill(t.book.studioDesc, { city: settings.city })}
              selected={draft.mode === 'studio'}
              onSelect={() => pick({ mode: 'studio', serviceId: draft.mode === 'studio' ? draft.serviceId : null, slot: null })}
            />
            <Row
              icon={<Car />}
              title={t.book.home}
              description={t.book.homeDesc}
              meta={settings.home_enabled ? `+${f.price(settings.travel_fee)}` : undefined}
              note={settings.home_enabled ? undefined : t.book.homeOff}
              disabled={!settings.home_enabled}
              selected={draft.mode === 'home'}
              onSelect={() =>
                pick({
                  mode: 'home',
                  serviceId: services.find((x) => x.id === draft.serviceId)?.home_ok ? draft.serviceId : null,
                  slot: null,
                })
              }
            />
          </div>
        )}

        {step === 'service' && (
          <div role="radiogroup" aria-labelledby="step-title" className={s.list}>
            {services.map((svc) => {
              const blocked = draft.mode === 'home' && !svc.home_ok;
              return (
                <Row
                  key={svc.id}
                  icon={<Scissors />}
                  title={localized(svc, 'name', lang)}
                  description={localized(svc, 'desc', lang)}
                  note={blocked ? t.book.notAtHome : undefined}
                  meta={f.price(svc.price)}
                  aside={<Kbd>{fill(t.common.minutes, { n: svc.duration_min })}</Kbd>}
                  disabled={blocked}
                  selected={draft.serviceId === svc.id}
                  onSelect={() => pick({ serviceId: svc.id, slot: null })}
                />
              );
            })}
          </div>
        )}

        {step === 'day' && (
          <div className={s.days} role="radiogroup" aria-labelledby="step-title">
            {days.map((d, i) => {
              const h = pub.hours.find((x) => x.weekday === weekdayOf(d));
              const closed = !h?.is_open;
              const c = f.dayChip(d);
              const on = draft.day === d;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`${f.dayLong(d)}${closed ? ` — ${t.book.closed}` : ''}`}
                  disabled={closed}
                  className={['ripple-host', s.day, on && s.dayOn, closed && s.dayClosed].filter(Boolean).join(' ')}
                  onPointerDown={closed ? undefined : spawnRipple}
                  onClick={() => pick({ day: d, slot: null })}
                >
                  <span className={s.dayWd}>{i === 0 ? t.book.today : c.weekday}</span>
                  <span className={s.dayNum}>{c.day}</span>
                  <span className={s.dayMon}>{closed ? t.book.closed : c.month}</span>
                  {on && <span className={s.dayCheck} aria-hidden><Check strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
        )}

        {step === 'time' && (
          <>
            {busyQ.loading || !slots ? (
              <div className={s.slotGrid}>
                {Array.from({ length: 12 }, (_, i) => (
                  <Skeleton key={i} h={44} />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <EmptyState
                title={t.book.noSlotsTitle}
                body={t.book.noSlotsBody}
                action={
                  <Button size="sm" variant="ghost" onClick={() => goTo(2)}>
                    {t.book.otherDay}
                  </Button>
                }
              />
            ) : (
              <div className={s.hours} role="radiogroup" aria-labelledby="step-title">
                {groupByHour(slots).map(([hour, xs]) => (
                  <div key={hour} className={s.hourGroup}>
                    <p className={`t-mono t-ash ${s.hourLabel}`}>{f.time(xs[0]! - (localMinutes(xs[0]!) % 60) * 60_000)}</p>
                    <div className={s.slotGrid}>
                      {xs.map((ms) => {
                        const iso = new Date(ms).toISOString();
                        const on = draft.slot === iso;
                        return (
                          <button
                            key={ms}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            className={['ripple-host', s.slot, on && s.slotOn].filter(Boolean).join(' ')}
                            onPointerDown={spawnRipple}
                            onClick={() => pick({ slot: iso })}
                          >
                            {f.time(ms)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {step === 'address' && (
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.address.trim()) {
                setError(t.book.addressRequired);
                return;
              }
              goTo(stepIndex + 1);
            }}
            noValidate
          >
            <Textarea
              label={t.book.addressLabel}
              placeholder={t.book.addressPlaceholder}
              value={draft.address}
              autoComplete="street-address"
              required
              error={error && !draft.address.trim() ? t.book.addressRequired : undefined}
              onChange={(e) => {
                setError(null);
                setDraft((d) => ({ ...d, address: e.target.value }));
              }}
            />
            <Textarea
              label={t.book.noteLabel}
              optional={t.common.optional}
              placeholder={t.book.notePlaceholder}
              value={draft.note}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            />
            <Button type="submit" block>
              {t.common.continue}
            </Button>
          </form>
        )}

        {step === 'confirm' && service && draft.slot && draft.mode && (
          <>
            <Card large>
              <Summary
                data={{
                  service: localized(service, 'name', lang),
                  start: Date.parse(draft.slot),
                  mode: draft.mode,
                  address: draft.mode === 'home' ? draft.address : null,
                  price,
                  travelFee: travel,
                  rewardUsed: draft.useReward && rewardOk,
                }}
                extra={
                  rewardOk ? (
                    <div className={s.reward}>
                      <Gift aria-hidden className={s.rewardIcon} />
                      <Toggle
                        checked={draft.useReward}
                        onChange={(v) => setDraft((d) => ({ ...d, useReward: v }))}
                        label={t.book.useReward}
                        description={t.book.useRewardDesc}
                      />
                    </div>
                  ) : null
                }
              />
            </Card>
            {user ? (
              <Button block onClick={confirm} loading={busy}>
                {t.book.confirm}
              </Button>
            ) : (
              <Card large className={s.auth}>
                <p className="t-small t-ash">{t.book.authNote}</p>
                <AuthForm initialMode="signup" />
              </Card>
            )}
          </>
        )}

        {/* keyboard and returning users: continue without re-picking */}
        {step !== 'address' && step !== 'confirm' && canContinue(step, draft) && (
          <Button variant="ghost" block onClick={() => goTo(stepIndex + 1)}>
            {t.common.continue}
          </Button>
        )}
      </section>
    </div>
  );
}

function canContinue(step: StepKey, d: Draft): boolean {
  if (step === 'where') return !!d.mode;
  if (step === 'service') return !!d.serviceId;
  if (step === 'day') return !!d.day;
  if (step === 'time') return !!d.slot;
  return false;
}

function groupByHour(slots: number[]): [number, number[]][] {
  const m = new Map<number, number[]>();
  for (const ms of slots) {
    const h = Math.floor(localMinutes(ms) / 60);
    const arr = m.get(h) ?? [];
    arr.push(ms);
    m.set(h, arr);
  }
  return [...m.entries()];
}
