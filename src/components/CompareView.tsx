'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import dynamic from 'next/dynamic';
import { AlertTriangle, ArrowLeft, ExternalLink, Search } from 'lucide-react';
import { buildOfficialParliamentarianLinks } from '@/lib/officialLinks';
import { MAX_COMPARE, useAppContext } from '@/context/AppContext';
import {
  AXIS_METADATA,
  IDEOLOGY_AXES,
  PILLAR_METADATA,
  calculateAxisMatch,
  calculateIdeologicalMatchBreakdown,
  computeCatalogSummary,
  formatCurrency,
  formatScore,
  getHouseLabel,
  getObjectiveScoreColor,
  getVoteLabel,
} from '@/lib/scoring';
import {
  getKeyBills,
  getParliamentariansByIds,
} from '@/services/parliamentApi';
import { VotePosition } from '@/types/parliament';
import { IdeologyEnginePanel } from '@/components/IdeologyEnginePanel';
import { IntegrityBadge } from '@/components/IntegrityBadge';
import { AwardBadge } from '@/components/AwardBadge';
import { LegislatureGraceBanner } from '@/components/LegislatureGraceBanner';
import { LegislatureSelector } from '@/components/LegislatureSelector';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';
import { ParliamentarianCombobox } from '@/components/ParliamentarianCombobox';

const CompareRadarChart = dynamic(
  () => import('@/components/charts/CompareRadarChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-56 w-56 animate-pulse rounded-full bg-[#ECE7DC] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const CompareAnnualScoreChart = dynamic(
  () => import('@/components/charts/CompareAnnualScoreChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-44 w-full animate-pulse rounded bg-[#ECE7DC] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const DEMO_TRIO = ['erika-hilton', 'nikolas-ferreira', 'arthur-lira'];

function getAffinityColorClass(pct: number): string {
  if (pct >= 65) return 'font-semibold text-[#1A6B70] dark:text-[#3DA5AC]';
  if (pct >= 40) return 'font-medium text-[#57606A] dark:text-[#DDD6C7]';
  return 'font-normal text-[#A8A29E] dark:text-[#57606A]';
}

function getAffinityBarClass(pct: number): string {
  if (pct >= 65) return 'bg-[#1A6B70] dark:bg-[#3DA5AC]';
  if (pct >= 40) return 'bg-[#57606A] dark:bg-[#57606A]';
  return 'bg-[#DDD6C7] dark:bg-[#273649]';
}

function VoteBadge({ vote }: { vote?: VotePosition }) {
  if (!vote) {
    return (
      <span className="font-mono text-xs text-[#A8A29E] dark:text-[#57606A]">
        —
      </span>
    );
  }
  const label = getVoteLabel(vote);
  if (vote === 'SIM') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#1A6B70]/35 bg-[#1A6B70]/10 px-2 py-0.5 text-[11px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/35 dark:bg-[#3DA5AC]/12 dark:text-[#52B8BF]">
        {label}
      </span>
    );
  }
  if (vote === 'NAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B33A3A]/30 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
        {label}
      </span>
    );
  }
  if (vote === 'OBSTRUCAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-2 py-0.5 text-[11px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
      {label}
    </span>
  );
}

