'use client';

import { X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAppContext } from '@/context/AppContext';
import { useToastActions, useToastState } from '@/context/ToastContext';

export function ToastNotification() {
  const pathname = usePathname();
  const { compareIds } = useAppContext();
  const toast = useToastState();
  const { dismissToast } = useToastActions();

  if (!toast) return null;

  const hasFloatingBar =
    compareIds.length > 0 && !pathname.startsWith('/comparar');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`fixed right-4 left-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-sm border border-[#1B2430] bg-[#1B2430] px-4 py-3 text-xs text-white shadow-sm sm:right-6 sm:left-auto dark:border-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#E8EDF2] ${
        hasFloatingBar ? 'bottom-20 sm:bottom-16' : 'bottom-4 sm:bottom-6'
      }`}
    >
      <p className="leading-snug">{toast.message}</p>

      <div className="flex shrink-0 items-center gap-2">
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              dismissToast();
            }}
            className="cursor-pointer rounded-sm border border-white/30 px-2.5 py-1 font-medium text-[#52B8BF] transition-colors hover:bg-[#FAF8F3]/10 dark:border-[#3DA5AC]/40 dark:text-[#3DA5AC]"
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Fechar notificação"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm text-[#94A3B8] transition-colors hover:bg-[#FAF8F3]/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
