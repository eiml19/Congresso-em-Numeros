'use client';

import { CalendarClock } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { resolveActiveLegislatureState } from '@/lib/legislature';

export function LegislatureSelector() {
  const {
    selectedLegislature,
    availableLegislatures,
    selectLegislature,
    catalogLoading,
  } = useAppContext();

  const transitionState = resolveActiveLegislatureState();
  const has58 = availableLegislatures.includes(58);
  const viewing58DuringGrace =
    selectedLegislature === 58 && transitionState.isInGracePeriod;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
          Legislatura
        </span>
        <div
          role="group"
          aria-label="Selecionar legislatura"
          className="inline-flex rounded border border-[#DDD6C7] bg-[#FAF8F3] p-0.5 dark:border-[#273649] dark:bg-[#151F2B]"
        >
          <button
            type="button"
            disabled={catalogLoading}
            onClick={() => void selectLegislature(57)}
            aria-pressed={selectedLegislature === 57}
            className={`cursor-pointer rounded-sm px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
              selectedLegislature === 57
                ? 'bg-[#1A6B70] text-white dark:bg-[#3DA5AC] dark:text-[#0E151D]'
                : 'text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
            }`}
          >
            57.ª (2023–2026)
          </button>
          <button
            type="button"
            disabled={!has58 || catalogLoading}
            onClick={() => has58 && void selectLegislature(58)}
            aria-pressed={selectedLegislature === 58}
            title={
              has58
                ? transitionState.isInGracePeriod
                  ? `Em período de maturação de dados (carência de 90 dias até ${transitionState.gracePeriodEndPtBr})`
                  : 'Alternar para a 58.ª Legislatura (2027–2030)'
                : 'Disponível após o início da 58.ª Legislatura em 01/02/2027'
            }
            className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedLegislature === 58
                ? 'cursor-pointer bg-[#1A6B70] text-white dark:bg-[#3DA5AC] dark:text-[#0E151D]'
                : has58
                  ? 'cursor-pointer text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
                  : 'cursor-not-allowed text-[#A8A29E] dark:text-[#57606A]'
            }`}
          >
            58.ª (2027–2030)
            {!has58 ? ' · em 2027' : ''}
          </button>
        </div>
      </div>

      {viewing58DuringGrace && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-sm border border-[#B4761C]/35 border-l-[3px] border-l-[#B4761C] bg-[#B4761C]/[0.07] px-3 py-2 text-xs text-[#78350F] dark:border-[#DF9F45]/35 dark:border-l-[#DF9F45] dark:bg-[#DF9F45]/[0.10] dark:text-[#FDE68A]"
        >
          <CalendarClock
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <p>
            Você está visualizando a <strong>58.ª Legislatura</strong> ainda
            durante o período de carência de 90 dias (maturação de dados até{' '}
            {transitionState.gracePeriodEndPtBr}). Os indicadores desta base
            podem estar parciais até a consolidação do primeiro trimestre.
          </p>
        </div>
      )}
    </div>
  );
}
