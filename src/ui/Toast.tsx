import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CircleCheck, CircleAlert } from 'lucide-react';
import s from './Toast.module.css';

type Toast = { id: number; text: string; tone: 'ok' | 'error' };
type Ctx = { show: (text: string, tone?: Toast['tone']) => void };

const ToastCtx = createContext<Ctx>({ show: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const show = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3600);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      {createPortal(
        <div className={s.stack} role="status" aria-live="polite">
          {items.map((t) => (
            <div key={t.id} className={[s.toast, s[t.tone]].join(' ')}>
              {t.tone === 'ok' ? <CircleCheck aria-hidden /> : <CircleAlert aria-hidden />}
              <span>{t.text}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
