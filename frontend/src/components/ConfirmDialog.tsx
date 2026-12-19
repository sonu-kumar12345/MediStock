import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ShieldAlert, Trash2 } from 'lucide-react';

export interface ConfirmOptions {
  title: string;
  description: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'accent';
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ options, resolve });
    });
  }, []);

  const close = useCallback((result: boolean) => {
    setState((prev) => {
      prev?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, close]);

  const tone = state?.options.tone ?? 'danger';
  const Icon = tone === 'danger' ? Trash2 : tone === 'warning' ? AlertTriangle : ShieldAlert;
  const iconBg =
    tone === 'danger' ? 'var(--danger-soft)' : tone === 'warning' ? 'var(--warning-soft)' : 'var(--accent-soft)';
  const iconColor =
    tone === 'danger' ? 'var(--danger)' : tone === 'warning' ? 'var(--warning)' : 'var(--accent)';
  const confirmStyle: React.CSSProperties =
    tone === 'danger'
      ? {
          background: 'linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)',
          color: '#ffffff',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 10px 24px -10px rgba(225,29,72,0.55)',
        }
      : tone === 'warning'
        ? {
            background: 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)',
            color: '#ffffff',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 10px 24px -10px rgba(217,119,6,0.5)',
          }
        : {};

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      <AnimatePresence>
        {state && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="alertdialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="absolute inset-0 bg-black/45 backdrop-blur-sm"
              onClick={() => close(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="relative w-full max-w-md rounded-3xl liquid-glass-strong p-6 space-y-5"
            >
              <div className="flex items-start gap-4">
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: iconBg, color: iconColor }}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-1.5">
                  <h2 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    {state.options.title}
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {state.options.description}
                  </p>
                  {state.options.detail && (
                    <div
                      className="text-xs font-mono px-3 py-1.5 rounded-xl inline-block mt-1"
                      style={{ background: 'var(--input-bg)', color: 'var(--text-muted)' }}
                    >
                      {state.options.detail}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => close(false)}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold liquid-input hover:opacity-85 transition-opacity"
                >
                  {state.options.cancelLabel || 'Cancel'}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => close(true)}
                  className={`px-5 py-2.5 rounded-full text-xs font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98] ${
                    tone === 'accent' ? 'liquid-btn-primary' : ''
                  }`}
                  style={confirmStyle}
                >
                  {state.options.confirmLabel || 'Confirm'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider');
  return ctx.confirm;
}
