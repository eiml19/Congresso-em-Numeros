'use client';

import { Download } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { downloadParliamentariansCsv } from '@/lib/exportData';

export function ExportFullDatasetButton() {
  const { parliamentarians, selectedLegislature, showToast } = useAppContext();

  const handleDownloadCsv = () => {
    downloadParliamentariansCsv(
      parliamentarians,
      `congresso-em-numeros-leg${selectedLegislature}-completo.csv`
    );
    showToast(
      `Base completa (${parliamentarians.length} registros) exportada em CSV.`
    );
  };

  return (
    <button
      type="button"
      onClick={handleDownloadCsv}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#1A6B70] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#1A6B70] transition-colors hover:bg-[#1A6B70] hover:text-white dark:border-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#3DA5AC] dark:hover:bg-[#3DA5AC] dark:hover:text-[#0E151D]"
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Baixar base completa (CSV)</span>
    </button>
  );
}
