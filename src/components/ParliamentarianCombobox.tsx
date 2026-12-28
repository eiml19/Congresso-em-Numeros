'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { getHouseLabel } from '@/lib/scoring';
import { Parliamentarian } from '@/types/parliament';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';

interface ParliamentarianComboboxProps {
  slotIndex: number;
  selected?: Parliamentarian;
  options: Parliamentarian[];
  color: string;
  isDark: boolean;
  onSelect: (id: string) => void;
}

function normalizeQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ParliamentarianCombobox({
  slotIndex,
  selected,
  options,
  color,
  isDark,
  onSelect,
}: ParliamentarianComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);
    if (!q) return options.slice(0, 40);
    return options
      .filter((c) =>
        normalizeQuery(`${c.nome} ${c.partido} ${c.uf}`).includes(q)
      )
      .slice(0, 40);
  }, [options, query]);

  const handleOpenSearch = () => {
    setOpen(true);
    setQuery('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div
      ref={containerRef}
      className="relative min-w-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-2.5 dark:border-[#273649] dark:bg-[#151F2B]"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: selected
                ? color
                : isDark
                  ? '#273649'
                  : '#DDD6C7',
            }}
          />
          <span>Parlamentar {slotIndex + 1}</span>
        </span>
        {selected && !open && (
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={handleOpenSearch}
              className="cursor-pointer font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
            >
              Trocar
            </button>
            <button
              type="button"
              onClick={() => onSelect('')}
              aria-label={`Remover ${selected.nome} da comparação`}
              className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm text-[#57606A] hover:bg-[#ECE7DC] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:bg-[#273649] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {selected && !open ? (
        <button
          type="button"
          onClick={handleOpenSearch}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-1 py-0.5 text-left transition-colors hover:bg-[#ECE7DC]/70 dark:hover:bg-[#1D2A3A]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ParliamentarianAvatar
              nome={selected.nome}
              avatarUrl={selected.avatarUrl}
              size="sm"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {selected.nome}
              </div>
              <div className="truncate text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                {selected.partido}-{selected.uf} ·{' '}
                {getHouseLabel(selected.casa)}
              </div>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[#57606A] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls={`combobox-list-${slotIndex}`}
            aria-label={`Buscar e selecionar parlamentar ${slotIndex + 1}`}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={
              selected
                ? `Trocar ${selected.nome}...`
                : 'Digite nome, partido ou UF...'
            }
            className="w-full rounded border border-[#DDD6C7] bg-[#F4F1EA] py-1.5 pr-3 pl-8 text-xs text-[#1B2430] placeholder:text-[#57606A] focus:border-[#1A6B70] focus:bg-[#FAF8F3] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2] dark:focus:border-[#3DA5AC]"
          />
        </div>
      )}

      {open && (
        <ul
          id={`combobox-list-${slotIndex}`}
          role="listbox"
          aria-label={`Opções de parlamentar ${slotIndex + 1}`}
          className="absolute right-0 left-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] py-1 shadow-md dark:border-[#273649] dark:bg-[#151F2B]"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Nenhum parlamentar encontrado.
            </li>
          ) : (
            filtered.map((candidate) => {
              const isCurrent = selected?.id === candidate.id;
              return (
                <li key={candidate.id} role="option" aria-selected={isCurrent}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(candidate.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left transition-colors ${
                      isCurrent
                        ? 'bg-[#ECE7DC] dark:bg-[#1D2A3A]'
                        : 'hover:bg-[#ECE7DC]/70 dark:hover:bg-[#1D2A3A]'
                    }`}
                  >
                    <ParliamentarianAvatar
                      nome={candidate.nome}
                      avatarUrl={candidate.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                        {candidate.nome}
                      </div>
                      <div className="truncate text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {candidate.partido}-{candidate.uf} ·{' '}
                        {getHouseLabel(candidate.casa)}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
