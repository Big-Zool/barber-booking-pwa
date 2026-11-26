import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useI18n, fill, localized, LANGS } from '../i18n';
import { NATIVE, type Lang } from '../i18n/types';
import { useData } from '../data/context';
import type { Service, ServiceInput } from '../data/types';
import { useAsync } from '../lib/useAsync';
import { LIMITS } from '../data/rules';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Badge, Kbd } from '../ui/Badge';
import { Input, Textarea } from '../ui/Field';
import { Toggle } from '../ui/Controls';
import { SkeletonList } from '../ui/Feedback';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import s from './Admin.module.css';

const BLANK: ServiceInput = {
  name_en: '',
  name_ar: '',
  name_tr: '',
  name_ru: '',
  desc_en: '',
  desc_ar: '',
  desc_tr: '',
  desc_ru: '',
  price: 500,
  duration_min: 30,
  home_ok: true,
  active: true,
};

export default function Services() {
  const { t, f, lang } = useI18n();
  const { api, reloadPublic } = useData();
  const toast = useToast();
  const q = useAsync(() => api.listServices({ includeInactive: true }), []);
  const [editing, setEditing] = useState<ServiceInput | null>(null);

  const list = q.data ?? [];

  async function move(i: number, d: -1 | 1) {
    const next = list.slice();
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    q.setData(() => next.map((x, k) => ({ ...x, sort: k + 1 })));
    try {
      await api.reorderServices(next.map((x) => x.id));
      void reloadPublic();
    } catch {
      toast.show(t.common.error, 'error');
      void q.reload();
    }
  }

  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className="t-heading">{t.admin.services.title}</h1>
        <Button size="sm" icon={<Plus />} onClick={() => setEditing({ ...BLANK })}>
          {t.admin.services.add}
        </Button>
      </div>

      {q.loading && !q.data ? (
        <SkeletonList rows={6} h={72} label={t.common.loading} />
      ) : (
        <ul className={s.stack}>
          {list.map((svc, i) => (
            <Card as="li" key={svc.id} pad="sm" className={s.svc}>
              <div className={s.svcText}>
                <span className={s.svcName}>{localized(svc, 'name', lang)}</span>
                <span className={s.svcMeta}>
                  <span>{f.price(svc.price)}</span>
                  <Kbd>{fill(t.common.minutes, { n: svc.duration_min })}</Kbd>
                  {!svc.home_ok && <Badge>{t.book.studioOnly}</Badge>}
                  {!svc.active && <Badge tone="cancelled">{t.admin.services.hidden}</Badge>}
                </span>
              </div>
              <div className={s.svcTools}>
                <button type="button" className={s.iconBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${t.admin.services.moveUp}: ${localized(svc, 'name', lang)}`}>
                  <ArrowUp />
                </button>
                <button
                  type="button"
                  className={s.iconBtn}
                  onClick={() => move(i, 1)}
                  disabled={i === list.length - 1}
                  aria-label={`${t.admin.services.moveDown}: ${localized(svc, 'name', lang)}`}
                >
                  <ArrowDown />
                </button>
                <button type="button" className={s.iconBtn} onClick={() => setEditing({ ...svc })} aria-label={`${t.common.edit}: ${localized(svc, 'name', lang)}`}>
                  <Pencil />
                </button>
              </div>
            </Card>
          ))}
        </ul>
      )}

      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? t.admin.services.editTitle : t.admin.services.newTitle}
        closeLabel={t.common.close}
      >
        {editing && (
          <ServiceEditor
            initial={editing}
            onSaved={async (saved, deleted) => {
              setEditing(null);
              await q.reload();
              void reloadPublic();
              toast.show(deleted ? t.admin.services.deleted : t.common.saved);
              void saved;
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function ServiceEditor({ initial, onSaved }: { initial: ServiceInput; onSaved: (s: Service | null, deleted: boolean) => void }) {
  const { t } = useI18n();
  const { api } = useData();
  const toast = useToast();
  const [v, setV] = useState<ServiceInput>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ServiceInput>(k: K, val: ServiceInput[K]) => setV((x) => ({ ...x, [k]: val }));

  async function save() {
    if (!v.name_en.trim()) {
      setErr(t.admin.services.nameRequired);
      return;
    }
    setBusy(true);
    try {
      const saved = await api.saveService({
        ...v,
        price: Math.max(0, Math.round(Number(v.price) || 0)),
        duration_min: Math.min(LIMITS.duration[1], Math.max(LIMITS.duration[0], Math.round(Number(v.duration_min) || 30))),
      });
      onSaved(saved, false);
    } catch {
      toast.show(t.common.error, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (confirmDelete && v.id) {
    return (
      <>
        <p className="t-body t-ash">{t.admin.services.deleteBody}</p>
        <Button
          block
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api.deleteService(v.id!);
              onSaved(null, true);
            } catch {
              toast.show(t.common.error, 'error');
              setBusy(false);
            }
          }}
        >
          {t.admin.services.deleteTitle}
        </Button>
        <Button block variant="ghost" onClick={() => setConfirmDelete(false)}>
          {t.common.cancel}
        </Button>
      </>
    );
  }

  return (
    <form
      className={s.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className={s.langGrid}>
        {LANGS.map((l: Lang) => (
          <Input
            key={l}
            label={`${t.admin.services.name} · ${NATIVE[l]}`}
            lang={l}
            dir={l === 'ar' ? 'rtl' : 'ltr'}
            value={v[`name_${l}`]}
            error={l === 'en' && err ? err : undefined}
            onChange={(e) => {
              setErr(null);
              set(`name_${l}`, e.target.value);
            }}
          />
        ))}
      </div>
      <div className={s.langGrid}>
        {LANGS.map((l: Lang) => (
          <Textarea
            key={l}
            label={`${t.admin.services.desc} · ${NATIVE[l]}`}
            lang={l}
            dir={l === 'ar' ? 'rtl' : 'ltr'}
            rows={2}
            value={v[`desc_${l}`]}
            onChange={(e) => set(`desc_${l}`, e.target.value)}
          />
        ))}
      </div>
      <div className={s.formRow}>
        <Input label={t.admin.services.price} type="number" inputMode="numeric" min={0} step={10} value={v.price} onChange={(e) => set('price', Number(e.target.value))} />
        <Input
          label={t.admin.services.duration}
          type="number"
          inputMode="numeric"
          min={LIMITS.duration[0]}
          max={LIMITS.duration[1]}
          step={5}
          value={v.duration_min}
          onChange={(e) => set('duration_min', Number(e.target.value))}
        />
      </div>
      <Toggle checked={v.active} onChange={(x) => set('active', x)} label={t.admin.services.active} description={t.admin.services.activeDesc} />
      <Toggle checked={v.home_ok} onChange={(x) => set('home_ok', x)} label={t.admin.services.homeOk} description={t.admin.services.homeOkDesc} />
      <div className={s.sheetActions}>
        <Button type="submit" block loading={busy}>
          {t.common.save}
        </Button>
        {v.id && (
          <Button variant="quiet" block icon={<Trash2 />} className={s.danger} onClick={() => setConfirmDelete(true)}>
            {t.common.delete}
          </Button>
        )}
      </div>
    </form>
  );
}