export function CompareView() {
  const {
    theme,
    ignoreConvictions,
    ideologyProfile,
    userBillPositions,
    compareIds,
    setCompareIds,
    clearCompare,
    parliamentarians,
  } = useAppContext();
  const [onlyDivergences, setOnlyDivergences] = useState(false);

  const isDark = theme === 'dark';
  const seriesColors = isDark
    ? ['#E8EDF2', '#3DA5AC', '#DF9F45']
    : ['#1B2430', '#1A6B70', '#B4761C'];

  const bills = useMemo(() => getKeyBills(), []);

  const selected = useMemo(
    () =>
      getParliamentariansByIds(compareIds, parliamentarians).map((p) => {
        const matchBreakdown = calculateIdeologicalMatchBreakdown(
          ideologyProfile,
          p.ideology,
          p.votes,
          bills,
          userBillPositions,
          p.casa
        );
        return {
          ...p,
          displayScore: p.objectiveScore,
          matchPct: matchBreakdown.totalPct,
          matchBreakdown,
        };
      }),
    [compareIds, ideologyProfile, userBillPositions, parliamentarians, bills]
  );

  const sortedAll = useMemo(
    () =>
      [...parliamentarians].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR')
      ),
    [parliamentarians]
  );

  const handleSlotChange = (slotIndex: number, newId: string) => {
    const next = [...compareIds];
    if (!newId) {
      next.splice(slotIndex, 1);
      setCompareIds(next);
      return;
    }

    const existingIdx = next.indexOf(newId);
    if (existingIdx !== -1 && existingIdx !== slotIndex) {
      next.splice(existingIdx, 1);
    }

    if (slotIndex < next.length) {
      next[slotIndex] = newId;
    } else {
      next.push(newId);
    }
    setCompareIds(next.slice(0, MAX_COMPARE));
  };

  const radarData = useMemo(() => {
    return PILLAR_METADATA.map((meta) => {
      const point: Record<string, string | number> = {
        pillar: meta.shortLabel,
      };
      selected.forEach((p, idx) => {
        const val = p.pillars[meta.key];
        point[`p${idx}`] = val === null ? 0 : val;
      });
      return point;
    });
  }, [selected]);

  const bestObjective = useMemo(() => {
    const eligible = selected.filter((p) => p.canHighlight);
    if (eligible.length < 2) return null;
    return Math.max(...eligible.map((p) => p.displayScore));
  }, [selected]);

  const bestMatch = useMemo(() => {
    if (selected.length < 2) return null;
    return Math.max(...selected.map((p) => p.matchPct));
  }, [selected]);

  const catalogSummary = useMemo(
    () => computeCatalogSummary(parliamentarians),
    [parliamentarians]
  );

  const equivalenceWarnings = useMemo(() => {
    if (selected.length < 2) return [] as string[];
    const warnings: string[] = [];
    const houses = new Set(selected.map((p) => p.casa));
    if (houses.size > 1) {
      warnings.push(
        'Comparação entre Casas distintas (Câmara × Senado): as estruturas da CEAP e CEAPS, regras de presença e dinâmica de proposições são diferentes — interprete comparações de volume com cautela.'
      );
    }
    const monthsList = selected
      .map((p) => p.activeMonths)
      .filter((m): m is number => typeof m === 'number' && Number.isFinite(m));
    if (monthsList.length >= 2) {
      const diff = Math.round(Math.max(...monthsList) - Math.min(...monthsList));
      if (diff >= 6) {
        warnings.push(
          `Períodos de exercício distintos: há diferença de ${diff} meses ativos entre os parlamentares selecionados; gastos e produção são anualizados para atenuar a distorção.`
        );
      }
    }
    if (selected.some((p) => p.excludedFromRanking)) {
      warnings.push(
        'Um ou mais parlamentares selecionados estão fora do ranking comparativo (cargo institucional, licença, cobertura ou mandato curto).'
      );
    }
    return warnings;
  }, [selected]);

  const hasYearlyHistory = useMemo(
    () => selected.some((p) => (p.yearlyHistory?.length ?? 0) > 0),
    [selected]
  );

  const hasYearlyScores = useMemo(
    () => selected.some((p) => (p.yearlyScores?.length ?? 0) > 0),
    [selected]
  );

  const { visibleBills, divergenceCount } = useMemo(() => {
    let divCount = 0;
    const filtered = bills.filter((bill) => {
      if (selected.length < 2) return true;
      const votes = selected.map(
        (p) => p.votes.find((v) => v.billId === bill.id)?.voto ?? 'AUSENTE'
      );
      const unique = new Set(votes);
      const isDivergent = unique.size > 1;
      if (isDivergent) divCount++;
      return onlyDivergences ? isDivergent : true;
    });
    return { visibleBills: filtered, divergenceCount: divCount };
  }, [bills, selected, onlyDivergences]);

  return (
    <div className="min-w-0 space-y-6">
      <LegislatureGraceBanner />
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#DDD6C7] pb-5 sm:flex-row sm:items-end dark:border-[#273649]">
        <div className="space-y-1">
          <Link
            href="/ranking"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar ao Ranking</span>
          </Link>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] dark:text-[#E8EDF2]">
            Comparador lado a lado
          </h1>
          <p className="max-w-2xl text-sm text-[#57606A] dark:text-[#94A3B8]">
            Contraste até 3 entre os {catalogSummary.activeInLegislature}{' '}
            parlamentares ativos na 57.ª Legislatura (
            {catalogSummary.eligibleForRanking} elegíveis ·{' '}
            {catalogSummary.excludedActive} fora do ranking comparativo) nos 5
            pilares objetivos e nos 8 eixos ideológicos.
          </p>
          {catalogSummary.incomingNextLeg > 0 && (
            <p className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              Transição 58.ª Legislatura: {catalogSummary.incomingNextLeg} novos
              eleitos para 2027 também disponíveis para consulta separada.
            </p>
          )}
          <div className="pt-1">
            <LegislatureSelector />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => setCompareIds(DEMO_TRIO)}
            className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 font-medium text-[#1B2430] transition-colors hover:bg-[#ECE7DC] dark:border-[#E8EDF2] dark:bg-transparent dark:text-[#E8EDF2] dark:hover:bg-[#E8EDF2] dark:hover:text-[#0E151D]"
          >
            Exemplo: Erika × Nikolas × Arthur
          </button>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="cursor-pointer font-medium text-[#57606A] underline underline-offset-2 hover:text-[#1B2430] dark:text-[#94A3B8]"
            >
              Limpar seleção
            </button>
          )}
        </div>
      </div>

      {/* Compact Ideology Engine */}
      <IdeologyEnginePanel compact />

      {/* 3 Compact Searchable Combobox Slots */}
      <section
        aria-label="Seleção de parlamentares para comparação"
        className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3"
      >
        {[0, 1, 2].map((slotIdx) => (
          <ParliamentarianCombobox
            key={slotIdx}
            slotIndex={slotIdx}
            selected={selected[slotIdx]}
            options={sortedAll}
            color={seriesColors[slotIdx]}
            isDark={isDark}
            onSelect={(id) => handleSlotChange(slotIdx, id)}
          />
        ))}
      </section>

      {selected.length === 0 ? (
        <div className="flex flex-col items-center justify-center border-y border-[#DDD6C7] bg-[#FAF8F3] px-6 py-16 text-center dark:border-[#273649] dark:bg-[#151F2B]">
          <Search
            aria-hidden="true"
            className="mb-3 h-8 w-8 text-[#A8A29E] dark:text-[#57606A]"
          />
          <p className="font-serif text-xl font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Escolha até 3 parlamentares para comparar
          </p>
          <p className="mt-1 max-w-md text-sm text-[#57606A] dark:text-[#94A3B8]">
            Use os seletores pesquisáveis acima ou carregue um trio pronto para
            contrastar os 5 pilares objetivos e os 8 eixos ideológicos lado a
            lado.
          </p>
          <button
            type="button"
            onClick={() => setCompareIds(DEMO_TRIO)}
            className="mt-5 min-h-10 cursor-pointer rounded bg-[#1A6B70] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#145559]"
          >
            Carregar trio de exemplo
          </button>
        </div>
      ) : (
        <>
          {/* Radar Overlay */}
          <section className="min-w-0 space-y-2">
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Sobreposição dos 5 pilares objetivos
            </h2>
            <div className="h-[340px] w-full min-w-0 overflow-hidden rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
              <CompareRadarChart
                data={radarData}
                selected={selected}
                seriesColors={seriesColors}
                isDark={isDark}
              />
            </div>
          </section>

          {/* Annual Score Evolution Overlay */}
          {hasYearlyScores && (
            <section className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  Evolução anual das notas (2023–2026)
                </h2>
                <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                  * 2026 em fechamento · Selos permanecem pelo mandato completo
                </span>
              </div>
              <div className="h-[260px] w-full min-w-0 overflow-hidden rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
                <CompareAnnualScoreChart
                  selected={selected}
                  seriesColors={seriesColors}
                  isDark={isDark}
                  gridColor={isDark ? '#273649' : '#DDD6C7'}
                  tickColor={isDark ? '#94A3B8' : '#57606A'}
                />
              </div>
            </section>
          )}

          {/* Equivalence Warnings */}
          {equivalenceWarnings.length > 0 && (
            <div
              role="status"
              aria-label="Avisos de equivalência na comparação"
              className="flex items-start gap-2.5 rounded-sm border border-[#B4761C]/35 border-l-4 border-l-[#B4761C] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] dark:border-[#DF9F45]/35 dark:border-l-[#DF9F45] dark:bg-[#451A03]/50 dark:text-[#FDE68A]"
            >
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <ul className="space-y-1 leading-relaxed">
                {equivalenceWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Side-by-side Table with Sticky Parliamentarian Header */}
          <section className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] md:overflow-x-visible dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[680px] border-collapse text-left md:min-w-0">
              <thead className="sticky top-20 z-20 bg-[#ECE7DC] shadow-[0_1px_0_0_#DDD6C7] dark:bg-[#151F2B] dark:shadow-[0_1px_0_0_#273649]">
                <tr className="border-b-2 border-[#1B2430] dark:border-[#E8EDF2]">
                  <th
                    scope="col"
                    className="w-56 px-4 py-3 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    Indicador
                  </th>
                  {selected.map((p, idx) => (
                    <th key={p.id} scope="col" className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: seriesColors[idx] }}
                        />
                        <ParliamentarianAvatar
                          nome={p.nome}
                          avatarUrl={p.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/parlamentar/${p.id}`}
                            className="block truncate text-sm font-semibold text-[#1B2430] hover:underline dark:text-[#E8EDF2]"
                          >
                            {p.nome}
                          </Link>
                          <span className="text-[11px] font-normal text-[#57606A] dark:text-[#94A3B8]">
                            {p.partido}-{p.uf} · {getHouseLabel(p.casa)}
                          </span>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                <tr>
                  <td className="px-4 py-3 text-xs font-medium text-[#57606A] dark:text-[#94A3B8]">
                    Integridade pública
                  </td>
                  {selected.map((p) => (
                    <td key={p.id} className="px-4 py-3">
                      <IntegrityBadge
                        factor={p.integrityFactor}
                        processLabel={p.integrityProcess}
                        compact
                      />
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-4 py-3 text-xs font-medium text-[#57606A] dark:text-[#94A3B8]">
                    Cobertura dos dados
                  </td>
                  {selected.map((p) => {
                    const count = p.availablePillarsCount ?? 5;
                    const pct = p.pillarCoveragePct ?? Math.round((count / 5) * 100);
                    return (
                      <td key={p.id} className="px-4 py-3 font-mono text-xs">
                        {count < 5 ? (
                          <span className="inline-flex items-center rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
                            Parcial ({count}/5 pilares · {pct}%)
                          </span>
                        ) : (
                          <span className="text-[#1F7A54] dark:text-[#3FB984]">
                            5/5 pilares · 100%
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr className="bg-[#F4F1EA]/70 dark:bg-[#0E151D]">
                  <td className="px-4 py-3 text-xs font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                    Nota de desempenho (0–10)
                  </td>
                  {selected.map((p) => {
                    const scoreColor = getObjectiveScoreColor(p.displayScore);
                    const isBest =
                      bestObjective !== null &&
                      p.canHighlight &&
                      p.displayScore === bestObjective;
                    return (
                      <td key={p.id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-serif text-2xl font-semibold tabular-nums ${scoreColor.textClass}`}
                          >
                            {formatScore(p.displayScore)}
                          </span>
                          <AwardBadge
                            score={p.objectiveScore}
                            excludedFromRanking={p.excludedFromRanking}
                            integrityFactor={p.integrityFactor}
                            compact
                          />
                          {isBest && (
                            <span className="text-[10px] font-semibold tracking-wider text-[#1B2430] uppercase dark:text-[#E8EDF2]">
                              Maior
                            </span>
                          )}
                        </div>
                        {p.integrityFactor < 1.0 && (
                          <p className="font-mono text-[10px] text-[#92400E] dark:text-[#FDE68A]">
                            Selos bloqueados (integridade pública)
                          </p>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="px-4 py-3 text-xs font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                    Match ideológico
                  </td>
                  {selected.map((p) => {
                    const isBest =
                      bestMatch !== null && p.matchPct === bestMatch;
                    const mb = p.matchBreakdown;
                    return (
                      <td key={p.id} className="px-4 py-3">
                        <div className="flex items-baseline gap-2">
                          <span
                            className={`font-serif text-2xl tabular-nums ${getAffinityColorClass(p.matchPct)}`}
                          >
                            {p.matchPct}%
                          </span>
                          {isBest && (
                            <span className="text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                              Mais alinhado
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                          {mb.totalVotesCast === 0
                            ? `0/${mb.eligibleBillsCount} votações elegíveis · base partidária`
                            : `${mb.totalVotesCast}/${mb.eligibleBillsCount} votações elegíveis${mb.abstencoesCount > 0 ? ` · ${mb.abstencoesCount} abst.` : ''}${mb.obstrucoesCount > 0 ? ` · ${mb.obstrucoesCount} obstr.` : ''}`}
                        </p>
                      </td>
                    );
                  })}
                </tr>

                <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                  <td
                    colSpan={selected.length + 1}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    Pilares objetivos (0 a 10)
                  </td>
                </tr>
                {PILLAR_METADATA.map((meta) => (
                  <tr key={meta.key}>
                    <td className="px-4 py-2.5 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {meta.label}{' '}
                      <span className="font-mono text-[10px] text-[#57606A] dark:text-[#57606A]">
                        ({meta.weightLabel})
                      </span>
                    </td>
                    {selected.map((p) => {
                      const val = p.pillars[meta.key];
                      const isUnavail =
                        val === null ||
                        p.pillarStatuses?.[meta.key] === 'unavailable';
                      if (isUnavail) {
                        return (
                          <td key={p.id} className="px-4 py-2.5">
                            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                              Sem dados (peso redistribuído)
                            </span>
                          </td>
                        );
                      }
                      const pColor = getObjectiveScoreColor(val);
                      return (
                        <td key={p.id} className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-12 font-serif text-sm font-semibold tabular-nums ${pColor.textClass}`}
                            >
                              {formatScore(val)}
                            </span>
                            <div className="h-[3px] flex-1 bg-[#DDD6C7] dark:bg-[#273649]">
                              <div
                                className={`h-full ${pColor.barClass}`}
                                style={{ width: `${val * 10}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                  <td
                    colSpan={selected.length + 1}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    Cota parlamentar
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                    Gasto anual vs. mediana de referência
                  </td>
                  {selected.map((p) => {
                    const { gastoAnual, medianaEstado, percentualAltoRisco } =
                      p.pillarDetails.eficienciaGastos;
                    const diff = Math.round(
                      ((gastoAnual - medianaEstado) / medianaEstado) * 100
                    );
                    return (
                      <td key={p.id} className="px-4 py-3 text-xs">
                        <div className="font-serif text-sm font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                          {formatCurrency(gastoAnual)}
                        </div>
                        <div className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          Mediana {p.uf}: {formatCurrency(medianaEstado)} (
                          <span
                            className={
                              diff <= 0
                                ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                                : 'text-[#92400E] dark:text-[#FDE68A]'
                            }
                          >
                            {diff > 0 ? `+${diff}` : diff}%
                          </span>
                          ) · Alto risco: {percentualAltoRisco}%
                        </div>
                      </td>
                    );
                  })}
                </tr>

                <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                  <td
                    colSpan={selected.length + 1}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>Afinidade nos 8 eixos ideológicos (−3 a +3)</span>
                      <span className="font-normal tracking-normal normal-case text-[10px]">
                        <span className="font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                          ≥ 65% alta
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#57606A] dark:text-[#DDD6C7]">
                          40–64% média
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#A8A29E] dark:text-[#57606A]">
                          &lt; 40% baixa
                        </span>
                      </span>
                    </div>
                  </td>
                </tr>
                {IDEOLOGY_AXES.map((axis) => (
                  <tr key={axis}>
                    <td className="px-4 py-2 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {AXIS_METADATA[axis].label}
                    </td>
                    {selected.map((p) => {
                      const axisMatch = calculateAxisMatch(
                        ideologyProfile[axis],
                        p.ideology[axis]
                      );
                      const val = p.ideology[axis];
                      return (
                        <td key={p.id} className="px-4 py-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-10 font-serif text-sm tabular-nums ${getAffinityColorClass(axisMatch)}`}
                            >
                              {axisMatch}%
                            </span>
                            <div className="h-[3px] w-14 bg-[#DDD6C7] dark:bg-[#273649]">
                              <div
                                className={`h-full ${getAffinityBarClass(axisMatch)}`}
                                style={{ width: `${axisMatch}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                              ({val > 0 ? `+${val}` : val})
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                  <td
                    colSpan={selected.length + 1}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>Projetos-chave</span>
                      {selected.length >= 2 && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-[11px] font-medium tracking-normal text-[#1B2430] normal-case select-none dark:text-[#E8EDF2]">
                          <input
                            type="checkbox"
                            checked={onlyDivergences}
                            onChange={(e) =>
                              setOnlyDivergences(e.target.checked)
                            }
                            className="h-3.5 w-3.5 accent-[#1A6B70]"
                          />
                          <span>
                            Mostrar apenas divergências ({divergenceCount})
                          </span>
                        </label>
                      )}
                    </div>
                  </td>
                </tr>
                {visibleBills.length === 0 ? (
                  <tr>
                    <td
                      colSpan={selected.length + 1}
                      className="px-4 py-6 text-center text-xs text-[#57606A] dark:text-[#94A3B8]"
                    >
                      Os parlamentares selecionados votaram de forma idêntica em
                      todos os projetos-chave listados.
                    </td>
                  </tr>
                ) : (
                  visibleBills.map((bill) => (
                    <tr key={bill.id}>
                      <td className="px-4 py-2.5 text-xs">
                        <span className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {bill.codigo}
                        </span>
                        <div className="text-[#57606A] dark:text-[#94A3B8]">
                          {bill.titulo}
                        </div>
                      </td>
                      {selected.map((p) => {
                        const vote = p.votes.find((v) => v.billId === bill.id)
                          ?.voto;
                        return (
                          <td key={p.id} className="px-4 py-2.5">
                            <VoteBadge vote={vote} />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}

                {hasYearlyHistory && (
                  <>
                    <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                      <td
                        colSpan={selected.length + 1}
                        className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                      >
                        Evolução anual (2023–2026)
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                        Meses em exercício no período
                      </td>
                      {selected.map((p) => (
                        <td
                          key={p.id}
                          className="px-4 py-3 font-mono text-xs text-[#1B2430] tabular-nums dark:text-[#E8EDF2]"
                        >
                          {p.activeMonths !== undefined
                            ? `${Math.round(p.activeMonths)} mês(es)`
                            : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-4 py-3 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                        Gastos anuais (CEAP/CEAPS)
                      </td>
                      {selected.map((p) => (
                        <td key={p.id} className="px-4 py-3 text-xs">
                          {p.yearlyHistory && p.yearlyHistory.length > 0 ? (
                            <ul className="space-y-1 font-mono text-[11px] tabular-nums">
                              {p.yearlyHistory.map((yh) => (
                                <li
                                  key={yh.year}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="text-[#57606A] dark:text-[#94A3B8]">
                                    {yh.year}:
                                  </span>
                                  <span className="text-[#1B2430] dark:text-[#E8EDF2]">
                                    {yh.emExercicio
                                      ? formatCurrency(yh.gasto)
                                      : 'Sem exercício'}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                              Sem histórico anual
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  </>
                )}

                <tr className="bg-[#ECE7DC] dark:bg-[#1D2A3A]">
                  <td
                    colSpan={selected.length + 1}
                    className="px-4 py-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]"
                  >
                    Fontes oficiais
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                    Verificação primária
                  </td>
                  {selected.map((p) => {
                    const links = buildOfficialParliamentarianLinks(
                      p.casa,
                      p.officialId
                    );
                    return (
                      <td key={p.id} className="px-4 py-3 text-xs">
                        <div className="flex flex-col gap-1.5">
                          <a
                            href={links.profile.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${links.profile.label} de ${p.nome} (abre em nova aba)`}
                            className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                          >
                            <span>Ficha oficial</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                          <a
                            href={links.eficienciaGastos.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${links.eficienciaGastos.label} de ${p.nome} (abre em nova aba)`}
                            className="inline-flex items-center gap-1 text-[#57606A] underline underline-offset-2 hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
                          >
                            <span>Despesas oficiais</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
