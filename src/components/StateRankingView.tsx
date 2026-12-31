'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import { Award, Gem, Scale } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import {
  BRAZIL_REGIONS,
  BrazilRegion,
  StateRankingRow,
  StateYearScope,
  buildStateRankings,
} from '@/lib/stateRankings';
import { LegislatureGraceBanner } from '@/components/LegislatureGraceBanner';
import { BrazilPoliticalMap } from '@/components/BrazilPoliticalMap';
import { formatScore, getObjectiveScoreColor } from '@/lib/scoring';
import type { StatesInitialData } from '@/lib/snapshotServer';
import { HouseType } from '@/types/parliament';

const AVAILABLE_YEARS = [2023, 2024, 2025, 2026] as const;

type StateSortKey = 'media' | 'mediana' | 'selos' | 'bancada';

function formatEligibleLabel(count: number): string {
  return count === 1 ? '1 elegível' : `${count} elegíveis`;
}

function getAwardPoints(row: StateRankingRow): number {
  return (
    row.diamanteCount * 4 +
    row.ouroCount * 3 +
    row.prataCount * 2 +
    row.bronzeCount
  );
}

function sortRows(
  rows: StateRankingRow[],
  sortBy: StateSortKey
): StateRankingRow[] {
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
      case 'selos': {
        const ptsA = getAwardPoints(a);
        const ptsB = getAwardPoints(b);
        if (ptsB !== ptsA) return ptsB - ptsA;
        if (b.diamanteCount !== a.diamanteCount)
          return b.diamanteCount - a.diamanteCount;
        if (b.ouroCount !== a.ouroCount) return b.ouroCount - a.ouroCount;
        if (b.prataCount !== a.prataCount) return b.prataCount - a.prataCount;
        if (b.bronzeCount !== a.bronzeCount)
          return b.bronzeCount - a.bronzeCount;
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      case 'bancada':
        if (b.elegiveis !== a.elegiveis) return b.elegiveis - a.elegiveis;
        return b.mediaObjetiva - a.mediaObjetiva;
    }
  });
}

interface StateRankingViewProps {
  initialData?: StatesInitialData | null;
}

