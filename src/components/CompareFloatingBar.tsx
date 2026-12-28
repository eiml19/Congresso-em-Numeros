'use client';

import { Link } from 'next-view-transitions';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { MAX_COMPARE, useAppContext } from '@/context/AppContext';
import { getParliamentariansByIds } from '@/services/parliamentApi';

export function CompareFloatingBar() {
  const pathname = usePathname();
  const { compareIds, toggleCompare, clearCompare, parliamentarians } =
    useAppContext();

  const selected = getParliamentariansByIds(compareIds, parliamentarians);

  if (selected.length === 0 || pathname.startsWith('/comparar')) {
    return null;
  }

  return (
    <div className="vt-comparator-bar fixed inset-x-0 bottom-0 z-30 border-t-2 border-t-[#2A8C92] bg-[#16324F] px-4 py-3 text-white shadow-lg dark:border-t-[#3DA5AC] dark:bg-[#151F2B]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold tracking-wide text-[#F4F7FA] uppercase">
            Comparador ({selected.length}/{MAX_COMPARE})
          </span>
          {selected.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#34608C] bg-[#22466B] py-1 pr-1.5 pl-2.5 text-xs font-medium text-white dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#E8EDF2]"
            >
              <span className="max-w-[160px] truncate">{p.nome}</span>
              <button
                type="button"
                onClick={() => toggleCompare(p.id)}
                aria-label={`Remover ${p.nome} da comparação`}
                className="cursor-pointer rounded-sm p-0.5 text-white/75 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={clearCompare}
            className="cursor-pointer text-xs font-medium text-[#F4F7FA]/80 underline underline-offset-2 transition-colors hover:text-white"
          >
            Limpar
          </button>
          <Link
            href="/comparar"
            className="inline-flex items-center rounded bg-[#C46D29] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#D67B33] dark:bg-[#E39652] dark:text-[#0E151D] dark:hover:bg-[#ECA86B]"
          >
            Comparar lado a lado →
          </Link>
        </div>
      </div>
    </div>
  );
}
