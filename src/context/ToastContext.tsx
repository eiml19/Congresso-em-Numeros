'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export interface ToastMessage {
  id: number;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastActionsContextValue {
  showToast: (
    message: string,
    action?: { label: string; onClick: () => void }
  ) => void;
  dismissToast: () => void;
}

const ToastStateContext = createContext<ToastMessage | null>(null);
const ToastActionsContext = createContext<ToastActionsContextValue | undefined>(
  undefined
);

/**
 * Contexto isolado para notificações (Toast):
 * - Consumidores que apenas disparam `showToast` não sofrem re-render quando
 *   o toast aparece ou expira após 3s/5s.
 * - Apenas `ToastNotification` assina `ToastStateContext`.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const showToast = useCallback(
    (message: string, action?: { label: string; onClick: () => void }) => {
      setToast({ id: Date.now(), message, action });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const duration = toast.action ? 5000 : 3000;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, duration);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const actions = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastActionsContext.Provider value={actions}>
      <ToastStateContext.Provider value={toast}>
        {children}
      </ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

export function useToastState(): ToastMessage | null {
  return useContext(ToastStateContext);
}

export function useToastActions(): ToastActionsContextValue {
  const ctx = useContext(ToastActionsContext);
  if (!ctx) {
    throw new Error('useToastActions deve ser usado dentro de ToastProvider.');
  }
  return ctx;
}
