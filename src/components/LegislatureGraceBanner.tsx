'use client';

import { CalendarClock } from 'lucide-react';
import { resolveActiveLegislatureState } from '@/lib/legislature';

export function LegislatureGraceBanner() {
  const state = resolveActiveLegislatureState();
  if (!state.isInGracePeriod || !state.bannerMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/25 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-[#1B2430] dark:border-[#3DA5AC]/30 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.09] dark:text-[#E8EDF2]"
    >
      <CalendarClock
        className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
        aria-hidden="true"
      />
      <p>{state.bannerMessage}</p>
    </div>
  );
}
