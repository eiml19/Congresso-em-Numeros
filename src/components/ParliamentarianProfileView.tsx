'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MinusCircle,
  Printer,
  Trophy,
  XCircle,
} from 'lucide-react';
import { METHODOLOGY_VERSION } from '@/data/methodologyChangelog';
import { getParliamentarianPublishedAwards } from '@/lib/awards';
import { formatPeriodYearsShort } from '@/lib/legislature';
import {
  buildOfficialParliamentarianLinks,
  getPillarSourceLink,
} from '@/lib/officialLinks';
import { buildReportIssueUrl } from '@/lib/siteConfig';
import { markRankingRestore } from '@/lib/rankingState';
import { MAX_COMPARE, useAppContext } from '@/context/AppContext';

const ProfileRadarChart = dynamic(
  () => import('@/components/charts/ProfileRadarChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-48 w-48 animate-pulse rounded-full bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const ProfileSpendingChart = dynamic(
  () => import('@/components/charts/ProfileSpendingChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-end justify-around gap-4 px-8 py-6">
        <div className="h-28 w-14 animate-pulse rounded-t bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
        <div className="h-36 w-14 animate-pulse rounded-t bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
        <div className="h-44 w-14 animate-pulse rounded-t bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const ProfileYearlyChart = dynamic(
  () => import('@/components/charts/ProfileYearlyChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-40 w-full animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const ProfileAnnualScoreChart = dynamic(
  () => import('@/components/charts/ProfileAnnualScoreChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-40 w-full animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);
import {
  AXIS_METADATA,
  IDEOLOGY_AXES,
  PILLAR_METADATA,
  calculateAxisMatch,
  calculateIdeologicalMatchBreakdown,
  classifyPoliticalSpectrum,
  computeEffectivePillarWeights,
  evaluateVoteAlignment,
  formatCurrency,
  formatScore,
  formatUpdatedAtPtBr,
  formatVotes,
  getExclusionBadgeLabel,
  getHouseLabel,
  getInstitutionalRoleLabel,
  getMandateTransitionLabel,
  getObjectiveScoreColor,
  getPresetLabel,
  getSpectrumLabel,
  getUserExpectedVote,
  getVoteLabel,
  isFloorLeader,
} from '@/lib/scoring';
import { getKeyBills } from '@/services/parliamentApi';
import {
  IdeologyAxis,
  Parliamentarian,
  PillarKey,
} from '@/types/parliament';
import { IntegrityBadge } from '@/components/IntegrityBadge';
import { AwardBadge } from '@/components/AwardBadge';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';
import { MathFormula } from '@/components/MathFormula';

interface ParliamentarianProfileViewProps {
  parliamentarian: Parliamentarian;
}

export function ParliamentarianProfileView({
  parliamentarian: p,
}: ParliamentarianProfileViewProps) {
  const {
    theme,
    ignoreConvictions,
    ideologyProfile,
    userBillPositions,
    activePreset,
    openQuiz,
    compareIds,
    toggleCompare,
    isInCompare,
    parliamentarians,
    catalogMeta,
  } = useAppContext();
  const periodYearsShort = formatPeriodYearsShort(catalogMeta);
  const officialLinks = useMemo(
    () => buildOfficialParliamentarianLinks(p.casa, p.officialId),
    [p.casa, p.officialId]
  );

  const isPillarUnavailable = (key: PillarKey) =>
    p.pillarStatuses?.[key] === 'unavailable' || p.pillars[key] === null;

  const [axisFilter, setAxisFilter] = useState<IdeologyAxis | 'todos'>('todos');
  const [openBreakdowns, setOpenBreakdowns] = useState<
    Record<PillarKey, boolean>
  >(() => ({
    atuacao: !isPillarUnavailable('atuacao') && (p.pillars.atuacao ?? 10) < 6,
    producao: !isPillarUnavailable('producao') && (p.pillars.producao ?? 10) < 6,
    eficienciaGastos:
      !isPillarUnavailable('eficienciaGastos') &&
      (p.pillars.eficienciaGastos ?? 10) < 6,
    transparencia:
      !isPillarUnavailable('transparencia') &&
      (p.pillars.transparencia ?? 10) < 6,
    privilegios:
      !isPillarUnavailable('privilegios') && (p.pillars.privilegios ?? 10) < 6,
  }));

  const effectiveWeights = useMemo(
    () =>
      p.pillarEffectiveWeights ??
      computeEffectivePillarWeights(p.pillars, p.pillarStatuses),
    [p.pillarEffectiveWeights, p.pillars, p.pillarStatuses]
  );

  const toggleBreakdown = (key: PillarKey) => {
    setOpenBreakdowns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const officialSourceUrl = p.officialId
    ? p.casa === 'camara'
      ? `https://www.camara.leg.br/deputados/${p.officialId}`
      : `https://www25.senado.leg.br/web/senadores/senador/-/perfil/${p.officialId}`
    : p.casa === 'camara'
      ? 'https://dadosabertos.camara.leg.br'
      : 'https://www25.senado.leg.br/web/transparencia/sen';

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#273649' : '#DDD6C7';
  const tickColor = isDark ? '#DDD6C7' : '#1B2430';
  const mutedTickColor = isDark ? '#94A3B8' : '#57606A';

  const bills = useMemo(() => getKeyBills(), []);
  const matchBreakdown = useMemo(
    () =>
      calculateIdeologicalMatchBreakdown(
        ideologyProfile,
        p.ideology,
        p.votes,
        bills,
        userBillPositions,
        p.casa
      ),
    [ideologyProfile, p.ideology, p.votes, bills, userBillPositions, p.casa]
  );
  const matchPct = matchBreakdown.totalPct;
  const availablePillarsCount = p.availablePillarsCount ?? 5;
  const pillarCoveragePct =
    p.pillarCoveragePct ?? Math.round((availablePillarsCount / 5) * 100);

  const selected = isInCompare(p.id);
  const compareFull = compareIds.length >= MAX_COMPARE && !selected;
  const displayScore = p.objectiveScore;
  const scoreColor = getObjectiveScoreColor(displayScore);
  const spectrumLabel = getSpectrumLabel(classifyPoliticalSpectrum(p.ideology));
  const isExcluded = Boolean(p.excludedFromRanking);
  const isPresident = p.exclusionReason === 'CARGO_INSTITUCIONAL';
  const exclusionBadge = getExclusionBadgeLabel(p.exclusionReason);
  const roleLabel = getInstitutionalRoleLabel(p.institutionalRole);
  const leaderTag = isFloorLeader(p.institutionalRole) ? roleLabel : null;
  const transitionLabel = getMandateTransitionLabel(p.mandateStatus2027);
  const isProportionalEligible =
    !isExcluded &&
    p.activeDays !== undefined &&
    p.activeDays >= 90 &&
    p.activeDays <= 300;

  const tooltipStyle = {
    backgroundColor: isDark ? '#151F2B' : '#FFFFFF',
    borderColor: isDark ? '#273649' : '#DDD6C7',
    color: isDark ? '#E8EDF2' : '#1B2430',
    borderRadius: '2px',
    fontSize: '12px',
  };

  const radarData = useMemo(
    () =>
      PILLAR_METADATA.map((meta) => {
        const val = p.pillars[meta.key];
        const unavailable =
          p.pillarStatuses?.[meta.key] === 'unavailable' || val === null;
        return {
          pillar: meta.shortLabel,
          score: unavailable ? 0 : val,
          unavailable,
          fullMark: 10,
        };
      }),
    [p.pillars, p.pillarStatuses]
  );

  const spendingChartData = useMemo(
    () => [
      {
        label: 'Gasto anual',
        valor: p.pillarDetails.eficienciaGastos.gastoAnual,
        fill:
          p.pillarDetails.eficienciaGastos.gastoAnual <=
          p.pillarDetails.eficienciaGastos.medianaEstado
            ? isDark
              ? '#3DA5AC'
              : '#1A6B70'
            : '#D97706',
      },
      {
        label: `Mediana ${p.uf}`,
        valor: p.pillarDetails.eficienciaGastos.medianaEstado,
        fill: isDark ? '#57606A' : '#57606A',
      },
      {
        label: `Maior gasto ${p.uf}`,
        valor: p.pillarDetails.eficienciaGastos.tetoEstado,
        fill: isDark ? '#273649' : '#DDD6C7',
      },
    ],
    [p.pillarDetails.eficienciaGastos, p.uf, isDark]
  );

  const voteRows = useMemo(() => {
    return bills
      .filter((bill) => axisFilter === 'todos' || bill.eixo === axisFilter)
      .map((bill) => {
        const record = p.votes.find((v) => v.billId === bill.id);
        const voto = record?.voto ?? 'AUSENTE';
        const userExpected = getUserExpectedVote(
          ideologyProfile,
          bill,
          userBillPositions
        );
        const status = evaluateVoteAlignment(
          ideologyProfile,
          bill,
          voto,
          userBillPositions
        );
        return { bill, voto, userExpected, status };
      });
  }, [bills, p.votes, ideologyProfile, userBillPositions, axisFilter]);

  const spendingDiffPct = useMemo(() => {
    const { gastoAnual, medianaEstado } = p.pillarDetails.eficienciaGastos;
    if (!medianaEstado) return 0;
    return Math.round(((gastoAnual - medianaEstado) / medianaEstado) * 1000) / 10;
  }, [p.pillarDetails.eficienciaGastos]);

  const executiveSummary = useMemo(() => {
    const activePillars = PILLAR_METADATA.map((meta) => {
      const score = p.pillars[meta.key];
      const unavailable =
        p.pillarStatuses?.[meta.key] === 'unavailable' ||
        score === null ||
        (isPresident && (meta.key === 'atuacao' || meta.key === 'producao'));
      const weight = effectiveWeights[meta.key] ?? meta.weight;
      const contribution = score !== null ? score * weight : 0;
      return { meta, score, weight, contribution, unavailable };
    }).filter(
      (
        item
      ): item is {
        meta: (typeof PILLAR_METADATA)[number];
        score: number;
        weight: number;
        contribution: number;
        unavailable: false;
      } => !item.unavailable && item.score !== null
    );

    const byContribution = [...activePillars].sort(
      (a, b) => b.contribution - a.contribution || b.score - a.score
    );
    const byRawScore = [...activePillars].sort(
      (a, b) => a.score - b.score || a.contribution - b.contribution
    );
    const strongest = byContribution[0] ?? null;
    const weakest = byRawScore.length > 1 ? byRawScore[0] : null;

    const isIncomingWithoutMandate =
      p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0;

    // Presença média real dos anos em exercício (yearlyHistory)
    const activeYearsWithPresence = (p.yearlyHistory ?? []).filter(
      (yh) => yh.emExercicio && yh.presencaPct !== null
    );
    let presencePct: number | null = null;
    if (activeYearsWithPresence.length > 0) {
      const totalMonths = activeYearsWithPresence.reduce(
        (acc, yh) => acc + Math.max(1, yh.mesesAtivos),
        0
      );
      const weighted = activeYearsWithPresence.reduce(
        (acc, yh) => acc + (yh.presencaPct ?? 0) * Math.max(1, yh.mesesAtivos),
        0
      );
      presencePct = Math.round(weighted / totalMonths);
    } else if (p.pillarDetails.atuacao.presencaPlenarioPct > 0) {
      presencePct = Math.round(p.pillarDetails.atuacao.presencaPlenarioPct);
    }

    const relatoriasCount = isIncomingWithoutMandate
      ? null
      : (p.pillarDetails.producao.camaraBreakdown?.relatoriasOficiais ??
        p.pillarDetails.producao.relatorias);

    const gastoAnual = p.pillarDetails.eficienciaGastos.gastoAnual;
    let gastoAnualCompact = '—';
    if (!isIncomingWithoutMandate && gastoAnual > 0) {
      if (gastoAnual >= 1_000_000) {
        gastoAnualCompact = `R$ ${(gastoAnual / 1_000_000).toFixed(1).replace('.', ',')} mi`;
      } else if (gastoAnual >= 1_000) {
        gastoAnualCompact = `R$ ${Math.round(gastoAnual / 1_000).toLocaleString('pt-BR')} mil`;
      } else {
        gastoAnualCompact = formatCurrency(gastoAnual);
      }
    } else if (!isIncomingWithoutMandate && gastoAnual === 0) {
      gastoAnualCompact = 'R$ 0';
    }

    return {
      strongest,
      weakest,
      presencePct,
      relatoriasCount,
      gastoAnual,
      gastoAnualCompact,
      isIncomingWithoutMandate,
    };
  }, [p, isPresident, effectiveWeights]);

  const activeFormulaTerms = PILLAR_METADATA.filter(
    (meta) =>
      p.pillarStatuses?.[meta.key] !== 'unavailable' &&
      p.pillars[meta.key] !== null &&
      effectiveWeights[meta.key] > 0
  ).map((meta) => {
    const wStr = effectiveWeights[meta.key].toFixed(2).replace('.', '{,}');
    const sStr = (p.pillars[meta.key] ?? 0).toFixed(2).replace('.', '{,}');
    return `${wStr} \\cdot ${sStr}`;
  });
  const formulaTex = `\\text{Nota de Desempenho} = ${activeFormulaTerms.join(' + ')} = ${p.objectiveScore.toFixed(2).replace('.', '{,}')}`;

  const official = p.officialDetails;
  const hasRealVotes =
    official?.votacoesReaisRecentes &&
    official.votacoesReaisRecentes.length > 0;

  const publishedAwards = useMemo(
    () => getParliamentarianPublishedAwards(p.id, parliamentarians),
    [p.id, parliamentarians]
  );

  return (
    <div className="space-y-8">
      {/* Cabeçalho exclusivo para impressão / PDF */}
      <div className="hidden border-b border-gray-300 pb-3 text-xs text-gray-700 print:block">
        <p className="font-serif text-base font-bold text-gray-900">
          Congresso em Números — Relatório de Perfil Parlamentar
        </p>
        <p className="mt-0.5 font-mono text-[11px]">
          Metodologia {METHODOLOGY_VERSION} · Período: {periodYearsShort} ·
          Coleta: {formatUpdatedAtPtBr(p.lastSyncedAt)} · Fonte oficial:{' '}
          {officialLinks.profile.url}
        </p>
      </div>

      {/* Top bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/ranking"
          onClick={() => markRankingRestore()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Voltar ao Ranking</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Imprimir ou salvar relatório do perfil em PDF"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#57606A] transition-colors hover:border-[#1B2430] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:border-[#E8EDF2] dark:hover:text-[#E8EDF2]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Imprimir / PDF</span>
          </button>
          <a
            href={officialLinks.profile.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${officialLinks.profile.label} (abre em nova aba)`}
            className="inline-flex min-h-9 items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#1A6B70] transition-colors hover:border-[#1A6B70] hover:bg-[#E3F1F1] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#3DA5AC] dark:hover:border-[#3DA5AC] dark:hover:bg-[#1D2A3A]"
          >
            <span>Ficha oficial</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <a
            href={buildReportIssueUrl({
              parliamentarianName: p.nome,
              parliamentarianId: p.id,
              pagePath: `/parlamentar/${p.id}`,
            })}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Reportar erro nos dados de ${p.nome} (abre em nova aba)`}
            className="inline-flex min-h-9 items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#57606A] transition-colors hover:border-[#1B2430] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:border-[#E8EDF2] dark:hover:text-[#E8EDF2]"
          >
            <span>Reportar erro</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <button
            type="button"
            disabled={compareFull}
            aria-pressed={selected}
            onClick={() => toggleCompare(p.id)}
            className={`min-h-9 cursor-pointer rounded border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
              selected
                ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                : 'border-[#1B2430] bg-[#FAF8F3] text-[#1B2430] hover:bg-[#1B2430] hover:text-white dark:border-[#E8EDF2] dark:bg-transparent dark:text-[#E8EDF2] dark:hover:bg-[#E8EDF2] dark:hover:text-[#0E151D]'
            }`}
          >
            {selected ? '✓ Na lista de comparação' : '+ Comparar lado a lado'}
          </button>
        </div>
      </div>

      {/* Judicial Alert Banner — ALWAYS VISIBLE (separated from Performance Score) */}
      {p.integrityFactor === 0.5 && (
        <div className="flex items-start gap-3 border border-[#B33A3A]/35 border-l-4 border-l-[#881337] bg-[#FDF2F2] p-4 text-[#881337] dark:border-[#DF6A6A]/40 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
          <Ban className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="text-sm font-semibold">
              Integridade Pública — Condenação definitiva (trânsito em julgado)
              {p.integrityTribunal ? ` · ${p.integrityTribunal}` : ''}
              {p.integrityProcess ? ` (${p.integrityProcess})` : ''}
            </p>
            <p>{p.integritySummary}</p>
            <p className="font-mono text-[11px]">
              Exibida separadamente da Nota de Desempenho ({formatScore(p.objectiveScore)}); bloqueia Selos Diamante, Ouro, Prata e Bronze.
            </p>
          </div>
        </div>
      )}

      {p.integrityFactor === 0.75 && (
        <div className="flex items-start gap-3 border border-[#B4761C]/35 border-l-4 border-l-[#92400E] bg-[#FFFBEB] p-4 text-[#92400E] dark:border-[#DF9F45]/40 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="text-sm font-semibold">
              Integridade Pública — Condenação em órgão colegiado (2.ª instância)
              {p.integrityTribunal ? ` · ${p.integrityTribunal}` : ''}
              {p.integrityProcess ? ` (${p.integrityProcess})` : ''}
            </p>
            <p>{p.integritySummary}</p>
            <p className="font-mono text-[11px]">
              Exibida separadamente da Nota de Desempenho ({formatScore(p.objectiveScore)}); bloqueia Selos Diamante, Ouro, Prata e Bronze.
            </p>
          </div>
        </div>
      )}

      {/* Ongoing Proceedings (Informative Only — Impact 0,00) */}
      {p.ongoingProceedings && p.ongoingProceedings.length > 0 && (
        <section
          aria-label="Processos em andamento sem condenação"
          className="rounded-sm border border-[#DDD6C7] border-l-4 border-l-[#57606A] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:border-l-[#94A3B8] dark:bg-[#151F2B]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Processos em andamento (sem condenação)
            </h2>
            <span className="inline-flex items-center rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
              Impacto na nota: 0,00
            </span>
          </div>

          <ul className="mt-3 divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] dark:divide-[#273649] dark:border-[#273649]">
            {p.ongoingProceedings.map((proc, idx) => {
              const verifiedPtBr = proc.verifiedAt.match(
                /^(\d{4})-(\d{2})-(\d{2})$/
              )
                ? `${proc.verifiedAt.slice(8, 10)}/${proc.verifiedAt.slice(5, 7)}/${proc.verifiedAt.slice(0, 4)}`
                : proc.verifiedAt;
              return (
                <li key={`${proc.caseNumber}-${idx}`} className="py-3 text-xs">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        {proc.title}
                      </p>
                      <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {proc.courtOrBody} ·{' '}
                        <span className="font-mono">{proc.caseNumber}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px]">
                        <span className="rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-1.5 py-0.5 text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8]">
                          {proc.status}
                        </span>
                        <span className="text-[#57606A] dark:text-[#94A3B8]">
                          Verificado em {verifiedPtBr}
                        </span>
                      </div>
                    </div>
                    <a
                      href={proc.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                    >
                      <span>Fonte oficial</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex flex-col justify-between gap-2 text-[11px] leading-relaxed text-[#57606A] sm:flex-row sm:items-center dark:text-[#94A3B8]">
            <p>
              Exibido apenas para fins de transparência. Processos em andamento
              não alteram a Nota Objetiva em respeito à presunção de inocência.
            </p>
            <a
              href={buildReportIssueUrl({
                parliamentarianName: p.nome,
                parliamentarianId: p.id,
                pagePath: `/parlamentar/${p.id}`,
                topic: 'Atualização ou arquivamento processual',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-medium text-[#1B2430] underline underline-offset-2 hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
            >
              Reportar atualização ou arquivamento ↗
            </a>
          </div>
        </section>
      )}

      {/* Institutional / Licensed / Short-Mandate Banner */}
      {isExcluded && exclusionBadge && (
        <div className="border border-[#DDD6C7] border-l-4 border-l-[#1B2430] bg-[#FAF8F3] p-4 text-xs text-[#57606A] dark:border-[#273649] dark:border-l-[#E8EDF2] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <p className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            {exclusionBadge}
            {isPresident && roleLabel ? ` · ${roleLabel}` : ''}
          </p>
          <p className="mt-1 leading-relaxed">
            {isPresident
              ? 'Por regimento interno, o Presidente da Casa não integra comissões temáticas e raramente vota em plenário. Por isso, não recebe Nota Objetiva comparativa (0–10) nem Match Ideológico, mas segue plenamente auditado em Eficiência de Gastos (Cota), Mordomias e Excessos, Transparência e Integridade (F_integridade).'
              : p.exclusionReason === 'LICENCIADO_EXECUTIVO'
                ? 'Parlamentar licenciado para exercer cargo no Poder Executivo (Ministério ou Secretaria). Permanece fora do ranking comparativo para evitar distorções, mas seus dados públicos seguem pesquisáveis.'
                : p.exclusionReason === 'MANDATO_ENCERRADO'
                  ? 'Parlamentar cujo mandato foi encerrado na 57.ª Legislatura (até 31/01/2027). O histórico permanece preservado e pesquisável para transparência, fora da classificação vigente da 58.ª Legislatura.'
                  : p.mandateStatus2027 === 'NOVO_MANDATO' &&
                      (p.activeDays ?? 0) === 0
                    ? 'Eleito(a) nas Eleições Gerais de outubro de 2026 para a 58.ª Legislatura (posse prevista em 01/02/2027). Permanece fora do ranking comparativo até completar o período mínimo de 90 dias de exercício efetivo no cargo.'
                    : `Cláusula de barreira de 90 dias: ${p.activeDays ?? 0} dia(s) de exercício efetivo registrados no período avaliado. Permanece fora do ranking comparativo para evitar notas artificialmente baixas.`}
          </p>
        </div>
      )}

      {/* Editorial Profile Header */}
      <section className="border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4">
            <ParliamentarianAvatar
              nome={p.nome}
              avatarUrl={p.avatarUrl}
              size="lg"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                  {p.partido}-{p.uf} · {getHouseLabel(p.casa)} · {spectrumLabel}
                  {p.idade ? ` · ${p.idade} anos` : ''}
                  {p.votosEleicao && !p.votosEstimados
                    ? ` · ${formatVotes(p.votosEleicao)} votos`
                    : ''}
                </p>
                {leaderTag && (
                  <span className="rounded-sm border border-[#1A6B70]/30 bg-[#1A6B70]/8 px-1.5 py-0.5 text-[10px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]">
                    {leaderTag}
                  </span>
                )}
                {transitionLabel && (
                  <span
                    className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${
                      p.mandateStatus2027 === 'NAO_CONTINUA'
                        ? 'border-[#DDD6C7] bg-[#E8EDF2] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A]/70 dark:text-[#94A3B8]'
                        : p.mandateStatus2027 === 'ELEITO_SENADOR' ||
                            p.mandateStatus2027 === 'ELEITO_DEPUTADO' ||
                            p.mandateStatus2027 === 'NOVO_MANDATO'
                          ? 'border-[#1A6B70]/30 bg-[#1A6B70]/8 text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]'
                          : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]'
                    }`}
                  >
                    {transitionLabel}
                  </span>
                )}
              </div>
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] dark:text-[#E8EDF2]">
                {p.nome}
              </h1>
              {(p.mandateStatus2027 === 'ELEITO_SENADOR' ||
                p.mandateStatus2027 === 'ELEITO_DEPUTADO') &&
                transitionLabel && (
                  <p className="mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm border border-[#1A6B70]/25 bg-[#1A6B70]/[0.06] px-2.5 py-1 text-[11px] text-[#57606A] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
                    <span>
                      <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        Cargo avaliado (57.ª Leg.):
                      </strong>{' '}
                      {p.cargo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                        Situação eleitoral (58.ª Leg. · 2027):
                      </strong>{' '}
                      {transitionLabel}
                    </span>
                  </p>
                )}
              <p className="max-w-xl text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                {p.biografiaCurta}
              </p>
              {isProportionalEligible && (
                <p className="text-xs italic text-[#57606A] dark:text-[#94A3B8]">
                  Avaliação proporcional a {p.activeDays} dias de exercício
                  efetivo no período.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <AwardBadge
                  score={p.objectiveScore}
                  excludedFromRanking={p.excludedFromRanking}
                  integrityFactor={p.integrityFactor}
                />
                <IntegrityBadge
                  factor={p.integrityFactor}
                  processLabel={p.integrityProcess}
                />
                {publishedAwards.map((aw) => (
                  <Link
                    key={`${aw.scope}-${aw.year ?? aw.legislatura}`}
                    href="/premiacoes"
                    title="Ver todas as premiações oficiais"
                    className="inline-flex items-center gap-1 rounded-sm border border-[#D9923B] bg-[#FDECC8] px-2 py-0.5 text-xs font-medium text-[#8A4B08] transition-colors hover:bg-[#FDE2A8] dark:border-[#E39652]/45 dark:bg-[#E39652]/14 dark:text-[#F0B27A] dark:hover:bg-[#E39652]/25"
                  >
                    <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{aw.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {!isExcluded ? (
            <div className="flex shrink-0 items-start gap-8">
              <div>
                <p className="text-[11px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                  Nota de desempenho
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <p
                    className={`font-serif text-4xl font-semibold tabular-nums ${scoreColor.textClass}`}
                  >
                    {formatScore(displayScore)}
                  </p>
                  {availablePillarsCount === 4 && (
                    <span className="rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
                      Parcial (4/5 pilares)
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                  Cobertura: {availablePillarsCount}/5 pilares ({pillarCoveragePct}%)
                </p>
              </div>

              <div
                className="h-16 w-px bg-[#DDD6C7] dark:bg-[#273649]"
                aria-hidden="true"
              />

              <div>
                <p className="text-[11px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                  Match ideológico
                </p>
                <p className="mt-1 font-serif text-4xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                  {matchPct}%
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                  {matchBreakdown.totalVotesCast === 0
                    ? `0/${matchBreakdown.eligibleBillsCount} votações elegíveis · base partidária`
                    : `${matchBreakdown.totalVotesCast}/${matchBreakdown.eligibleBillsCount} votações elegíveis`}
                </p>
                <button
                  type="button"
                  onClick={openQuiz}
                  className="mt-0.5 cursor-pointer text-[11px] font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                >
                  {getPresetLabel(activePreset)} · Ajustar
                </button>
              </div>
            </div>
          ) : (
            <div className="shrink-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-3 text-right dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Classificação comparativa
              </p>
              <p className="mt-0.5 font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Fora do Ranking
              </p>
              <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                {isPresident
                  ? 'Auditado em Gastos, Transparência, Mordomias e Integridade'
                  : p.exclusionReason === 'LICENCIADO_EXECUTIVO'
                    ? 'Licenciado (Executivo)'
                    : 'Mandato ativo < 90 dias'}
              </p>
            </div>
          )}
        </div>

        {/* Resumo do mandato (6 cards: 4 métricas principais + Ponto mais forte e Ponto mais fraco) */}
        <div
          aria-label="Resumo do mandato"
          className="mt-6 space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Resumo do mandato
            </h2>
            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              {periodYearsShort}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* 1. Presença */}
            <div className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {executiveSummary.presencePct !== null
                  ? `${executiveSummary.presencePct}%`
                  : '—'}
              </p>
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Presença
              </p>
            </div>

            {/* 2. Relatorias */}
            <div className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {executiveSummary.relatoriasCount !== null
                  ? executiveSummary.relatoriasCount.toLocaleString('pt-BR')
                  : '—'}
              </p>
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Relatorias
              </p>
            </div>

            {/* 3. Despesas anuais */}
            <div
              title={
                executiveSummary.gastoAnual > 0
                  ? `${formatCurrency(executiveSummary.gastoAnual)}/ano (${spendingDiffPct > 0 ? `+${spendingDiffPct}` : spendingDiffPct}% vs. mediana de ${p.uf})`
                  : undefined
              }
              className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]"
            >
              <p className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {executiveSummary.gastoAnualCompact}
              </p>
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Despesas anuais
                {executiveSummary.gastoAnual > 0 && (
                  <span
                    className={`ml-1.5 font-mono text-[11px] ${
                      spendingDiffPct <= 0
                        ? 'text-[#1F7A54] dark:text-[#3FB984]'
                        : 'text-[#B4761C] dark:text-[#DF9F45]'
                    }`}
                  >
                    ({spendingDiffPct > 0 ? `+${spendingDiffPct}` : spendingDiffPct}
                    % vs. {p.uf})
                  </span>
                )}
              </p>
            </div>

            {/* 4. Cobertura dos dados */}
            <div className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {executiveSummary.isIncomingWithoutMandate
                  ? '0%'
                  : `${pillarCoveragePct}%`}
              </p>
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Cobertura dos dados
                {!executiveSummary.isIncomingWithoutMandate && (
                  <span className="ml-1.5 font-mono text-[11px]">
                    ({availablePillarsCount}/5 pilares)
                  </span>
                )}
              </p>
            </div>

            {/* 5. Ponto mais forte */}
            <div className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
              {executiveSummary.strongest ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-serif text-2xl font-semibold tracking-tight text-[#1B2430] dark:text-[#E8EDF2]">
                    {executiveSummary.strongest.meta.shortLabel}
                  </p>
                  <span
                    className={`font-serif text-2xl font-semibold tabular-nums ${getObjectiveScoreColor(executiveSummary.strongest.score).textClass}`}
                  >
                    {formatScore(executiveSummary.strongest.score)}
                  </span>
                </div>
              ) : (
                <p className="font-serif text-3xl font-semibold text-[#57606A] dark:text-[#94A3B8]">
                  —
                </p>
              )}
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Ponto mais forte
                {executiveSummary.strongest && (
                  <span className="ml-1.5 font-mono text-[11px] text-[#1A6B70] dark:text-[#3DA5AC]">
                    (contribui +{formatScore(executiveSummary.strongest.contribution)} na nota)
                  </span>
                )}
              </p>
            </div>

            {/* 6. Ponto mais fraco */}
            <div className="rounded-md border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
              {executiveSummary.weakest ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-serif text-2xl font-semibold tracking-tight text-[#1B2430] dark:text-[#E8EDF2]">
                    {executiveSummary.weakest.meta.shortLabel}
                  </p>
                  <span
                    className={`font-serif text-2xl font-semibold tabular-nums ${getObjectiveScoreColor(executiveSummary.weakest.score).textClass}`}
                  >
                    {formatScore(executiveSummary.weakest.score)}
                  </span>
                </div>
              ) : (
                <p className="font-serif text-3xl font-semibold text-[#57606A] dark:text-[#94A3B8]">
                  —
                </p>
              )}
              <p className="mt-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Ponto mais fraco
              </p>
            </div>
          </div>
        </div>

        {/* LaTeX calculation — only for ranked parliamentarians */}
        {!isExcluded && (
          <div className="mt-6 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-3 dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="mb-1 text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Demonstrativo da fórmula oficial
            </p>
            <MathFormula
              tex={formulaTex}
              display
              className="text-sm text-[#1B2430] dark:text-[#E8EDF2]"
            />
          </div>
        )}
      </section>

      {/* Official Live Data */}
      {official && (
        <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Dados oficiais do mandato
            </h2>
            <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              {p.casa === 'camara'
                ? 'dadosabertos.camara.leg.br'
                : 'legis.senado.leg.br · adm.senado.gov.br'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-2 border-t border-[#DDD6C7] pt-3 text-xs dark:border-[#273649]">
              <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Identificação e gabinete
              </p>
              <dl className="space-y-1 text-[#57606A] dark:text-[#94A3B8]">
                {official.nomeCivil && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Nome civil:{' '}
                    </dt>
                    <dd className="inline">{official.nomeCivil}</dd>
                  </div>
                )}
                {p.sexo && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Gênero:{' '}
                    </dt>
                    <dd className="inline">
                      {p.sexo === 'F' ? 'Feminino' : 'Masculino'}
                    </dd>
                  </div>
                )}
                {p.idade && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Idade:{' '}
                    </dt>
                    <dd className="inline">{p.idade} anos</dd>
                  </div>
                )}
                {official.escolaridade && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Escolaridade:{' '}
                    </dt>
                    <dd className="inline">{official.escolaridade}</dd>
                  </div>
                )}
                {official.naturalidade && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Naturalidade:{' '}
                    </dt>
                    <dd className="inline">{official.naturalidade}</dd>
                  </div>
                )}
                {official.gabinete && (
                  <div>
                    <dt className="inline font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Gabinete:{' '}
                    </dt>
                    <dd className="inline">
                      Sala {official.gabinete.sala}, Prédio{' '}
                      {official.gabinete.predio}
                      {official.gabinete.telefone
                        ? ` · ${official.gabinete.telefone}`
                        : ''}
                    </dd>
                  </div>
                )}
                {(official.gabinete?.email || p.email) && (
                  <div className="font-mono text-[11px] text-[#1B2430] dark:text-[#E8EDF2]">
                    {official.gabinete?.email || p.email}
                  </div>
                )}
              </dl>
            </div>

            <div className="space-y-2 border-t border-[#DDD6C7] pt-3 text-xs dark:border-[#273649]">
              <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Atividade registrada ({periodYearsShort})
              </p>
              <dl className="grid grid-cols-2 gap-3 pt-1">
                {official.totalEventos2025 !== undefined && (
                  <div>
                    <dt className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      {p.casa === 'camara'
                        ? 'Eventos/sessões'
                        : 'Votações nominais'}
                    </dt>
                    <dd className="font-mono text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {official.totalEventos2025}
                    </dd>
                  </div>
                )}
                {official.totalDiscursos2025 !== undefined && (
                  <div>
                    <dt className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      Discursos
                    </dt>
                    <dd className="font-mono text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {official.totalDiscursos2025}
                    </dd>
                  </div>
                )}
                {official.totalFrentes !== undefined && (
                  <div>
                    <dt className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      Frentes
                    </dt>
                    <dd className="font-mono text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {official.totalFrentes}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                    {p.casa === 'senado' ? 'Relatorias' : 'Proposições / Autorias'}
                  </dt>
                  <dd className="font-mono text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {p.casa === 'senado'
                      ? p.pillarDetails.producao.relatorias
                      : p.pillarDetails.producao.requerimentosFiscalizacao}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2 border-t border-[#DDD6C7] pt-3 text-xs dark:border-[#273649]">
              <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Comissões e órgãos ativos
              </p>
              {official.comissoesAtivas && official.comissoesAtivas.length > 0 ? (
                <ul className="space-y-1.5 text-[#57606A] dark:text-[#94A3B8]">
                  {official.comissoesAtivas.slice(0, 5).map((c) => (
                    <li key={`${c.nome}-${c.cargo}`}>
                      <span className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        {c.nome}
                      </span>{' '}
                      <span className="text-[11px]">({c.cargo})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#57606A] dark:text-[#94A3B8]">
                  {p.comissaoPrincipal}
                </p>
              )}
            </div>
          </div>

          {p.casa === 'camara' && p.pillarDetails.producao.camaraBreakdown && (
            <div className="pt-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                  Detalhamento da produção legislativa ({periodYearsShort})
                </p>
                <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                  Indicadores descritivos (não alteram a fórmula atual do pilar)
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-[#DDD6C7] pt-3 sm:grid-cols-4 lg:grid-cols-7 dark:border-[#273649]">
                {[
                  {
                    label: 'PL / PEC / PLP',
                    value: p.pillarDetails.producao.camaraBreakdown.projetosLegislativos,
                  },
                  {
                    label: 'Requerimentos',
                    value: p.pillarDetails.producao.camaraBreakdown.requerimentos,
                  },
                  {
                    label: 'Autoria principal',
                    value: p.pillarDetails.producao.camaraBreakdown.autoriaPrincipal,
                  },
                  {
                    label: 'Coautoria',
                    value: p.pillarDetails.producao.camaraBreakdown.coautoria,
                  },
                  {
                    label: 'Norma jurídica',
                    value: p.pillarDetails.producao.camaraBreakdown.transformadasEmNorma,
                  },
                  {
                    label: 'Aprovadas / avanço',
                    value: p.pillarDetails.producao.camaraBreakdown.aprovadas,
                  },
                  {
                    label: 'Relatorias oficiais',
                    value: p.pillarDetails.producao.camaraBreakdown.relatoriasOficiais,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-2 dark:border-[#273649] dark:bg-[#151F2B]"
                  >
                    <dt className="text-[10px] font-medium text-[#57606A] dark:text-[#94A3B8]">
                      {stat.label}
                    </dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {official.proposicoesRecentes &&
            official.proposicoesRecentes.length > 0 && (
              <div className="pt-2">
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                  Proposições e autorias recentes ({periodYearsShort})
                </p>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[#DDD6C7] pt-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#273649]">
                  {official.proposicoesRecentes.map((pr, idx) => (
                    <div
                      key={`${pr.siglaTipo}-${pr.numero}-${idx}`}
                      className="text-xs"
                    >
                      <p className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                        {pr.siglaTipo} {pr.numero}/{pr.ano}
                      </p>
                      <p className="mt-0.5 line-clamp-3 text-[11px] leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                        {pr.ementa}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </section>
      )}

      {/* 5 Objective Pillars */}
      <section className="grid grid-cols-1 gap-8 border-b border-[#DDD6C7] pb-8 lg:grid-cols-12 dark:border-[#273649]">
        <div className="lg:col-span-5">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Perfil nos 5 pilares objetivos
          </h2>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Notas técnicas de 0 a 10 ({availablePillarsCount}/5 pilares ·{' '}
            {pillarCoveragePct}% de cobertura). Integridade pública exibida
            separadamente.
          </p>

          <div className="mt-4 h-[300px] w-full min-w-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-2 dark:border-[#273649] dark:bg-[#151F2B]">
            <ProfileRadarChart
              data={radarData}
              name={p.nome}
              strokeColor={isDark ? scoreColor.hexDark : scoreColor.hexLight}
              gridColor={gridColor}
              tickColor={tickColor}
              mutedTickColor={mutedTickColor}
              tooltipStyle={tooltipStyle}
            />
          </div>
        </div>

        <div className="lg:col-span-7">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Composição da nota
          </h2>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Peso, nota obtida e contribuição direta na média ponderada.
          </p>

          <div className="mt-4 divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
            {PILLAR_METADATA.map((meta) => {
              const rawScore = p.pillars[meta.key];
              const isUnavailable =
                p.pillarStatuses?.[meta.key] === 'unavailable' ||
                rawScore === null;
              const score = rawScore ?? 0;
              const effectiveWeight = effectiveWeights[meta.key] ?? 0;
              const weightRedistributed =
                !isUnavailable &&
                Math.abs(effectiveWeight - meta.weight) > 0.001;
              const effectiveWeightPct = (effectiveWeight * 100)
                .toFixed(1)
                .replace('.', ',')
                .replace(/,0$/, '');
              const contribution = score * effectiveWeight;
              const contributionTooltip = `Nota ${formatScore(score)} × peso ${effectiveWeightPct}% = +${formatScore(contribution)}`;
              const pillarColor = getObjectiveScoreColor(score);
              const isPartial =
                Boolean(p.isPartialData) &&
                (Boolean(p.partialPillars?.includes(meta.key)) ||
                  Boolean(p.pillarDetails[meta.key].dadoParcial));
              const admin =
                p.pillarDetails.transparencia.conformidadeAdministrativa;

              const notApplicableToPresident =
                isPresident &&
                (meta.key === 'atuacao' || meta.key === 'producao');

              return (
                <div
                  key={meta.key}
                  className={`px-4 py-3.5 ${
                    isUnavailable
                      ? 'bg-[#ECE7DC]/70 dark:bg-[#14161A]/60'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          isUnavailable
                            ? 'text-[#57606A] dark:text-[#94A3B8]'
                            : 'text-[#1B2430] dark:text-[#E8EDF2]'
                        }`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]"
                        title={
                          weightRedistributed
                            ? `Peso base ${meta.weightLabel}, ajustado para ${effectiveWeightPct}% pela redistribuição automática.`
                            : undefined
                        }
                      >
                        {isUnavailable
                          ? `${meta.weightLabel} → 0%`
                          : weightRedistributed
                            ? `${effectiveWeightPct}% (base ${meta.weightLabel})`
                            : meta.weightLabel}
                      </span>
                      {notApplicableToPresident && (
                        <span className="rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] px-1.5 py-0.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
                          Não aplicável (regimento)
                        </span>
                      )}
                      {!notApplicableToPresident && isUnavailable && (
                        <span className="rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] px-1.5 py-0.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
                          Sem dados na API oficial (peso redistribuído)
                        </span>
                      )}
                      {!notApplicableToPresident &&
                        !isUnavailable &&
                        isPartial && (
                          <span className="rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] px-1.5 py-0.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
                            Dado parcial · teto conservador
                          </span>
                        )}
                    </div>
                    <div className="font-serif text-base tabular-nums">
                      {notApplicableToPresident || isUnavailable ? (
                        <span className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                          —
                        </span>
                      ) : (
                        <>
                          <span
                            className={`font-semibold ${pillarColor.textClass}`}
                          >
                            {formatScore(score)}
                          </span>
                          <span
                            title={contributionTooltip}
                            className="ml-2 cursor-help font-sans text-[11px] text-[#57606A] underline decoration-dotted underline-offset-2 dark:text-[#94A3B8]"
                          >
                            contribui +{formatScore(contribution)} na nota
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {!notApplicableToPresident && !isUnavailable && (
                    <div className="mt-2 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                      <div
                        className={`h-full ${pillarColor.barClass}`}
                        style={{ width: `${score * 10}%` }}
                      />
                    </div>
                  )}
                  <p className="mt-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
                    {isUnavailable && !notApplicableToPresident
                      ? 'Peso redistribuído automaticamente entre os demais pilares por ausência de dados estruturados na API oficial.'
                      : (
                        <>
                          {meta.key === 'atuacao' &&
                            p.pillarDetails.atuacao.resumo}
                          {meta.key === 'producao' &&
                            p.pillarDetails.producao.resumo}
                          {meta.key === 'eficienciaGastos' &&
                            p.pillarDetails.eficienciaGastos.resumo}
                          {meta.key === 'transparencia' &&
                            `${p.pillarDetails.transparencia.resumo}${
                              p.pillarDetails.transparencia
                                .emendasRastreaveisPct !== null
                                ? ` Emendas rastreáveis: ${p.pillarDetails.transparencia.emendasRastreaveisPct.toFixed(1).replace('.', ',')}%.`
                                : ''
                            }`}
                          {meta.key === 'privilegios' &&
                            p.pillarDetails.privilegios.resumo}
                        </>
                      )}
                  </p>

                  {meta.key === 'transparencia' && admin && (
                    <div className="mt-2.5 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-3 py-2 text-[11px] text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold tracking-wide text-[#1B2430] uppercase dark:text-[#E8EDF2]">
                          Conformidade administrativa (separada de F_integridade)
                        </span>
                        <span className="font-mono">
                          {admin.glosasDisponivel ? (
                            <>
                              Glosas {periodYearsShort}: {admin.glosasQtd} (
                              {formatCurrency(admin.glosasValor)}
                              {admin.glosasPct !== undefined
                                ? ` · ${admin.glosasPct.toFixed(2).replace('.', ',')}%`
                                : ''}
                              )
                            </>
                          ) : admin.docComprovacaoPct !== undefined ? (
                            `Comprovação fiscal: ${admin.docComprovacaoPct.toFixed(1).replace('.', ',')}%`
                          ) : (
                            'Cota publicada na API oficial'
                          )}
                          {admin.topSupplierPct !== undefined && (
                            <span
                              title={
                                admin.topSupplierName
                                  ? `Maior fornecedor: ${admin.topSupplierName}`
                                  : undefined
                              }
                            >
                              {' · '}Maior fornecedor:{' '}
                              {admin.topSupplierPct
                                .toFixed(1)
                                .replace('.', ',')}
                              %
                            </span>
                          )}
                        </span>
                      </div>
                      {admin.emendasTotal !== undefined &&
                        admin.emendasTotal > 0 && (
                          <p className="mt-1 font-mono text-[11px] text-[#1B2430] dark:text-[#E8EDF2]">
                            Emendas {periodYearsShort}:{' '}
                            {formatCurrency(admin.emendasTotal)}
                            {admin.emendasPixPct !== undefined
                              ? ` (${admin.emendasPixPct.toFixed(1).replace('.', ',')}% em Transferência Especial / Emendas Pix)`
                              : ''}
                          </p>
                        )}
                      <p className="mt-1">{admin.emendasConformidadeResumo}</p>
                    </div>
                  )}

                  {/* Memória de Cálculo (Auditável) */}
                  {!notApplicableToPresident &&
                    p.pillarBreakdowns?.[meta.key] &&
                    p.pillarBreakdowns[meta.key].length > 0 && (
                      <div className="mt-2.5">
                        <button
                          type="button"
                          aria-expanded={openBreakdowns[meta.key]}
                          aria-controls={`breakdown-${meta.key}`}
                          onClick={() => toggleBreakdown(meta.key)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                        >
                          {openBreakdowns[meta.key] ? (
                            <>
                              <ChevronUp className="h-3 w-3" />
                              <span>Ocultar memória de cálculo</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3 w-3" />
                              <span>Ver memória de cálculo</span>
                            </>
                          )}
                        </button>

                        {openBreakdowns[meta.key] && (
                          <div
                            id={`breakdown-${meta.key}`}
                            className="mt-2 rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] p-3 text-xs dark:border-[#273649] dark:bg-[#0E151D]"
                          >
                            <p className="mb-2 text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                              Memória de cálculo — {meta.shortLabel}
                            </p>
                            <ul className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                              {p.pillarBreakdowns[meta.key].map((item, i) => {
                                const signedImpact =
                                  item.impact > 0
                                    ? `+${formatScore(item.impact)}`
                                    : item.impact < 0
                                      ? `−${formatScore(Math.abs(item.impact))}`
                                      : '0,00';
                                const impactColor =
                                  item.status === 'penalty'
                                    ? 'text-[#B33A3A] dark:text-[#DF6A6A]'
                                    : item.status === 'positive'
                                      ? 'text-[#1F7A54] dark:text-[#3FB984]'
                                      : item.status === 'missing'
                                        ? 'text-[#57606A] dark:text-[#94A3B8]'
                                        : 'text-[#1B2430] dark:text-[#E8EDF2]';
                                return (
                                  <li
                                    key={`${meta.key}-bd-${i}`}
                                    className="flex items-start justify-between gap-3 py-1.5"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                                        {item.label}
                                        {item.status === 'missing' && (
                                          <span className="ml-1.5 font-mono text-[10px] font-normal text-[#57606A] dark:text-[#94A3B8]">
                                            (sem dado público · neutro)
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-[11px] leading-snug text-[#57606A] dark:text-[#94A3B8]">
                                        {item.detail}
                                      </p>
                                      {item.sourceUrl && (
                                        <a
                                          href={item.sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                                        >
                                          <span>
                                            {item.sourceLabel ?? 'Fonte oficial'}
                                          </span>
                                          <ExternalLink className="h-2.5 w-2.5" />
                                        </a>
                                      )}
                                    </div>
                                    <span
                                      className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${impactColor}`}
                                    >
                                      {signedImpact}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD6C7] pt-2 text-[11px] dark:border-[#273649]">
                              <span className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                                {isUnavailable
                                  ? 'Pilar indisponível — peso redistribuído entre os demais pilares'
                                  : `Total do pilar: ${formatScore(score)} / 10,00 · ${contributionTooltip}`}
                              </span>
                              {(() => {
                                const pillarLink = getPillarSourceLink(
                                  p.casa,
                                  meta.key,
                                  p.officialId
                                );
                                return (
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    {p.lastSyncedAt && (
                                      <span className="text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                                        Coletado em{' '}
                                        {formatUpdatedAtPtBr(p.lastSyncedAt)}
                                      </span>
                                    )}
                                    <a
                                      href={pillarLink.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Fonte primária: ${pillarLink.label} (abre em nova aba)`}
                                      className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                                    >
                                      <span>{pillarLink.label}</span>
                                      <ExternalLink
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                </div>
              );
            })}

            {/* Pilar informativo separado: Outros (fora do cálculo, sem nota e sem 0,00) */}
            {!(p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0) && (() => {
              const priv = p.pillarDetails.privilegios;
              const auxVal = priv.auxilioMoradiaValor ?? 0;
              const segVal = priv.segurancaPrivadaValor ?? 0;
              const hasAuxValue = auxVal > 0;
              const hasSegValue = segVal > 0;

              return (
                <div className="bg-[#ECE7DC]/45 px-4 py-4 dark:bg-[#0E151D]/55">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                        Outros
                      </span>
                      <span className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
                        Informativo · fora da nota
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                    Exibido apenas por transparência — não entra no cálculo da
                    Nota Objetiva para evitar viés patrimonial ou punir
                    necessidades de segurança.
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Auxílio-moradia / Imóvel funcional */}
                    <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
                      <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                        Auxílio-moradia / Imóvel funcional
                      </p>
                      {hasAuxValue ? (
                        <>
                          <p className="mt-1 font-serif text-xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#E8EDF2]">
                            {formatCurrency(auxVal)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Auxílio-moradia registrado na CEAP {periodYearsShort}
                          </p>
                        </>
                      ) : priv.auxilioMoradia ? (
                        <>
                          <p className="mt-1 font-serif text-lg font-semibold text-[#1A3A5C] dark:text-[#E8EDF2]">
                            Recebe auxílio-moradia
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            {p.casa === 'senado' ? (
                              <a
                                href="https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                              >
                                <span>API Administrativa do Senado</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : (
                              `Registro identificado na CEAP ${periodYearsShort}`
                            )}
                          </p>
                        </>
                      ) : priv.imovelFuncional ? (
                        <>
                          <p className="mt-1 font-serif text-lg font-semibold text-[#1A3A5C] dark:text-[#E8EDF2]">
                            Imóvel funcional
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Ocupa imóvel funcional sem auxílio-moradia · Senado
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="mt-1 font-serif text-lg font-semibold text-[#57606A] dark:text-[#94A3B8]">
                            Não utiliza
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Sem reembolso de auxílio-moradia ou imóvel funcional
                            registrado
                          </p>
                        </>
                      )}
                    </div>

                    {/* Segurança privada */}
                    <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
                      <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                        Segurança privada (Cota {periodYearsShort})
                      </p>
                      {hasSegValue ? (
                        <>
                          <p className="mt-1 font-serif text-xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#E8EDF2]">
                            {formatCurrency(segVal)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Serviço de segurança pago pela cota parlamentar
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="mt-1 font-serif text-lg font-semibold text-[#57606A] dark:text-[#94A3B8]">
                            Sem gasto registrado
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Nenhuma despesa com segurança privada na cota em{' '}
                            {periodYearsShort}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {/* Alinhamento formal em votações (bancada e governo) */}
      {p.voteAlignment && (
        <section
          aria-label="Alinhamento formal em votações"
          className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
        >
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Alinhamento formal em votações (bancada e governo)
            </h2>
            <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Aderência do voto nominal às orientações formais registradas pelas
              lideranças
              {p.voteAlignment.yearsIncluded.length > 0
                ? ` (${p.voteAlignment.yearsIncluded[0]}–${p.voteAlignment.yearsIncluded[p.voteAlignment.yearsIncluded.length - 1]})`
                : ''}
              . Separado do <strong>Match Ideológico</strong> e sem qualquer
              impacto na <strong>Nota de Desempenho</strong>.
            </p>
          </div>

          {!p.voteAlignment.availableInHouse ? (
            <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-3 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Indisponível para o Senado Federal:
              </strong>{' '}
              {p.voteAlignment.source}. Nenhum valor é estimado por maioria de
              votos.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(
                [
                  {
                    label: 'Fidelidade à bancada / federação',
                    metric: p.voteAlignment.partyAlignment,
                  },
                  {
                    label: 'Alinhamento ao Governo',
                    metric: p.voteAlignment.govAlignment,
                  },
                ] as const
              ).map(({ label, metric }) => (
                <div
                  key={label}
                  className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]"
                >
                  <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                    {label}
                  </p>
                  {!metric || metric.totalEvaluatedVotes === 0 ? (
                    <>
                      <p className="mt-1.5 font-serif text-2xl font-semibold text-[#57606A] dark:text-[#94A3B8]">
                        —
                      </p>
                      <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
                        Sem votações com orientação formal individual registrada
                        (ex.: partidos em blocos parlamentares com sigla
                        truncada na API).
                      </p>
                    </>
                  ) : metric.lowCoverage ? (
                    <>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
                          Amostra insuficiente (&lt; 5 votações)
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {metric.alignedVotes} de {metric.totalEvaluatedVotes}{' '}
                        votações avaliáveis · {metric.abstencoes} abst. ·{' '}
                        {metric.obstrucoes} obstr.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 font-serif text-3xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#E8EDF2]">
                        {metric.alignmentPct?.toFixed(1).replace('.', ',')}%
                      </p>
                      <div className="mt-2 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                        <div
                          className="h-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
                          style={{
                            width: `${Math.min(100, metric.alignmentPct ?? 0)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-2 font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {metric.alignedVotes} alinhadas de{' '}
                        {metric.totalEvaluatedVotes} avaliáveis ·{' '}
                        {metric.divergentVotes} diverg. · {metric.abstencoes}{' '}
                        abst. · {metric.obstrucoes} obstr.
                      </p>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            Votações sem orientação formal ou com orientação{' '}
            <code className="font-mono">Liberado</code> são excluídas do
            denominador. <code className="font-mono">Obstrução</code> só conta
            como alinhada quando a própria orientação formal é{' '}
            <code className="font-mono">Obstrução</code>. Fonte:{' '}
            {p.voteAlignment.source}.
          </p>
        </section>
      )}

      {/* 8-Axis Ideological Alignment */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Afinidade nos 8 eixos ideológicos
            </h2>
            <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
              {official?.ideologyNote ??
                `Comparação com seu perfil (${getPresetLabel(activePreset)}).`}
            </p>
          </div>
          <span className="font-mono text-sm font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
            Match geral: {matchPct}%
          </span>
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-4 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#273649] dark:bg-[#151F2B]">
          {IDEOLOGY_AXES.map((axis) => {
            const meta = AXIS_METADATA[axis];
            const userVal = ideologyProfile[axis];
            const parlVal = p.ideology[axis];
            const axisMatch = calculateAxisMatch(userVal, parlVal);
            return (
              <div key={axis} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                    {meta.label}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                    {axisMatch}%
                  </span>
                </div>
                <div className="h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                  <div
                    className="h-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
                    style={{ width: `${axisMatch}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                  <span>Você: {userVal > 0 ? `+${userVal}` : userVal}</span>
                  <span>Parl.: {parlVal > 0 ? `+${parlVal}` : parlVal}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Real Senate Votes */}
      {hasRealVotes && (
        <section className="space-y-3 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Votações nominais recentes em plenário ({periodYearsShort})
            </h2>
            <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Últimas votações nominais registradas na API oficial, com o resumo
              e a ementa explicando o assunto específico de cada matéria.
            </p>
          </div>
          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3 pl-4">Data</th>
                  <th className="px-3 py-2.5">Matéria</th>
                  <th className="px-3 py-2.5">O que trata a matéria</th>
                  <th className="py-2.5 pr-4 pl-3 text-right">Voto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {official!.votacoesReaisRecentes!.map((rv, idx) => {
                  const mainExplanation = rv.ementa || rv.descricao;
                  const showProceduralDetail =
                    Boolean(rv.ementa) &&
                    Boolean(rv.descricao) &&
                    rv.descricao.toLowerCase() !== rv.ementa!.toLowerCase();
                  const votoUpper = rv.voto.trim().toUpperCase();
                  const voteBadgeClass =
                    votoUpper === 'SIM'
                      ? 'border-[#1F7A54]/35 bg-[#E6F4EE] text-[#14593C] dark:border-[#3FB984]/40 dark:bg-[#1F7A54]/20 dark:text-[#6EE7B7]'
                      : votoUpper === 'NÃO' || votoUpper === 'NAO'
                        ? 'border-[#B33A3A]/35 bg-[#FCEAEA] text-[#8E2626] dark:border-[#DF6A6A]/40 dark:bg-[#B33A3A]/20 dark:text-[#FCA5A5]'
                        : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#1B2430] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#E8EDF2]';

                  return (
                    <tr
                      key={`${rv.materia}-${idx}`}
                      className="align-top transition-colors hover:bg-[#F2EDE2]/70 dark:hover:bg-[#1D2A3A]/60"
                    >
                      <td className="py-3 pr-3 pl-4 font-mono whitespace-nowrap text-[#57606A] dark:text-[#94A3B8]">
                        {rv.data}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {rv.materiaUrl ? (
                          <a
                            href={rv.materiaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-semibold text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                          >
                            {rv.materia}
                            <ExternalLink
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        ) : (
                          <span className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                            {rv.materia}
                          </span>
                        )}
                        {rv.resultado && (
                          <span className="mt-0.5 block text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                            {rv.resultado}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {rv.apelido && (
                          <p className="font-serif text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                            {rv.apelido}
                          </p>
                        )}
                        <p
                          className={`${rv.apelido ? 'mt-0.5' : ''} leading-relaxed text-[#1B2430]/90 dark:text-[#E8EDF2]/90`}
                        >
                          {mainExplanation}
                        </p>
                        {showProceduralDetail && (
                          <p className="mt-1 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                            Deliberação: {rv.descricao}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 pl-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block rounded-sm border px-2 py-0.5 font-mono text-[11px] font-semibold ${voteBadgeClass}`}
                        >
                          {rv.voto}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Key Bills Comparison */}
      {p.votes.length > 0 && (
        <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Votações em projetos-chave vs. seu perfil
              </h2>
              <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                {matchBreakdown.totalVotesCast === 0
                  ? `Baixa cobertura (0/${matchBreakdown.eligibleBillsCount} votações elegíveis na Casa): sem votos nominais nos Projetos-Chave — Match estimado apenas pela linha partidária.`
                  : `${matchBreakdown.totalVotesCast}/${matchBreakdown.eligibleBillsCount} votações elegíveis na Casa (peso dos votos no Match: ${Math.round(matchBreakdown.voteWeight * 100)}%)${matchBreakdown.abstencoesCount > 0 ? ` · ${matchBreakdown.abstencoesCount} abstenção(ões)` : ''}${matchBreakdown.obstrucoesCount > 0 ? ` · ${matchBreakdown.obstrucoesCount} obstrução(ões)` : ''}.`}
              </p>
            </div>
            <select
              aria-label="Filtrar votações por eixo"
              value={axisFilter}
              onChange={(e) =>
                setAxisFilter(e.target.value as IdeologyAxis | 'todos')
              }
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="todos">Todos os eixos</option>
              {IDEOLOGY_AXES.map((axis) => (
                <option key={axis} value={axis}>
                  {AXIS_METADATA[axis].label}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-4 pl-4">Projeto</th>
                  <th className="px-3 py-2.5">Eixo</th>
                  <th className="px-3 py-2.5 text-center">Voto</th>
                  <th className="px-3 py-2.5 text-center">Seu perfil</th>
                  <th className="py-2.5 pr-4 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {voteRows.map(({ bill, voto, userExpected, status }) => (
                  <tr key={bill.id}>
                    <td className="py-3 pr-4 pl-4">
                      <span className="font-mono text-xs font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                        {bill.codigo}
                      </span>{' '}
                      <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {bill.data}
                      </span>
                      <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        {bill.titulo}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap text-[#57606A] dark:text-[#94A3B8]">
                      {AXIS_METADATA[bill.eixo].label}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {getVoteLabel(voto)}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                      {getVoteLabel(userExpected)}
                    </td>
                    <td className="py-3 pr-4 pl-3 text-right text-xs">
                      {status === 'alinhado' && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Alinhado
                        </span>
                      )}
                      {status === 'divergente' && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#57606A] dark:text-[#94A3B8]">
                          <XCircle className="h-3.5 w-3.5" />
                          Divergente
                        </span>
                      )}
                      {status === 'neutro' && (
                        <span className="inline-flex items-center gap-1 text-[#57606A]">
                          <MinusCircle className="h-3.5 w-3.5" />
                          Neutro
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Transparent Spending */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Cota parlamentar vs. mediana de referência
          </h2>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Variação em relação à mediana de {p.uf}:{' '}
            <strong
              className={`font-mono ${
                spendingDiffPct <= 0
                  ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                  : 'text-[#92400E] dark:text-[#FDE68A]'
              }`}
            >
              {spendingDiffPct > 0 ? `+${spendingDiffPct}` : spendingDiffPct}%
            </strong>
          </p>

          <div className="mt-4 h-[270px] w-full min-w-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
            <ProfileSpendingChart
              data={spendingChartData}
              gridColor={gridColor}
              tickColor={tickColor}
              mutedTickColor={mutedTickColor}
              tooltipStyle={tooltipStyle}
            />
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            Gastos abaixo ou iguais à mediana estadual partem de 10,00 (sem
            premiar parlamentares milionários), sofrendo penalidade progressiva
            acima da mediana e descontos adicionais para rubricas de maior risco
            (&gt;15%) e divulgação parlamentar (&gt;20%). Sem despesa registrada,
            aplica-se teto conservador (4,50 — dado parcial).{' '}
            <strong>Contexto:</strong> gastos elevados reduzem a eficiência de
            custos, mas não configuram irregularidade por si sós; as despesas
            variam conforme o tamanho do estado, passagens e estrutura de
            gabinete.
          </p>
          <p className="mt-2 text-xs">
            <a
              href={officialLinks.eficienciaGastos.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Consultar despesas oficiais: ${officialLinks.eficienciaGastos.label} (abre em nova aba)`}
              className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
            >
              <span>Consultar despesas oficiais na fonte ({officialLinks.eficienciaGastos.label})</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </p>
        </div>

        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Despesas por rubrica
            </h2>
            <div className="text-right">
              <span className="font-mono text-sm font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {formatCurrency(
                  p.pillarDetails.eficienciaGastos.gastoTotalMandato ??
                    p.pillarDetails.eficienciaGastos.gastoAnual
                )}
              </span>
              {p.pillarDetails.eficienciaGastos.gastoTotalMandato !== undefined &&
                p.pillarDetails.eficienciaGastos.mesesAtivos !== undefined && (
                  <p className="font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                    acumulado em {p.pillarDetails.eficienciaGastos.mesesAtivos}{' '}
                    meses · média{' '}
                    {formatCurrency(p.pillarDetails.eficienciaGastos.gastoAnual)}
                    /ano
                  </p>
                )}
            </div>
          </div>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Rubricas de maior risco:{' '}
            <strong
              className={`font-mono ${
                p.pillarDetails.eficienciaGastos.percentualAltoRisco > 15
                  ? 'text-[#92400E] dark:text-[#FDE68A]'
                  : 'text-[#1B2430] dark:text-[#E8EDF2]'
              }`}
            >
              {p.pillarDetails.eficienciaGastos.percentualAltoRisco}%
            </strong>
            {p.pillarDetails.eficienciaGastos.divulgacaoPct !== undefined && (
              <>
                {' · '}Divulgação:{' '}
                <strong
                  className={`font-mono ${
                    p.pillarDetails.eficienciaGastos.divulgacaoPct > 20
                      ? 'text-[#92400E] dark:text-[#FDE68A]'
                      : 'text-[#1B2430] dark:text-[#E8EDF2]'
                  }`}
                >
                  {p.pillarDetails.eficienciaGastos.divulgacaoPct}%
                </strong>
              </>
            )}
          </p>

          <div className="mt-4 divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
            {p.pillarDetails.eficienciaGastos.categorias.map((cat) => {
              const total = Math.max(
                1,
                p.pillarDetails.eficienciaGastos.gastoTotalMandato ??
                  p.pillarDetails.eficienciaGastos.gastoAnual
              );
              const pct = Math.min(100, Math.round((cat.valor / total) * 100));
              return (
                <div key={cat.categoria} className="px-4 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[#1B2430] dark:text-[#E8EDF2]">
                        {cat.categoria}
                      </span>
                      {cat.altoRisco && (
                        <span className="font-mono text-[10px] font-semibold text-[#92400E] uppercase dark:text-[#FDE68A]">
                          Alto risco
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {formatCurrency(cat.valor)}{' '}
                      <span className="text-[#57606A] dark:text-[#94A3B8]">
                        ({pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                    <div
                      className={
                        cat.altoRisco
                          ? 'h-full bg-[#B4761C]'
                          : 'h-full bg-[#1B2430] dark:bg-[#DDD6C7]'
                      }
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Evolução anual da Nota de Desempenho (2023–2026) */}
      {p.yearlyScores && p.yearlyScores.length > 0 && (
        <section className="space-y-4 border-t border-[#DDD6C7] pt-8 dark:border-[#273649]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Evolução anual da Nota de Desempenho ({periodYearsShort})
              </h2>
              <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Nota calculada ano a ano com normalização intra-ano por Casa
                (evita penalizar anos eleitorais). Os{' '}
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  Selos de Mérito (Diamante, Ouro, Prata e Bronze)
                </strong>{' '}
                continuam atribuídos exclusivamente sobre o mandato consolidado.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#1A6B70] dark:bg-[#3DA5AC]" />
                <span>Nota anual</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#1A3A5C] dark:border-[#7DA6D2]" />
                <span>Média {p.casa === 'camara' ? 'Câmara' : 'Senado'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#C46D29] dark:border-[#E39652]" />
                <span>Mandato ({formatScore(p.objectiveScore)})</span>
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full min-w-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
            <ProfileAnnualScoreChart
              yearlyScores={p.yearlyScores}
              houseAverages={catalogMeta?.yearlyHouseAverages?.[p.casa]}
              mandateScore={p.objectiveScore}
              casa={p.casa}
              isDark={isDark}
              gridColor={gridColor}
              tickColor={tickColor}
            />
          </div>

          {/* Mini-tabela acessível (WCAG 2.2) */}
          <div className="overflow-x-auto rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Notas anuais e pilares de {p.nome} entre 2023 e 2026
              </caption>
              <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
                <tr className="border-b border-[#1A6B70] text-[10px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                  <th scope="col" className="py-2 pr-2 pl-3">Ano</th>
                  <th scope="col" className="px-2 py-2 text-right">Nota</th>
                  <th scope="col" className="px-2 py-2 text-right">Atuação</th>
                  <th scope="col" className="px-2 py-2 text-right">Produção</th>
                  <th scope="col" className="px-2 py-2 text-right">Gastos</th>
                  <th scope="col" className="px-2 py-2 text-right">Transp.</th>
                  <th scope="col" className="py-2 pr-3 pl-2 text-right">Mordom.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] font-mono text-[11px] tabular-nums dark:divide-[#273649]">
                {p.yearlyScores.map((ys) => (
                  <tr key={ys.year}>
                    <th
                      scope="row"
                      className="py-2 pr-2 pl-3 font-semibold text-[#1A3A5C] dark:text-[#7DA6D2]"
                    >
                      {ys.year}
                      {ys.isClosingYear ? '*' : ''}
                    </th>
                    {!ys.eligible || ys.score === null ? (
                      <td
                        colSpan={6}
                        className="px-2 py-2 font-sans text-[#57606A] italic dark:text-[#94A3B8]"
                      >
                        <strong className="font-medium not-italic text-[#1B2430] dark:text-[#E8EDF2]">
                          {ys.leaveReason ||
                          ys.reason?.toLowerCase().includes('afastamento') ||
                          ys.reason?.toLowerCase().includes('licença')
                            ? 'Afastado / Licença'
                            : 'Sem exercício suficiente'}
                        </strong>
                        {ys.reason ? ` — ${ys.reason}` : ''}
                        {ys.activeDaysInYear !== undefined
                          ? ` (${ys.activeDaysInYear}d)`
                          : ''}
                      </td>
                    ) : (
                      <>
                        <td className="px-2 py-2 text-right font-serif text-xs font-bold text-[#1A6B70] dark:text-[#3DA5AC]">
                          {formatScore(ys.score)}
                          {ys.isPartial ? ' (4/5)' : ''}
                          {ys.isPartialYear && ys.activeDaysInYear !== undefined && (
                            <span
                              title={`Exercício parcial: ${ys.activeDaysInYear} dias efetivos no ano (normalização pro-rata aplicada)`}
                              className="ml-1 inline-block rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1 py-0.5 align-middle font-mono text-[9px] font-normal text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]"
                            >
                              Parcial ({ys.activeDaysInYear}d)
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {ys.pillars.atuacao !== null
                            ? formatScore(ys.pillars.atuacao)
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {ys.pillars.producao !== null
                            ? formatScore(ys.pillars.producao)
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {ys.pillars.gastos !== null
                            ? formatScore(ys.pillars.gastos)
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {ys.pillars.transparencia !== null
                            ? formatScore(ys.pillars.transparencia)
                            : '—'}
                        </td>
                        <td className="py-2 pr-3 pl-2 text-right">
                          {ys.pillars.mordomias !== null
                            ? formatScore(ys.pillars.mordomias)
                            : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            * Exercício de 2026 em fechamento (sujeito a lançamentos
            retroativos no prazo regimental de até 90 dias).
          </p>
        </section>
      )}

      {/* Evolução ano a ano no mandato */}
      {p.yearlyHistory && p.yearlyHistory.length > 0 && (
        <section className="space-y-4 border-t border-[#DDD6C7] pt-8 dark:border-[#273649]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Evolução ano a ano ({periodYearsShort})
              </h2>
              <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Acompanhe o gasto anual da cota{' '}
                {p.casa === 'camara' ? 'CEAP' : 'CEAPS'} (eixo esquerdo, em R$)
                e a presença relativa na Casa (eixo direito, 0–100% em relação
                ao P90 anual de{' '}
                {p.casa === 'camara' ? 'eventos' : 'votações nominais'}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#1A3A5C] dark:bg-[#7DA6D2]" />
                <span>Gasto {p.casa === 'camara' ? 'CEAP' : 'CEAPS'} (R$)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1A6B70] dark:bg-[#3DA5AC]" />
                <span>Presença relativa (%)</span>
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full min-w-0 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
            <ProfileYearlyChart
              data={p.yearlyHistory}
              casa={p.casa}
              isDark={isDark}
              gridColor={gridColor}
              tickColor={tickColor}
              mutedTickColor={mutedTickColor}
            />
          </div>

          <p className="rounded-sm border border-[#B4761C]/30 border-l-[3px] border-l-[#B4761C] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#78350F] dark:border-[#DF9F45]/30 dark:border-l-[#DF9F45] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
            <strong>Exercício de 2026 em fechamento:</strong> parlamentares
            possuem prazo regimental de até 90 dias para protocolar pedidos de
            reembolso, portanto os valores de 2026 estão sujeitos a lançamentos
            retroativos.
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {p.yearlyHistory.map((pt) => (
              <div
                key={pt.year}
                className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-2 text-xs dark:border-[#273649] dark:bg-[#151F2B]"
              >
                <p className="font-mono text-[11px] font-semibold text-[#1A3A5C] dark:text-[#7DA6D2]">
                  {pt.year}
                </p>
                {!pt.emExercicio ||
                (pt.activeDaysInYear !== undefined &&
                  pt.activeDaysInYear < 90) ? (
                  <div className="mt-1 space-y-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                    <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      {pt.leaveReason ||
                      (pt.activeDaysInYear !== undefined &&
                        pt.activeDaysInYear < 90 &&
                        pt.emExercicio)
                        ? 'Afastado / Licença'
                        : 'Sem exercício'}
                    </p>
                    {pt.leaveReason && (
                      <p className="text-[10px]">{pt.leaveReason}</p>
                    )}
                    {pt.activeDaysInYear !== undefined && (
                      <p className="font-mono text-[10px]">
                        {pt.activeDaysInYear} dias ativos
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-1 space-y-0.5 tabular-nums">
                    <p className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {formatCurrency(pt.gasto)}
                    </p>
                    <p className="text-[11px] text-[#1A6B70] dark:text-[#3DA5AC]">
                      Presença:{' '}
                      {pt.presencaPct !== null ? `${pt.presencaPct}%` : '—'} (
                      {pt.participacoes}{' '}
                      {p.casa === 'camara' ? 'ev.' : 'vot.'})
                    </p>
                    <p className="text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      {pt.activeDaysInYear !== undefined
                        ? `${pt.activeDaysInYear} dias ativos${pt.isPartialYear ? ' (parcial)' : ''}`
                        : `${pt.mesesAtivos}/12 meses ativos`}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
