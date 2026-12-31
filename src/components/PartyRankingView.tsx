'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import { Award, Gem, Scale } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { LegislatureGraceBanner } from '@/components/LegislatureGraceBanner';
import {
  buildCoalitionRankings,
  buildPartyRankings,
  PartyRankingRow,
  RankingYearScope,
} from '@/lib/partyRankings';
import { formatScore, getObjectiveScoreColor } from '@/lib/scoring';
import type { PartiesInitialData } from '@/lib/snapshotServer';
import { HouseType } from '@/types/parliament';

const AVAILABLE_YEARS = [2023, 2024, 2025, 2026] as const;

type RankingTab = 'partidos' | 'coligacoes';
type PartySortKey =
  | 'media'
  | 'mediana'
  | 'gov-desc'
  | 'gov-asc'
  | 'selos'
  | 'bancada';

function isNoParty(nome: string): boolean {
  const normalized = nome.trim().toLowerCase();
  return (
    normalized === 's/partido' ||
    normalized === 'sem partido' ||
    normalized === 's.part.'
  );
}

function formatEligibleLabel(count: number): string {
  return count === 1 ? '1 elegível' : `${count} elegíveis`;
}

function sortRows(
  rows: PartyRankingRow[],
  sortBy: PartySortKey
): PartyRankingRow[] {
  return [...rows].sort((a, b) => {
    switch (sortBy) {
      case 'media':
        if (b.mediaObjetiva !== a.mediaObjetiva) {
          return b.mediaObjetiva - a.mediaObjetiva;
        }
        return b.elegiveis - a.elegiveis;
      case 'mediana':
        if (b.medianaObjetiva !== a.medianaObjetiva) {
          return b.medianaObjetiva - a.medianaObjetiva;
        }
        return b.mediaObjetiva - a.mediaObjetiva;
      case 'gov-desc': {
        const gA = a.govAlignmentPct ?? -1;
        const gB = b.govAlignmentPct ?? -1;
        if (gB !== gA) return gB - gA;
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      case 'gov-asc': {
        const gA = a.govAlignmentPct ?? 999;
        const gB = b.govAlignmentPct ?? 999;
        if (gA !== gB) return gA - gB;
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      case 'selos': {
        const aTotal =
          a.diamanteCount * 4 + a.ouroCount * 3 + a.prataCount * 2 + a.bronzeCount;
        const bTotal =
          b.diamanteCount * 4 + b.ouroCount * 3 + b.prataCount * 2 + b.bronzeCount;
        if (bTotal !== aTotal) return bTotal - aTotal;
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      case 'bancada':
        if (b.elegiveis !== a.elegiveis) return b.elegiveis - a.elegiveis;
        return b.mediaObjetiva - a.mediaObjetiva;
    }
  });
}

interface PartyRankingViewProps {
  initialData?: PartiesInitialData | null;
}

export function PartyRankingView({
  initialData = null,
}: PartyRankingViewProps) {
  const { parliamentarians, ignoreConvictions, setIgnoreConvictions } =
    useAppContext();
  const [activeTab, setActiveTab] = useState<RankingTab>('partidos');
  const [casa, setCasa] = useState<HouseType | 'todas'>('todas');
  const [sortBy, setSortBy] = useState<PartySortKey>('media');
  const [selectedYear, setSelectedYear] = useState<RankingYearScope>('mandato');
  // Corte padrão >= 5 elegíveis para evitar distorção estatística de microbancadas
  const [minBench, setMinBench] = useState<number>(5);

  const hasLiveCatalog = parliamentarians.length > 50;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = new URLSearchParams(window.location.search).get('ano');
    if (raw) {
      const parsed = Number(raw);
      if ((AVAILABLE_YEARS as readonly number[]).includes(parsed)) {
        setSelectedYear(parsed);
      }
    }
  }, []);

  const handleYearChange = (next: RankingYearScope) => {
    setSelectedYear(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'mandato') {
        url.searchParams.delete('ano');
      } else {
        url.searchParams.set('ano', String(next));
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const { rankedPartyRows, excludedPartyRows } = useMemo(() => {
    const raw =
      !hasLiveCatalog &&
      initialData?.partyRows.length &&
      casa === 'todas' &&
      selectedYear === 'mandato'
        ? initialData.partyRows
        : buildPartyRankings(
            parliamentarians,
            casa,
            ignoreConvictions,
            selectedYear
          );
    const ranked: PartyRankingRow[] = [];
    const excluded: PartyRankingRow[] = [];

    for (const row of raw) {
      if (isNoParty(row.nome)) {
        excluded.push(row);
      } else if (row.elegiveis < minBench) {
        excluded.push(row);
      } else {
        ranked.push(row);
      }
    }

    return {
      rankedPartyRows: sortRows(ranked, sortBy),
      excludedPartyRows: sortRows(excluded, sortBy),
    };
  }, [
    parliamentarians,
    hasLiveCatalog,
    initialData,
    casa,
    ignoreConvictions,
    minBench,
    sortBy,
    selectedYear,
  ]);

  const coalitionRows = useMemo(() => {
    const raw =
      !hasLiveCatalog &&
      initialData?.coalitionRows.length &&
      casa === 'todas' &&
      selectedYear === 'mandato'
        ? initialData.coalitionRows
        : buildCoalitionRankings(
            parliamentarians,
            casa,
            ignoreConvictions,
            selectedYear
          );
    return sortRows(raw, sortBy);
  }, [
    parliamentarians,
    hasLiveCatalog,
    initialData,
    casa,
    ignoreConvictions,
    sortBy,
    selectedYear,
  ]);

  const visibleRows = activeTab === 'partidos' ? rankedPartyRows : coalitionRows;
  const leaderRow = visibleRows[0] ?? null;

  return (
    <div className="space-y-8">
      <LegislatureGraceBanner />
      {/* Header */}
      <section className="border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2.5">
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Agregação Coletiva · Câmara e Senado
            </p>
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
              Ranking Partidário
            </h1>
            <p className="text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
              Desempenho técnico médio e mediano agrupado por{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Partido
              </strong>{' '}
              e por{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Coligação / Federação Parlamentar
              </strong>
              , calculado exclusivamente sobre os parlamentares elegíveis da
              base oficial.
            </p>
          </div>

          {leaderRow && (
            <div className="shrink-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-3 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                1.º lugar ({activeTab === 'partidos' ? 'Partido' : 'Coligação'} ·{' '}
                {selectedYear === 'mandato' ? 'Mandato' : selectedYear})
              </p>
              <p className="mt-0.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {leaderRow.nome}
              </p>
              {sortBy === 'media' && (
                <p
                  className={`mt-0.5 font-serif text-2xl font-semibold tabular-nums ${getObjectiveScoreColor(leaderRow.mediaObjetiva).textClass}`}
                >
                  {formatScore(leaderRow.mediaObjetiva)}{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    média ({formatEligibleLabel(leaderRow.elegiveis)})
                  </span>
                </p>
              )}
              {sortBy === 'mediana' && (
                <p
                  className={`mt-0.5 font-serif text-2xl font-semibold tabular-nums ${getObjectiveScoreColor(leaderRow.medianaObjetiva).textClass}`}
                >
                  {formatScore(leaderRow.medianaObjetiva)}{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    mediana ({formatEligibleLabel(leaderRow.elegiveis)})
                  </span>
                </p>
              )}
              {sortBy === 'selos' && (
                <p className="mt-0.5 font-serif text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                  {leaderRow.diamanteCount * 4 +
                    leaderRow.ouroCount * 3 +
                    leaderRow.prataCount * 2 +
                    leaderRow.bronzeCount}{' '}
                  pts{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    em selos ({formatEligibleLabel(leaderRow.elegiveis)})
                  </span>
                </p>
              )}
              {sortBy === 'bancada' && (
                <p className="mt-0.5 font-serif text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                  {formatEligibleLabel(leaderRow.elegiveis)}{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    (média {formatScore(leaderRow.mediaObjetiva)})
                  </span>
                </p>
              )}
              {(sortBy === 'gov-desc' || sortBy === 'gov-asc') && (
                <p className="mt-0.5 font-serif text-2xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#7DA6D2]">
                  {leaderRow.govAlignmentPct !== null
                    ? `${leaderRow.govAlignmentPct.toFixed(1).replace('.', ',')}%`
                    : '—'}{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    alinh. governo ({leaderRow.govAlignmentCount} dep.)
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Nota de isenção editorial */}
        <div className="mt-5 flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/20 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs text-[#57606A] dark:border-[#3DA5AC]/25 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <Scale
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
          />
          <p>
            <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              Aviso de neutralidade:
            </strong>{' '}
            este ranking mede apenas indicadores objetivos verificáveis
            (atuação, produção, gastos, transparência, mordomias e excessos e
            integridade pública). Ele <strong>não avalia</strong> se o que um partido ou
            parlamentar defende é bom ou ruim — isso é subjetivo e depende do
            ponto de vista de cada cidadão.
          </p>
        </div>
      </section>

      {/* Tabs + Controls */}
      <section className="space-y-4">
        {/* Seletor de Período (Mandato Completo vs Notas Anuais) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-3.5 py-2.5 dark:border-[#273649] dark:bg-[#151F2B]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Período:
            </span>
            <button
              type="button"
              onClick={() => handleYearChange('mandato')}
              aria-pressed={selectedYear === 'mandato'}
              className={`min-h-8 cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedYear === 'mandato'
                  ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                  : 'border-[#DDD6C7] bg-[#F4F1EA] text-[#57606A] hover:border-[#1A6B70] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              Mandato completo (2023–2026)
            </button>
            {AVAILABLE_YEARS.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => handleYearChange(y)}
                aria-pressed={selectedYear === y}
                className={`min-h-8 cursor-pointer rounded border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                  selectedYear === y
                    ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                    : 'border-[#DDD6C7] bg-[#F4F1EA] text-[#57606A] hover:border-[#1A6B70] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          {selectedYear !== 'mandato' && (
            <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              Médias e medianas de{' '}
              <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                {selectedYear}
              </strong>{' '}
              (≥ 90 dias no ano) · Selos permanecem por mandato completo.
            </span>
          )}
        </div>

        {selectedYear === 2026 && (
          <p className="rounded-sm border border-[#B4761C]/30 border-l-[3px] border-l-[#B4761C] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#78350F] dark:border-[#DF9F45]/30 dark:border-l-[#DF9F45] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
            <strong>Exercício de 2026 em fechamento:</strong> parlamentares
            possuem prazo regimental de até 90 dias para protocolar pedidos de
            reembolso, portanto os dados de 2026 estão sujeitos a lançamentos
            retroativos.
          </p>
        )}

        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div
            role="tablist"
            aria-label="Tipo de ranking partidário"
            className="inline-flex rounded border border-[#DDD6C7] bg-[#FAF8F3] p-1 dark:border-[#273649] dark:bg-[#151F2B]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'partidos'}
              onClick={() => setActiveTab('partidos')}
              className={`min-h-9 cursor-pointer rounded-sm px-4 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'partidos'
                  ? 'bg-[#1A6B70] text-white'
                  : 'text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              Ranking por Partido ({rankedPartyRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'coligacoes'}
              onClick={() => setActiveTab('coligacoes')}
              className={`min-h-9 cursor-pointer rounded-sm px-4 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'coligacoes'
                  ? 'bg-[#1A6B70] text-white'
                  : 'text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              Ranking por Coligação ({coalitionRows.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <select
              aria-label="Filtrar por Casa legislativa"
              value={casa}
              onChange={(e) => setCasa(e.target.value as HouseType | 'todas')}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="todas">Todas as Casas</option>
              <option value="camara">Somente Câmara</option>
              <option value="senado">Somente Senado</option>
            </select>

            {activeTab === 'partidos' && (
              <select
                aria-label="Tamanho mínimo da bancada"
                value={minBench}
                onChange={(e) => setMinBench(Number(e.target.value))}
                className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
              >
                <option value={5}>Bancada mínima (≥ 5 elegíveis)</option>
                <option value={3}>Bancada mínima (≥ 3 elegíveis)</option>
                <option value={1}>Todos os partidos (≥ 1)</option>
              </select>
            )}

            <select
              aria-label="Ordenar ranking partidário"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PartySortKey)}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs font-medium text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="media">Ordenar: Média de desempenho (↓)</option>
              <option value="mediana">Ordenar: Mediana (↓)</option>
              <option value="gov-desc">
                Ordenar: Alinhamento ao Governo (↓)
              </option>
              <option value="gov-asc">
                Ordenar: Alinhamento ao Governo (↑)
              </option>
              <option value="selos">
                Ordenar: Selos (Diamante ×4 · Ouro ×3 · Prata ×2 · Bronze ×1)
              </option>
              <option value="bancada">Ordenar: Tamanho da bancada (↓)</option>
            </select>
          </div>
        </div>

        {/* Table (Desktop) */}
        <div className="hidden overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xs lg:block dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full border-collapse text-left">
            <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
              <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                <th scope="col" className="w-12 py-3 pr-2 pl-4 text-right">
                  #
                </th>
                <th scope="col" className="py-3 pr-4 pl-3">
                  {activeTab === 'partidos' ? 'Partido' : 'Coligação / Federação'}
                </th>
                <th
                  scope="col"
                  className={`px-3 py-3 text-right transition-colors ${
                    sortBy === 'media'
                      ? 'bg-[#1B6B4A]/12 text-[#1B6B4A] dark:bg-[#3FB984]/16 dark:text-[#6EE7B7]'
                      : ''
                  }`}
                >
                  Média
                </th>
                <th
                  scope="col"
                  className={`px-3 py-3 text-right ${
                    sortBy === 'mediana'
                      ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                      : ''
                  }`}
                >
                  Mediana (P25–P75)
                </th>
                <th
                  scope="col"
                  title="Alinhamento médio formal à orientação do Governo (Câmara dos Deputados)"
                  className={`px-3 py-3 text-right transition-colors ${
                    sortBy === 'gov-desc' || sortBy === 'gov-asc'
                      ? 'bg-[#1A3A5C]/12 text-[#1A3A5C] dark:bg-[#7DA6D2]/18 dark:text-[#9FC2E8]'
                      : 'text-[#1A3A5C] dark:text-[#7DA6D2]'
                  }`}
                >
                  Alinh. Gov.
                </th>
                <th
                  scope="col"
                  className={`px-3 py-3 text-center ${
                    sortBy === 'selos'
                      ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                      : ''
                  }`}
                  title="Pontuação na ordenação por selos: Diamante = 4 pts · Ouro = 3 pts · Prata = 2 pts · Bronze = 1 pt"
                >
                  Selos (D · O · P · B)
                </th>
                <th
                  scope="col"
                  className={`px-3 py-3 text-right ${
                    sortBy === 'bancada'
                      ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                      : ''
                  }`}
                >
                  Bancada
                </th>
                <th scope="col" className="py-3 pr-4 pl-3">
                  Destaque
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {visibleRows.map((row, idx) => {
                const mediaColor = getObjectiveScoreColor(row.mediaObjetiva);
                const medianaColor = getObjectiveScoreColor(
                  row.medianaObjetiva
                );
                const awardPoints =
                  row.diamanteCount * 4 +
                  row.ouroCount * 3 +
                  row.prataCount * 2 +
                  row.bronzeCount;
                const isMediaFocus = sortBy === 'media';
                const isMedianaFocus = sortBy === 'mediana';
                const isGovFocus =
                  sortBy === 'gov-desc' || sortBy === 'gov-asc';
                const isSelosFocus = sortBy === 'selos';
                const isBancadaFocus = sortBy === 'bancada';

                return (
                  <tr
                    key={row.id}
                    className="transition-colors even:bg-[#F7F4EC] hover:bg-[#F2EDE2] dark:even:bg-[#182330]/50 dark:hover:bg-[#1D2A3A]"
                  >
                    <td className="py-3.5 pr-2 pl-4 text-right font-serif text-sm font-semibold text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                      {idx + 1}
                    </td>

                    <td className="py-3.5 pr-4 pl-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {row.nome}
                        </span>
                        {row.tipo && (
                          <span className="rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-1.5 py-0.5 text-[10px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8]">
                            {row.tipo}
                          </span>
                        )}
                      </div>
                      {activeTab === 'coligacoes' && (
                        <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                          Siglas: {row.partidos.join(' · ')}
                        </p>
                      )}
                      {row.condenadosCount > 0 && (
                        <p className="mt-0.5 text-[11px] text-[#92400E] dark:text-[#FDE68A]">
                          {row.condenadosCount} parlamentar
                          {row.condenadosCount > 1 ? 'es' : ''} com condenação
                          registrada
                        </p>
                      )}
                    </td>

                    <td
                      className={`px-4 py-3.5 text-right transition-colors ${
                        isMediaFocus
                          ? 'bg-[#1B6B4A]/[0.05] dark:bg-[#3FB984]/[0.07]'
                          : ''
                      }`}
                    >
                      <div
                        className={`font-serif tabular-nums ${
                          isMediaFocus
                            ? `text-lg font-bold ${mediaColor.textClass}`
                            : 'text-sm font-medium text-[#1B2430] dark:text-[#E8EDF2]'
                        }`}
                      >
                        {formatScore(row.mediaObjetiva)}
                      </div>
                      {isMediaFocus && (
                        <div className="mt-1 ml-auto h-[3px] w-20 bg-[#DDD6C7] dark:bg-[#273649]">
                          <div
                            className={`h-full ${mediaColor.barClass}`}
                            style={{
                              width: `${Math.min(100, row.mediaObjetiva * 10)}%`,
                            }}
                          />
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div
                        className={`font-serif tabular-nums ${
                          isMedianaFocus
                            ? `text-lg font-semibold ${medianaColor.textClass}`
                            : 'text-sm font-medium text-[#1B2430] dark:text-[#E8EDF2]'
                        }`}
                      >
                        {formatScore(row.medianaObjetiva)}
                      </div>
                      {isMedianaFocus && (
                        <div className="mt-1 ml-auto h-[3px] w-20 bg-[#DDD6C7] dark:bg-[#273649]">
                          <div
                            className={`h-full ${medianaColor.barClass}`}
                            style={{
                              width: `${Math.min(100, row.medianaObjetiva * 10)}%`,
                            }}
                          />
                        </div>
                      )}
                      <div className="mt-0.5 font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        {row.elegiveis <= 1
                          ? '—'
                          : `${formatScore(row.p25)}–${formatScore(row.p75)}`}
                      </div>
                    </td>

                    <td
                      className={`px-3 py-3.5 text-right transition-colors ${
                        isGovFocus
                          ? 'bg-[#1A3A5C]/[0.06] dark:bg-[#7DA6D2]/[0.09]'
                          : ''
                      }`}
                    >
                      {row.govAlignmentPct === null ? (
                        <span
                          title="Indisponível (orientações formais disponíveis apenas para deputados da Câmara)"
                          className="font-mono text-xs text-[#94A3B8] dark:text-[#57606A]"
                        >
                          —
                        </span>
                      ) : (
                        <>
                          <div
                            className={`font-serif tabular-nums text-[#1A3A5C] dark:text-[#7DA6D2] ${
                              isGovFocus
                                ? 'text-lg font-bold'
                                : 'text-sm font-semibold'
                            }`}
                          >
                            {row.govAlignmentPct.toFixed(1).replace('.', ',')}%
                          </div>
                          {isGovFocus && (
                            <div className="mt-1 ml-auto h-[3px] w-16 bg-[#DDD6C7] dark:bg-[#273649]">
                              <div
                                className="h-full bg-[#1A3A5C] dark:bg-[#7DA6D2]"
                                style={{
                                  width: `${Math.min(100, row.govAlignmentPct)}%`,
                                }}
                              />
                            </div>
                          )}
                          <div
                            title={`Média formal de ${row.govAlignmentCount} deputado(s) da Câmara com ≥ 5 votações avaliáveis`}
                            className="mt-0.5 font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]"
                          >
                            {row.govAlignmentCount} dep.
                          </div>
                        </>
                      )}
                    </td>

                    <td className="px-3 py-3.5 text-center">
                      {isSelosFocus && (
                        <div className="mb-1 font-serif text-lg font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                          {awardPoints}{' '}
                          <span className="font-sans text-[11px] font-normal">
                            pts
                          </span>
                        </div>
                      )}
                      <div className="inline-flex items-center gap-1.5 font-serif text-xs font-semibold tabular-nums">
                        <span
                          title="Selos Diamante (≥ 8,50) · Peso 4"
                          className="inline-flex items-center gap-0.5 rounded-sm border border-[#1A6B70]/50 bg-[#E0F2F4] px-1.5 py-0.5 text-[#0E4A50] dark:border-[#52B8BF]/50 dark:bg-[#1A6B70]/28 dark:text-[#8EE1E6]"
                        >
                          <Gem className="h-3 w-3" aria-hidden="true" />
                          {row.diamanteCount}
                        </span>
                        <span
                          title="Selos Ouro (8,00–8,49) · Peso 3"
                          className="inline-flex items-center gap-0.5 rounded-sm border border-[#B4761C]/40 bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E] dark:border-[#E39652]/40 dark:bg-[#451A03]/70 dark:text-[#E39652]"
                        >
                          <Award className="h-3 w-3" aria-hidden="true" />
                          {row.ouroCount}
                        </span>
                        <span
                          title="Selos Prata (7,50–7,99) · Peso 2"
                          className="inline-flex items-center gap-0.5 rounded-sm border border-[#57606A]/40 bg-[#E8EDF2] px-1.5 py-0.5 text-[#273649] dark:border-[#94A3B8]/35 dark:bg-[#1D2A3A] dark:text-[#DDD6C7]"
                        >
                          <Award className="h-3 w-3" aria-hidden="true" />
                          {row.prataCount}
                        </span>
                        <span
                          title="Selos Bronze (7,00–7,49) · Peso 1"
                          className="inline-flex items-center gap-0.5 rounded-sm border border-[#9A3412]/35 bg-[#FFEDD5] px-1.5 py-0.5 text-[#9A3412] dark:border-[#EA580C]/40 dark:bg-[#431407]/70 dark:text-[#FDBA74]"
                        >
                          <Award className="h-3 w-3" aria-hidden="true" />
                          {row.bronzeCount}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right text-xs text-[#57606A] dark:text-[#94A3B8]">
                      <div
                        className={`font-serif tabular-nums ${
                          isBancadaFocus
                            ? 'text-lg font-semibold text-[#1A6B70] dark:text-[#3DA5AC]'
                            : 'text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]'
                        }`}
                      >
                        {formatEligibleLabel(row.elegiveis)}
                      </div>
                      <div className="text-[11px]">
                        {row.camaraCount} Câm · {row.senadoCount} Sen
                      </div>
                    </td>

                    <td className="py-3.5 pr-4 pl-3 text-xs">
                      {row.melhorParlamentar ? (
                        <div>
                          <Link
                            href={`/parlamentar/${row.melhorParlamentar.id}`}
                            className="font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                          >
                            {row.melhorParlamentar.nome}
                          </Link>
                          <span className="ml-1.5 font-serif font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                            ({formatScore(row.melhorParlamentar.nota)})
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] lg:hidden dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
          {visibleRows.map((row, idx) => {
            const scoreColor = getObjectiveScoreColor(row.mediaObjetiva);
            return (
              <article key={row.id} className="space-y-2.5 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-serif text-xs font-semibold text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        {idx + 1}.
                      </span>
                      <h2 className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                        {row.nome}
                      </h2>
                    </div>
                    {activeTab === 'coligacoes' && (
                      <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                        {row.partidos.join(' · ')}
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      {formatEligibleLabel(row.elegiveis)} ({row.camaraCount}{' '}
                      Câm · {row.senadoCount} Sen)
                    </p>
                  </div>

                  <div
                    className={`text-right ${
                      sortBy === 'media'
                        ? 'rounded-sm bg-[#1B6B4A]/10 px-2 py-1 dark:bg-[#3FB984]/15'
                        : ''
                    }`}
                  >
                    {sortBy === 'media' && (
                      <>
                        <span className="block text-[10px] font-semibold tracking-wide text-[#1B6B4A] uppercase dark:text-[#6EE7B7]">
                          Média
                        </span>
                        <span
                          className={`font-serif text-xl font-bold tabular-nums ${scoreColor.textClass}`}
                        >
                          {formatScore(row.mediaObjetiva)}
                        </span>
                      </>
                    )}
                    {sortBy === 'mediana' && (
                      <>
                        <span className="block text-[10px] tracking-wide text-[#57606A] uppercase dark:text-[#94A3B8]">
                          Mediana
                        </span>
                        <span
                          className={`font-serif text-xl font-semibold tabular-nums ${getObjectiveScoreColor(row.medianaObjetiva).textClass}`}
                        >
                          {formatScore(row.medianaObjetiva)}
                        </span>
                      </>
                    )}
                    {sortBy === 'selos' && (
                      <>
                        <span className="block text-[10px] tracking-wide text-[#57606A] uppercase dark:text-[#94A3B8]">
                          Selos
                        </span>
                        <span className="font-serif text-xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                          {row.diamanteCount * 4 +
                            row.ouroCount * 3 +
                            row.prataCount * 2 +
                            row.bronzeCount}{' '}
                          pts
                        </span>
                      </>
                    )}
                    {sortBy === 'bancada' && (
                      <>
                        <span className="block text-[10px] tracking-wide text-[#57606A] uppercase dark:text-[#94A3B8]">
                          Bancada
                        </span>
                        <span className="font-serif text-xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                          {row.elegiveis}
                        </span>
                      </>
                    )}
                    {(sortBy === 'gov-desc' || sortBy === 'gov-asc') && (
                      <>
                        <span className="block text-[10px] tracking-wide text-[#1A3A5C] uppercase dark:text-[#7DA6D2]">
                          Alinh. Gov.
                        </span>
                        <span className="font-serif text-xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#7DA6D2]">
                          {row.govAlignmentPct !== null
                            ? `${row.govAlignmentPct.toFixed(1).replace('.', ',')}%`
                            : '—'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-[#57606A] dark:text-[#94A3B8]">
                    <span>
                      Mediana:{' '}
                      <strong className="font-serif text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                        {formatScore(row.medianaObjetiva)}
                      </strong>
                      {row.elegiveis > 1 && (
                        <span className="ml-1 font-mono text-[10px]">
                          ({formatScore(row.p25)}–{formatScore(row.p75)})
                        </span>
                      )}
                    </span>
                    <span>
                      Gov.:{' '}
                      <strong className="font-serif text-[#1A3A5C] tabular-nums dark:text-[#7DA6D2]">
                        {row.govAlignmentPct !== null
                          ? `${row.govAlignmentPct.toFixed(1).replace('.', ',')}%`
                          : '—'}
                      </strong>
                    </span>
                  </div>

                  <div className="inline-flex flex-wrap items-center gap-1.5 font-serif text-[11px] font-semibold tabular-nums">
                    <span className="rounded-sm border border-[#1A6B70]/50 bg-[#E0F2F4] px-1.5 py-0.5 text-[#0E4A50] dark:bg-[#1A6B70]/28 dark:text-[#8EE1E6]">
                      Diam. {row.diamanteCount}
                    </span>
                    <span className="rounded-sm border border-[#B4761C]/40 bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E] dark:bg-[#451A03]/70 dark:text-[#E39652]">
                      Ouro {row.ouroCount}
                    </span>
                    <span className="rounded-sm border border-[#57606A]/40 bg-[#E8EDF2] px-1.5 py-0.5 text-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]">
                      Prata {row.prataCount}
                    </span>
                    <span className="rounded-sm border border-[#9A3412]/35 bg-[#FFEDD5] px-1.5 py-0.5 text-[#9A3412] dark:bg-[#431407]/70 dark:text-[#FDBA74]">
                      Bronze {row.bronzeCount}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Seção discreta: Bancadas reduzidas e S/Partido fora da classificação principal */}
        {activeTab === 'partidos' && excludedPartyRows.length > 0 && (
          <section className="space-y-3 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  Bancadas reduzidas e sem partido — fora da classificação
                  principal
                </h2>
                <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                  Legendas abaixo do corte estatístico ({minBench} elegíveis) e
                  mandatos sem filiação partidária (S/Partido) exibidos apenas
                  para referência transparente.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {excludedPartyRows.map((row) => {
                const scoreColor = getObjectiveScoreColor(row.mediaObjetiva);
                return (
                  <div
                    key={row.id}
                    className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 text-xs dark:border-[#273649] dark:bg-[#151F2B]"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-serif text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {row.nome}
                        </span>
                        <span className="ml-2 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          {formatEligibleLabel(row.elegiveis)}
                        </span>
                      </div>
                      <span
                        className={`font-serif text-base font-semibold tabular-nums ${scoreColor.textClass}`}
                      >
                        {formatScore(row.mediaObjetiva)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      <span>
                        Mediana:{' '}
                        <strong className="font-serif text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                          {formatScore(row.medianaObjetiva)}
                        </strong>{' '}
                        · IQR:{' '}
                        <span className="font-mono">
                          {row.elegiveis <= 1
                            ? '—'
                            : `${formatScore(row.p25)}–${formatScore(row.p75)}`}
                        </span>
                      </span>
                      {row.melhorParlamentar && (
                        <Link
                          href={`/parlamentar/${row.melhorParlamentar.id}`}
                          className="truncate font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                        >
                          {row.melhorParlamentar.nome}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </section>
    </div>
  );
}
