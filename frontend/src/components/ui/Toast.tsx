import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastContext, type ToastTone } from '../../lib/toast';

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
};

const toneStyles: Record<ToastTone, { className: string; icon: typeof Info }> = {
  success: { className: 'border-secondary/35 bg-[#10231f] text-[#d9fff7]', icon: CheckCircle2 },
  error: { className: 'border-error/35 bg-[#2a1414] text-[#ffe1dd]', icon: AlertCircle },
  info: { className: 'border-primary/35 bg-[#0f2231] text-[#dcf2ff]', icon: Info },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      counter.current += 1;
      const id = counter.current;
      setToasts((current) => [...current, { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[80] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const config = toneStyles[toast.tone];
          const Icon = config.icon;
          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md ${config.className}`}
            >
              <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="min-w-0 flex-1 break-words leading-relaxed">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Cerrar notificación"
                className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-current/80 transition-colors hover:bg-white/10 hover:text-current"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