export function StateRankingView({ initialData = null }: StateRankingViewProps) {
  const {
    parliamentarians,
    ignoreConvictions,
    setIgnoreConvictions,
    catalogLoading,
  } = useAppContext();

  const [casa, setCasa] = useState<HouseType | 'todas'>('todas');
  const [regiao, setRegiao] = useState<BrazilRegion | 'todas'>('todas');
  const [partido, setPartido] = useState('TODOS');
  const [sortBy, setSortBy] = useState<StateSortKey>('media');
  const [selectedYear, setSelectedYear] = useState<StateYearScope>('mandato');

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

  const handleYearChange = (next: StateYearScope) => {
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

  const hasLiveCatalog = parliamentarians.length > 50;

  const partidosDisponiveis = useMemo(() => {
    if (!hasLiveCatalog && initialData?.partidos.length) {
      return initialData.partidos;
    }
    const active = parliamentarians.filter(
      (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
    );
    return Array.from(new Set(active.map((p) => p.partido))).sort();
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const rows = useMemo(() => {
    if (
      !hasLiveCatalog &&
      initialData?.rows.length &&
      selectedYear === 'mandato' &&
      casa === 'todas' &&
      regiao === 'todas' &&
      partido === 'TODOS'
    ) {
      return sortRows(initialData.rows, sortBy);
    }
    const raw = buildStateRankings(
      parliamentarians,
      casa,
      regiao,
      ignoreConvictions,
      partido,
      selectedYear
    );
    return sortRows(raw, sortBy);
  }, [
    parliamentarians,
    hasLiveCatalog,
    initialData,
    casa,
    regiao,
    ignoreConvictions,
    partido,
    sortBy,
    selectedYear,
  ]);

  const leaderRow = rows[0] ?? null;

  return (
    <div className="space-y-8">
      <LegislatureGraceBanner />
      {/* Header */}
      <section className="border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2.5">
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Agregação Federativa · 27 Unidades da Federação
            </p>
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
              Ranking dos Estados
            </h1>
            <p className="text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
              Desempenho técnico médio e mediano das bancadas federais de cada{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Estado e do Distrito Federal
              </strong>
              , calculado exclusivamente sobre os parlamentares elegíveis em
              exercício na base oficial.
            </p>
          </div>

          {leaderRow && (
            <div className="shrink-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-3 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                1.º lugar ({regiao === 'todas' ? 'Brasil' : regiao} ·{' '}
                {selectedYear === 'mandato' ? 'Mandato' : selectedYear})
              </p>
              <p className="mt-0.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {leaderRow.nome} ({leaderRow.uf})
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
                  {getAwardPoints(leaderRow)} pts{' '}
                  <span className="font-sans text-xs font-normal text-[#57606A] dark:text-[#94A3B8]">
                    em selos ({leaderRow.diamanteCount}D · {leaderRow.ouroCount}O ·{' '}
                    {leaderRow.prataCount}P · {leaderRow.bronzeCount}B)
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
            </div>
          )}
        </div>

        {/* Neutrality notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/20 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-[#57606A] dark:border-[#3DA5AC]/25 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <Scale
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Aviso de neutralidade:
            </strong>{' '}
            este ranking mede apenas indicadores objetivos verificáveis
            (atuação, produção, gastos, transparência, mordomias e excessos e
            integridade pública). Ele{' '}
            <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              não avalia
            </strong>{' '}
            se a agenda política de um estado ou parlamentar é boa ou ruim —
            isso é subjetivo e depende do ponto de vista de cada cidadão.
          </p>
        </div>
      </section>

      {/* Seletor de Período (Mandato Completo vs Notas Anuais) */}
      <section className="space-y-3">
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
              Médias e mapa de{' '}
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
      </section>

      {/* Filters */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRegiao('todas')}
            className={`min-h-9 cursor-pointer rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
              regiao === 'todas'
                ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#A8A29E] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
            }`}
          >
            Todas ({regiao === 'todas' ? rows.length : 27})
          </button>
          {BRAZIL_REGIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegiao(r)}
              className={`min-h-9 cursor-pointer rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                regiao === r
                  ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                  : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#A8A29E] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            aria-label="Filtrar por Casa"
            value={casa}
            onChange={(e) => setCasa(e.target.value as HouseType | 'todas')}
            className="min-h-9 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="todas">Todas as Casas</option>
            <option value="camara">Câmara dos Deputados</option>
            <option value="senado">Senado Federal</option>
          </select>

          <select
            aria-label="Filtrar por Partido"
            value={partido}
            onChange={(e) => setPartido(e.target.value)}
            className="min-h-9 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="TODOS">Todos os Partidos</option>
            {partidosDisponiveis.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            aria-label="Ordenar estados"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as StateSortKey)}
            className="min-h-9 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="media">Ordenar: Média (↓)</option>
            <option value="mediana">Ordenar: Mediana (↓)</option>
            <option value="selos">
              Ordenar: Selos (Diamante ×4 · Ouro ×3 · Prata ×2 · Bronze ×1)
            </option>
            <option value="bancada">Ordenar: Tamanho da bancada</option>
          </select>
        </div>
      </section>

      {/* Mapa Político Interativo (Cartograma das 27 UFs) */}
      {rows.length > 0 && (
        <BrazilPoliticalMap rows={rows} selectedYear={selectedYear} />
      )}

      {/* Main Table */}
      {catalogLoading && rows.length === 0 ? (
        <div className="border-y border-[#DDD6C7] bg-[#FAF8F3] p-8 text-center text-sm text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          Carregando agregação estadual…
        </div>
      ) : rows.length === 0 ? (
        <div className="border-y border-[#DDD6C7] bg-[#FAF8F3] p-8 text-center text-sm text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          Nenhum estado encontrado com os filtros selecionados.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xs md:block dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-[#1A6B70] bg-[#E2EFEF] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
                  <th className="w-12 py-3 pr-2 pl-4 text-right">#</th>
                  <th className="px-3 py-3">Estado</th>
                  <th
                    className={`px-4 py-3 text-right transition-colors ${
                      sortBy === 'media'
                        ? 'bg-[#1B6B4A]/12 text-[#1B6B4A] dark:bg-[#3FB984]/16 dark:text-[#6EE7B7]'
                        : ''
                    }`}
                  >
                    Média objetiva
                  </th>
                  <th
                    className={`px-4 py-3 text-right ${
                      sortBy === 'mediana'
                        ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                        : ''
                    }`}
                  >
                    Mediana (P25–P75)
                  </th>
                  <th
                    className={`px-4 py-3 text-center ${
                      sortBy === 'selos'
                        ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                        : ''
                    }`}
                  >
                    Selos (D · O · P · B)
                  </th>
                  <th
                    className={`px-4 py-3 text-right ${
                      sortBy === 'bancada'
                        ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                        : ''
                    }`}
                  >
                    Bancada
                  </th>
                  <th className="py-3 pr-4 pl-3">Destaque</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {rows.map((row, idx) => {
                  const mediaColor = getObjectiveScoreColor(row.mediaObjetiva);
                  const medianaColor = getObjectiveScoreColor(
                    row.medianaObjetiva
                  );
                  const awardPoints = getAwardPoints(row);
                  const isMediaSort = sortBy === 'media';
                  const isMedianaSort = sortBy === 'mediana';
                  const isSelosSort = sortBy === 'selos';
                  const isBancadaSort = sortBy === 'bancada';

                  return (
                    <tr
                      key={row.uf}
                      className="transition-colors even:bg-[#F7F4EC] hover:bg-[#F2EDE2] dark:even:bg-[#182330]/50 dark:hover:bg-[#1D2A3A]"
                    >
                      <td className="py-3.5 pr-2 pl-4 text-right font-mono text-xs text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                            {row.nome}
                          </span>
                          <span className="font-mono text-xs font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                            {row.uf}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          Região {row.regiao}
                        </p>
                        {row.condenadosCount > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#92400E] dark:text-[#DF9F45]">
                            {row.condenadosCount}{' '}
                            {row.condenadosCount === 1
                              ? 'parlamentar com condenação registrada'
                              : 'parlamentares com condenação registrada'}
                          </p>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right transition-colors ${
                          isMediaSort
                            ? 'bg-[#1B6B4A]/[0.05] dark:bg-[#3FB984]/[0.07]'
                            : ''
                        }`}
                      >
                        <div
                          className={`font-serif tabular-nums ${
                            isMediaSort
                              ? `text-lg font-bold ${mediaColor.textClass}`
                              : 'text-sm font-medium text-[#1B2430] dark:text-[#E8EDF2]'
                          }`}
                        >
                          {formatScore(row.mediaObjetiva)}
                        </div>
                        {isMediaSort && (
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
                            isMedianaSort
                              ? `text-lg font-semibold ${medianaColor.textClass}`
                              : 'text-sm font-medium text-[#1B2430] dark:text-[#E8EDF2]'
                          }`}
                        >
                          {formatScore(row.medianaObjetiva)}
                        </div>
                        {isMedianaSort && (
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
                      <td className="px-4 py-3.5">
                        {isSelosSort && (
                          <div className="mb-1 text-center font-serif text-lg font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                            {awardPoints} pts
                          </div>
                        )}
                        <div className="flex items-center justify-center gap-1.5 font-mono text-xs tabular-nums">
                          <span
                            title={`Selo Diamante (≥ 8,50): ${row.diamanteCount} · peso 4 pts`}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#1A6B70]/50 bg-[#E0F2F4] px-1.5 py-0.5 text-[#0E4A50] dark:border-[#52B8BF]/50 dark:bg-[#1A6B70]/28 dark:text-[#8EE1E6]"
                          >
                            <Gem className="h-3 w-3" aria-hidden="true" />
                            {row.diamanteCount}
                          </span>
                          <span
                            title={`Selo Ouro (8,00–8,49): ${row.ouroCount} · peso 3 pts`}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#B4761C]/35 bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E] dark:border-[#E39652]/40 dark:bg-[#451A03]/70 dark:text-[#E39652]"
                          >
                            <Award className="h-3 w-3" aria-hidden="true" />
                            {row.ouroCount}
                          </span>
                          <span
                            title={`Selo Prata (7,50–7,99): ${row.prataCount} · peso 2 pts`}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#57606A]/35 bg-[#ECE7DC] px-1.5 py-0.5 text-[#44403C] dark:border-[#94A3B8]/35 dark:bg-[#1D2A3A] dark:text-[#E2E8F0]"
                          >
                            <Award className="h-3 w-3" aria-hidden="true" />
                            {row.prataCount}
                          </span>
                          <span
                            title={`Selo Bronze (7,00–7,49): ${row.bronzeCount} · peso 1 pt`}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#9A3412]/35 bg-[#FFEDD5] px-1.5 py-0.5 text-[#9A3412] dark:border-[#EA580C]/40 dark:bg-[#431407]/70 dark:text-[#FDBA74]"
                          >
                            <Award className="h-3 w-3" aria-hidden="true" />
                            {row.bronzeCount}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                        <div
                          className={`font-serif tabular-nums ${
                            isBancadaSort
                              ? 'text-lg font-semibold text-[#1A6B70] dark:text-[#3DA5AC]'
                              : 'text-sm font-semibold'
                          }`}
                        >
                          {formatEligibleLabel(row.elegiveis)}
                        </div>
                        <div className="font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                          {row.camaraCount} Câm · {row.senadoCount} Sen
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 pl-3 text-xs">
                        {row.melhorParlamentar ? (
                          <Link
                            href={`/parlamentar/${row.melhorParlamentar.id}`}
                            className="font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                          >
                            {row.melhorParlamentar.nome}{' '}
                            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                              ({row.melhorParlamentar.partido} ·{' '}
                              {formatScore(row.melhorParlamentar.nota)})
                            </span>
                          </Link>
                        ) : (
                          <span className="text-[#57606A]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] md:hidden dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
            {rows.map((row, idx) => {
              const mediaColor = getObjectiveScoreColor(row.mediaObjetiva);
              const medianaColor = getObjectiveScoreColor(row.medianaObjetiva);
              const awardPoints = getAwardPoints(row);
              const isMediaSort = sortBy === 'media';
              const isMedianaSort = sortBy === 'mediana';
              const isSelosSort = sortBy === 'selos';
              const isBancadaSort = sortBy === 'bancada';

              return (
                <article key={row.uf} className="space-y-2.5 px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                          {idx + 1}.
                        </span>
                        <h2 className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {row.nome} ({row.uf})
                        </h2>
                      </div>
                      <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        Região {row.regiao} ·{' '}
                        <span
                          className={
                            isBancadaSort
                              ? 'font-serif text-sm font-semibold text-[#1A6B70] dark:text-[#3DA5AC]'
                              : ''
                          }
                        >
                          {formatEligibleLabel(row.elegiveis)}
                        </span>{' '}
                        ({row.camaraCount} Câm · {row.senadoCount} Sen)
                      </p>
                    </div>
                    <div
                      className={`text-right ${
                        isMediaSort
                          ? 'rounded-sm bg-[#1B6B4A]/10 px-2 py-1 dark:bg-[#3FB984]/15'
                          : ''
                      }`}
                    >
                      <span
                        className={`block text-[10px] tracking-wide uppercase ${
                          isMediaSort
                            ? 'font-semibold text-[#1B6B4A] dark:text-[#6EE7B7]'
                            : 'text-[#57606A] dark:text-[#94A3B8]'
                        }`}
                      >
                        {isMedianaSort
                          ? 'Mediana'
                          : isSelosSort
                            ? 'Pontos selos'
                            : 'Média'}
                      </span>
                      {isSelosSort ? (
                        <span className="font-serif text-xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                          {awardPoints} pts
                        </span>
                      ) : isMedianaSort ? (
                        <span
                          className={`font-serif text-xl font-semibold tabular-nums ${medianaColor.textClass}`}
                        >
                          {formatScore(row.medianaObjetiva)}
                        </span>
                      ) : (
                        <span
                          className={`font-serif text-xl tabular-nums ${
                            isMediaSort
                              ? `font-bold ${mediaColor.textClass}`
                              : 'font-semibold text-[#1B2430] dark:text-[#E8EDF2]'
                          }`}
                        >
                          {formatScore(row.mediaObjetiva)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                      {isMedianaSort
                        ? `Média ${formatScore(row.mediaObjetiva)}`
                        : `Mediana ${formatScore(row.medianaObjetiva)}`}
                      {row.elegiveis > 1
                        ? ` · P25–P75 ${formatScore(row.p25)}–${formatScore(row.p75)}`
                        : ''}
                    </span>
                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <span className="text-[#0E4A50] dark:text-[#8EE1E6]">
                        D:{row.diamanteCount}
                      </span>
                      <span className="text-[#92400E] dark:text-[#E39652]">
                        O:{row.ouroCount}
                      </span>
                      <span className="text-[#57606A] dark:text-[#E2E8F0]">
                        P:{row.prataCount}
                      </span>
                      <span className="text-[#9A3412] dark:text-[#FDBA74]">
                        B:{row.bronzeCount}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
