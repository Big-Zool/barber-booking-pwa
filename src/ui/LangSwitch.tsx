import { useI18n, LANGS } from '../i18n';
import { NATIVE, SHORT } from '../i18n/types';
import s from './LangSwitch.module.css';

/** EN / ع / TR / RU pill switch. */
export function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={s.pill} role="radiogroup" aria-label={t.nav.language}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={l === lang}
          aria-label={NATIVE[l]}
          lang={l}
          className={[s.opt, l === lang && s.on].filter(Boolean).join(' ')}
          onClick={() => setLang(l)}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
