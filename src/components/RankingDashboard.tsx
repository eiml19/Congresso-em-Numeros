'use client';

import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'next/navigation';
import { Link, useTransitionRouter } from 'next-view-transitions';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Info,
  Scale,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { MAX_COMPARE, useAppContext } from '@/context/AppContext';
import {
  PILLAR_METADATA,
  SPECTRUM_OPTIONS,
  calculateDistributionStats,
  calculateIdeologicalMatchBreakdown,
  classifyPoliticalSpectrum,
  computeCatalogSummary,
  formatScore,
  formatUpdatedAtPtBr,
  formatVotes,
  getExclusionBadgeLabel,
  getHouseLabel,
  getInstitutionalRoleLabel,
  getMandateTransitionLabel,
  getObjectiveScoreColor,
  getSpectrumLabel,
  isFloorLeader,
} from '@/lib/scoring';
import {
  filterParliamentarians,
  getFilterOptions,
  getKeyBills,
} from '@/services/parliamentApi';
import {
  GenderType,
  GovAlignmentBand,
  HouseType,
  IntegrityFilterOption,
  PillarKey,
  PoliticalSpectrum,
  SortOption,
} from '@/types/parliament';
import { formatPeriodLabel } from '@/lib/legislature';
import {
  downloadParliamentariansCsv,
  downloadParliamentariansJson,
} from '@/lib/exportData';
import {
  RankingYearFilter,
  consumeRankingStateIfRestoring,
  saveRankingState,
} from '@/lib/rankingState';
import type { RankingInitialData } from '@/lib/snapshotServer';
import { LegislatureGraceBanner } from '@/components/LegislatureGraceBanner';
import { LegislatureSelector } from '@/components/LegislatureSelector';
import { IdeologyEnginePanel } from '@/components/IdeologyEnginePanel';
import { IntegrityBadge } from '@/components/IntegrityBadge';
import { AwardBadge } from '@/components/AwardBadge';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';
import { MathFormula } from '@/components/MathFormula';

const PAGE_SIZE = 25;

function ColumnInfoTooltip({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="group/tip relative inline-flex items-center align-middle">
      <button
        type="button"
        aria-label={`Explicação sobre ${label}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        className="ml-1 inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-current opacity-70 transition-opacity hover:opacity-100 focus:opacity-100 focus:ring-1 focus:ring-[#1A6B70] focus:outline-none"
      >
        <Info className="h-3 w-3" aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full right-0 z-40 mt-1.5 w-64 rounded-sm border border-[#DDD6C7] bg-[#16324F] px-2.5 py-2 text-left font-sans text-[11px] font-normal tracking-normal text-[#F4F7FA] normal-case shadow-md transition-opacity dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2] ${
          open
            ? 'opacity-100'
            : 'opacity-0 group-focus-within/tip:opacity-100 group-hover/tip:opacity-100'
        }`}
      >
        {text}
      </span>
    </span>
  );
}
const PILLAR_SORT_MAP: Partial<
  Record<SortOption, { key: PillarKey; label: string; title: string }>
> = {
  'atuacao-desc': {
    key: 'atuacao',
    label: 'Atuação',
    title:
      'Ordenado pelo pilar Atuação em Plenário e Comissões (Nota Objetiva exibida abaixo)',
  },
  'producao-desc': {
    key: 'producao',
    label: 'Produção',
    title:
      'Ordenado pelo pilar Produção e Fiscalização Técnica (Nota Objetiva exibida abaixo)',
  },
  'gastos-desc': {
    key: 'eficienciaGastos',
    label: 'Gastos',
    title:
      'Ordenado pelo pilar Eficiência de Gastos (Nota Objetiva exibida abaixo)',
  },
  'transparencia-desc': {
    key: 'transparencia',
    label: 'Transparência',
    title:
      'Ordenado pelo pilar Transparência e Mandato (Nota Objetiva exibida abaixo)',
  },
  'mordomias-desc': {
    key: 'privilegios',
    label: 'Mordomias',
    title:
      'Ordenado pelo pilar Uso de Mordomias e Excessos (Nota Objetiva exibida abaixo)',
  },
};
const VALID_UFS = new Set([
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT',
  'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP',
  'TO',
]);

const YEAR_FILTER_OPTIONS: ReadonlyArray<{
  key: RankingYearFilter;
  label: string;
}> = [
  { key: 'mandato', label: 'Mandato completo (2023–2026)' },
  { key: 2023, label: '2023' },
  { key: 2024, label: '2024' },
  { key: 2025, label: '2025' },
  { key: 2026, label: '2026' },
];

function parseAnoParam(raw: string | null): RankingYearFilter | null {
  if (!raw) return null;
  const v = raw.trim();
  if (v === '2023' || v === '2024' || v === '2025' || v === '2026') {
    return Number(v) as 2023 | 2024 | 2025 | 2026;
  }
  if (v === 'mandato') return 'mandato';
  return null;
}

function RankingUrlSync({
  onUfFromUrl,
  onAnoFromUrl,
}: {
  onUfFromUrl: (uf: string) => void;
  onAnoFromUrl: (ano: RankingYearFilter) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const paramUf = (searchParams.get('uf') ?? '').toUpperCase().trim();
    if (VALID_UFS.has(paramUf)) {
      onUfFromUrl(paramUf);
    }
    const paramAno = parseAnoParam(searchParams.get('ano'));
    if (paramAno !== null) {
      onAnoFromUrl(paramAno);
    }
  }, [searchParams, onUfFromUrl, onAnoFromUrl]);
  return null;
}

interface RankingDashboardProps {
  initialData?: RankingInitialData | null;
}

export function RankingDashboard({
  initialData = null,
}: RankingDashboardProps) {
  const router = useTransitionRouter();
  const {
    ideologyProfile,
    userBillPositions,
    ignoreConvictions,
    setIgnoreConvictions,
    compareIds,
    toggleCompare,
    isInCompare,
    parliamentarians,
    catalogMeta,
    updatedAt,
    catalogLoading,
    catalogError,
    selectedLegislature,
    refreshCatalog,
    showToast,
  } = useAppContext();

  const [search, setSearch] = useState('');
  const [casa, setCasa] = useState<HouseType | 'todas'>('todas');
  const [uf, setUf] = useState('TODOS');
  const [partido, setPartido] = useState('TODOS');
  const [sexo, setSexo] = useState<GenderType | 'todos'>('todos');
  const [espectro, setEspectro] = useState<PoliticalSpectrum | 'todos'>(
    'todos'
  );
  const [integridade, setIntegridade] =
    useState<IntegrityFilterOption>('todos');
  const [minPillar, setMinPillar] = useState<PillarKey | 'todos'>('todos');
  const [govAlignmentBand, setGovAlignmentBand] =
    useState<GovAlignmentBand>('todos');
  const [showExcluded, setShowExcluded] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [selectedYear, setSelectedYear] =
    useState<RankingYearFilter>('mandato');
  const [sortBy, setSortBy] = useState<SortOption>('objective-desc');
  const [page, setPage] = useState(1);
  const pendingScrollYRef = useRef<number | null>(null);

  const handleSelectYear = useCallback((year: RankingYearFilter) => {
    setSelectedYear(year);
    setPage(1);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (year === 'mandato') {
        url.searchParams.delete('ano');
      } else {
        url.searchParams.set('ano', String(year));
      }
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const urlAno = parseAnoParam(sp.get('ano'));
      if (urlAno !== null) setSelectedYear(urlAno);
      const urlUf = (sp.get('uf') ?? '').toUpperCase().trim();
      if (VALID_UFS.has(urlUf)) {
        setUf(urlUf);
        setPage(1);
        return;
      }
    }
    const saved = consumeRankingStateIfRestoring();
    if (!saved) return;
    setSearch(saved.search ?? '');
    setCasa(saved.casa ?? 'todas');
    setUf(saved.uf ?? 'TODOS');
    setPartido(saved.partido ?? 'TODOS');
    setSexo(saved.sexo ?? 'todos');
    setEspectro(saved.espectro ?? 'todos');
    setIntegridade(saved.integridade ?? 'todos');
    setMinPillar(saved.minPillar ?? 'todos');
    setGovAlignmentBand(saved.govAlignmentBand ?? 'todos');
    if (saved.selectedYear) setSelectedYear(saved.selectedYear);
    setShowExcluded(Boolean(saved.showExcluded));
    setShowMoreFilters(Boolean(saved.showMoreFilters));
    setSortBy(saved.sortBy ?? 'objective-desc');
    setPage(saved.page ?? 1);
    if (typeof saved.scrollY === 'number' && saved.scrollY > 0) {
      pendingScrollYRef.current = saved.scrollY;
    }
  }, []);

  const persistRankingPosition = () => {
    saveRankingState({
      search,
      casa,
      uf,
      partido,
      sexo,
      espectro,
      integridade,
      minPillar,
      govAlignmentBand,
      selectedYear,
      showExcluded,
      showMoreFilters,
      sortBy,
      page,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  };

  const secondaryFilterCount =
    (sexo !== 'todos' ? 1 : 0) +
    (espectro !== 'todos' ? 1 : 0) +
    (integridade !== 'todos' ? 1 : 0) +
    (minPillar !== 'todos' ? 1 : 0) +
    (govAlignmentBand !== 'todos' ? 1 : 0) +
    (showExcluded ? 1 : 0);

  const deferredSearch = useDeferredValue(search);
  const deferredIdeology = useDeferredValue(ideologyProfile);
  const deferredBillPositions = useDeferredValue(userBillPositions);

  const hasLiveCatalog = parliamentarians.length > 50;
  const effectiveMeta = catalogMeta ?? initialData?.meta ?? null;
  const effectiveUpdatedAt =
    updatedAt ?? catalogMeta?.syncedAt ?? initialData?.updatedAt ?? undefined;
  const sourceParliamentarians =
    hasLiveCatalog || !initialData?.pageRows.length
      ? parliamentarians
      : initialData.pageRows;

  const hasReliableVotes = useMemo(() => {
    const eligible = sourceParliamentarians.filter((p) => !p.excludedFromRanking);
    if (eligible.length === 0) return false;
    const withRealVotes = eligible.filter(
      (p) => Boolean(p.votosEleicao) && !p.votosEstimados
    ).length;
    return withRealVotes / eligible.length >= 0.5;
  }, [sourceParliamentarians]);

  const effectiveSortBy: SortOption =
    sortBy === 'votes-desc' && !hasReliableVotes ? 'objective-desc' : sortBy;

  const filterOptions = useMemo(() => {
    if (!hasLiveCatalog && initialData?.filterOptions) {
      return initialData.filterOptions;
    }
    return getFilterOptions(parliamentarians);
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const catalogSummary = useMemo(() => {
    if (!hasLiveCatalog && initialData?.catalogSummary) {
      return initialData.catalogSummary;
    }
    return computeCatalogSummary(parliamentarians);
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const rows = useMemo(() => {
    const filtered = filterParliamentarians(sourceParliamentarians, {
      casa,
      uf,
      partido,
      search: deferredSearch,
      sexo,
      espectro,
      integridade,
      minPillar,
      minPillarScore: 7,
      govAlignmentBand,
      showExcluded,
    });
    const bills = getKeyBills();
    const isAnnual = selectedYear !== 'mandato';

    const mapped = filtered.map((p) => {
      const yearRec = isAnnual
        ? p.yearlyScores?.find((ys) => ys.year === selectedYear)
        : undefined;
      const effectiveExcluded = isAnnual
        ? !yearRec?.eligible
        : Boolean(p.excludedFromRanking);
      const displayScore = isAnnual
        ? (yearRec?.score ?? 0)
        : p.objectiveScore;
      const displayPillars = isAnnual && yearRec
        ? {
            atuacao: yearRec.pillars.atuacao,
            producao: yearRec.pillars.producao,
            eficienciaGastos: yearRec.pillars.gastos,
            transparencia: yearRec.pillars.transparencia,
            privilegios: yearRec.pillars.mordomias,
          }
        : p.pillars;
      const matchBreakdown = calculateIdeologicalMatchBreakdown(
        deferredIdeology,
        p.ideology,
        p.votes,
        bills,
        deferredBillPositions,
        p.casa
      );
      return {
        ...p,
        pillars: displayPillars,
        displayScore,
        isAnnualExcluded: isAnnual && !yearRec?.eligible,
        isAnnualPartial: isAnnual && Boolean(yearRec?.isPartial),
        isAnnualPartialYear: isAnnual && Boolean(yearRec?.isPartialYear),
        annualActiveDays: yearRec?.activeDaysInYear,
        annualCoverageCount: yearRec?.coverageCount,
        annualReason: yearRec?.reason,
        effectiveExcluded,
        matchPct: matchBreakdown.totalPct,
        matchBreakdown,
        spectrumLabel: getSpectrumLabel(classifyPoliticalSpectrum(p.ideology)),
      };
    });

    const enriched =
      isAnnual && !showExcluded
        ? mapped.filter((item) => !item.effectiveExcluded)
        : mapped;

    return enriched.sort((a, b) => {
      // Parlamentares fora do ranking (quando exibidos na busca ou filtro opcional) ficam após os elegíveis
      const aEx = a.effectiveExcluded ? 1 : 0;
      const bEx = b.effectiveExcluded ? 1 : 0;
      if (aEx !== bEx) return aEx - bEx;
      if (aEx === 1 && bEx === 1) {
        return a.nome.localeCompare(b.nome, 'pt-BR');
      }

      switch (effectiveSortBy) {
        case 'objective-desc':
          if (b.displayScore !== a.displayScore) {
            return b.displayScore - a.displayScore;
          }
          return a.nome.localeCompare(b.nome, 'pt-BR');
        case 'objective-asc':
          if (a.displayScore !== b.displayScore) {
            return a.displayScore - b.displayScore;
          }
          return a.nome.localeCompare(b.nome, 'pt-BR');
        case 'match-desc':
          if (b.matchPct !== a.matchPct) {
            return b.matchPct - a.matchPct;
          }
          return b.displayScore - a.displayScore;
        case 'match-asc':
          if (a.matchPct !== b.matchPct) {
            return a.matchPct - b.matchPct;
          }
          return b.displayScore - a.displayScore;
        case 'party-alignment-desc': {
          const getVal = (item: typeof a) => {
            const m = item.voteAlignment?.partyAlignment;
            return item.voteAlignment?.availableInHouse && m && !m.lowCoverage && m.alignmentPct !== null
              ? m.alignmentPct
              : -1;
          };
          const diff = getVal(b) - getVal(a);
          if (diff !== 0) return diff;
          return b.displayScore - a.displayScore;
        }
        case 'gov-alignment-desc': {
          const getVal = (item: typeof a) => {
            const m = item.voteAlignment?.govAlignment;
            return item.voteAlignment?.availableInHouse && m && !m.lowCoverage && m.alignmentPct !== null
              ? m.alignmentPct
              : -1;
          };
          const diff = getVal(b) - getVal(a);
          if (diff !== 0) return diff;
          return b.displayScore - a.displayScore;
        }
        case 'gov-alignment-asc': {
          const getVal = (item: typeof a) => {
            const m = item.voteAlignment?.govAlignment;
            return item.voteAlignment?.availableInHouse && m && !m.lowCoverage && m.alignmentPct !== null
              ? m.alignmentPct
              : 999;
          };
          const diff = getVal(a) - getVal(b);
          if (diff !== 0) return diff;
          return b.displayScore - a.displayScore;
        }
        case 'atuacao-desc': {
          const vA = a.pillars.atuacao ?? -1;
          const vB = b.pillars.atuacao ?? -1;
          if (vB !== vA) return vB - vA;
          return b.displayScore - a.displayScore;
        }
        case 'producao-desc': {
          const vA = a.pillars.producao ?? -1;
          const vB = b.pillars.producao ?? -1;
          if (vB !== vA) return vB - vA;
          return b.displayScore - a.displayScore;
        }
        case 'gastos-desc': {
          const vA = a.pillars.eficienciaGastos ?? -1;
          const vB = b.pillars.eficienciaGastos ?? -1;
          if (vB !== vA) return vB - vA;
          return b.displayScore - a.displayScore;
        }
        case 'transparencia-desc': {
          const vA = a.pillars.transparencia ?? -1;
          const vB = b.pillars.transparencia ?? -1;
          if (vB !== vA) return vB - vA;
          return b.displayScore - a.displayScore;
        }
        case 'mordomias-desc': {
          const vA = a.pillars.privilegios ?? -1;
          const vB = b.pillars.privilegios ?? -1;
          if (vB !== vA) return vB - vA;
          return b.displayScore - a.displayScore;
        }
        case 'age-desc': {
          const ageA = a.idade ?? -1;
          const ageB = b.idade ?? -1;
          if (ageB !== ageA) return ageB - ageA;
          return a.nome.localeCompare(b.nome, 'pt-BR');
        }
        case 'age-asc': {
          const ageA = a.idade ?? 999;
          const ageB = b.idade ?? 999;
          if (ageA !== ageB) return ageA - ageB;
          return a.nome.localeCompare(b.nome, 'pt-BR');
        }
        case 'votes-desc': {
          const vA = a.votosEleicao ?? -1;
          const vB = b.votosEleicao ?? -1;
          if (vB !== vA) return vB - vA;
          return a.nome.localeCompare(b.nome, 'pt-BR');
        }
        case 'name-asc':
          return a.nome.localeCompare(b.nome, 'pt-BR');
      }
    });
  }, [
    sourceParliamentarians,
    casa,
    uf,
    partido,
    deferredSearch,
    sexo,
    espectro,
    integridade,
    minPillar,
    govAlignmentBand,
    selectedYear,
    showExcluded,
    effectiveSortBy,
    deferredIdeology,
    deferredBillPositions,
    ignoreConvictions,
  ]);

  const annualExcludedCount = useMemo(() => {
    if (selectedYear === 'mandato' || !hasLiveCatalog) return 0;
    return parliamentarians.filter((p) => {
      if (p.id.startsWith('tse2026-') || p.isHistorical) return false;
      const rec = p.yearlyScores?.find((ys) => ys.year === selectedYear);
      return !rec?.eligible;
    }).length;
  }, [parliamentarians, selectedYear, hasLiveCatalog]);

  const isUsingInitialSeed =
    selectedYear === 'mandato' &&
    !hasLiveCatalog &&
    Boolean(initialData?.pageRows.length);
  const totalDisplayRows = isUsingInitialSeed
    ? (initialData?.totalEligibleCount ?? rows.length)
    : rows.length;
  const totalPages = Math.max(1, Math.ceil(totalDisplayRows / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = useMemo(
    () => (isUsingInitialSeed ? rows : rows.slice(pageStart, pageStart + PAGE_SIZE)),
    [rows, pageStart, isUsingInitialSeed]
  );

  useEffect(() => {
    if (catalogLoading || pageRows.length === 0) return;
    const targetY = pendingScrollYRef.current;
    if (targetY === null) return;
    pendingScrollYRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'instant' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [catalogLoading, pageRows]);

  const hasActiveFilters =
    search.trim() !== '' ||
    casa !== 'todas' ||
    uf !== 'TODOS' ||
    partido !== 'TODOS' ||
    sexo !== 'todos' ||
    espectro !== 'todos' ||
    integridade !== 'todos' ||
    minPillar !== 'todos' ||
    govAlignmentBand !== 'todos' ||
    selectedYear !== 'mandato' ||
    showExcluded ||
    sortBy !== 'objective-desc';

  const resetFilters = () => {
    setSearch('');
    setCasa('todas');
    setUf('TODOS');
    setPartido('TODOS');
    setSexo('todos');
    setEspectro('todos');
    setIntegridade('todos');
    setMinPillar('todos');
    setGovAlignmentBand('todos');
    handleSelectYear('mandato');
    setShowExcluded(false);
    setSortBy('objective-desc');
    setPage(1);
    showToast('Filtros redefinidos.');
  };

  const eligibleRows = useMemo(
    () => rows.filter((item) => !item.effectiveExcluded),
    [rows]
  );

  const distribution = useMemo(() => {
    if (isUsingInitialSeed && initialData?.distribution) {
      return initialData.distribution;
    }
    return calculateDistributionStats(eligibleRows.map((item) => item.displayScore));
  }, [eligibleRows, isUsingInitialSeed, initialData]);

  const averageMatch = useMemo(() => {
    if (eligibleRows.length === 0) return 0;
    return Math.round(
      eligibleRows.reduce((acc, item) => acc + item.matchPct, 0) /
        eligibleRows.length
    );
  }, [eligibleRows]);

  const handleUfFromUrl = useCallback((nextUf: string) => {
    setUf(nextUf);
    setPage(1);
  }, []);

  const handleAnoFromUrl = useCallback((nextAno: RankingYearFilter) => {
    setSelectedYear(nextAno);
    setPage(1);
  }, []);

  const avgColor = getObjectiveScoreColor(distribution.media);

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <RankingUrlSync
          onUfFromUrl={handleUfFromUrl}
          onAnoFromUrl={handleAnoFromUrl}
        />
      </Suspense>
      <LegislatureGraceBanner />
      {/* Editorial Hero */}
      <section className="border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
              {catalogLoading && !effectiveMeta
                ? 'Carregando base pré-processada do Congresso...'
                : effectiveMeta?.liveConnected
                  ? `Atualizado em ${formatUpdatedAtPtBr(effectiveUpdatedAt)}`
                  : 'Base local de contingência'}
            </p>

            <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
              Ranking do Congresso Nacional
            </h1>
            <p className="text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
              Todos os parlamentares em exercício avaliados pelas APIs oficiais
              com dois índices independentes:{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Nota objetiva (0 a 10)
              </strong>{' '}
              e{' '}
              <strong className="font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                Match ideológico (0% a 100%)
              </strong>
              .
            </p>
            <div className="pt-1">
              <LegislatureSelector />
            </div>
            {/* Seletor de recorte temporal (Mandato completo vs. Notas Anuais) */}
            <div
              role="group"
              aria-label="Recorte temporal do ranking"
              className="flex flex-wrap items-center gap-1.5 pt-2"
            >
              {YEAR_FILTER_OPTIONS.map((opt) => {
                const active = selectedYear === opt.key;
                return (
                  <button
                    key={String(opt.key)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectYear(opt.key)}
                    className={`cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                        : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#1A6B70] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {selectedYear !== 'mandato' && (
              <div className="space-y-1.5 pt-1 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                <p>
                  Exibindo <strong className="text-[#1B2430] dark:text-[#E8EDF2]">notas anuais de {selectedYear}</strong>{' '}
                  (normalizadas intra-ano por Casa).
                  {annualExcludedCount > 0 && (
                    <>
                      {' '}
                      <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                        {annualExcludedCount}
                      </strong>{' '}
                      parlamentar(es) fora do recorte por menos de 90 dias de
                      exercício ou cobertura insuficiente em {selectedYear}.
                    </>
                  )}{' '}
                  Os <strong>Selos de mérito</strong> permanecem referentes ao
                  mandato completo (2023–2026).
                </p>
                {selectedYear === 2026 && (
                  <p className="rounded-sm border border-[#B4761C]/30 border-l-[3px] border-l-[#B4761C] bg-[#FFFBEB] px-3 py-1.5 text-[11px] text-[#78350F] dark:border-[#DF9F45]/30 dark:border-l-[#DF9F45] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
                    <strong>Exercício de 2026 em fechamento:</strong> os valores
                    estão sujeitos a lançamentos retroativos (prazo regimental
                    de reembolso de até 90 dias).
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-6 pt-2 lg:pt-0">
            <div>
              <p className="text-[11px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Média objetiva
              </p>
              <p
                className={`mt-0.5 font-serif text-3xl font-semibold tabular-nums ${avgColor.textClass}`}
              >
                {formatScore(distribution.media)}
              </p>
            </div>
            <div
              className="h-12 w-px bg-[#DDD6C7] dark:bg-[#273649]"
              aria-hidden="true"
            />
            <div>
              <p className="text-[11px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Match médio
              </p>
              <p className="mt-0.5 font-serif text-3xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                {averageMatch}%
              </p>
            </div>
          </div>
        </div>

        {/* Distribution calibration strip (Média, Mediana, P25, P75, >= 8,00) */}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#DDD6C7] pt-3.5 text-xs dark:border-[#273649]">
          <span className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Distribuição da régua ({distribution.count})
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-serif text-sm tabular-nums">
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              P25:{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                {formatScore(distribution.p25)}
              </strong>
            </span>
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              Mediana:{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                {formatScore(distribution.mediana)}
              </strong>
            </span>
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              P75:{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                {formatScore(distribution.p75)}
              </strong>
            </span>
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              Diamante + Ouro (≥ 8,00):{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                {distribution.acimaDe8Count} ({distribution.acimaDe8Pct.toString().replace('.', ',')}%)
              </strong>
            </span>
          </div>
          <p className="w-full text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            Diferenças de poucos centésimos (ex.: <span className="font-mono">7,85</span> vs.{' '}
            <span className="font-mono">7,82</span>) configuram empate técnico — interprete a
            nota prioritariamente por faixa de desempenho.
          </p>
        </div>

        {/* Aviso explícito de neutralidade ideológica */}
        <div className="mt-4 flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/20 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs text-[#57606A] dark:border-[#3DA5AC]/25 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <Scale
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
          />
          <p>
            <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              Critério estritamente técnico:
            </strong>{' '}
            este ranking <strong>não considera</strong> se o que o parlamentar
            defende é bom ou ruim, porque isso é subjetivo e depende do ponto de
            vista de cada cidadão. Os selos de mérito representam um critério
            combinado de <strong>Desempenho + Integridade</strong> (nota na
            faixa e status <em>Sem condenação enquadrada</em>):{' '}
            <strong>Diamante</strong> (≥ 8,50), <strong>Ouro</strong>{' '}
            (8,00–8,49), <strong>Prata</strong> (7,50–7,99) e{' '}
            <strong>Bronze</strong> (7,00–7,49).
          </p>
        </div>
      </section>

      {/* Ideology Engine */}
      <IdeologyEnginePanel />

      {/* Filters & Ordering */}
      <section aria-label="Filtros e ordenação" className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-3">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
            />
            <input
              type="search"
              aria-label="Buscar parlamentar por nome, partido ou estado"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar nome, partido ou UF..."
              className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] py-1.5 pr-3 pl-8 text-sm text-[#1B2430] placeholder:text-[#57606A] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2] dark:focus:border-[#3DA5AC]"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filtrar por Casa legislativa"
              value={casa}
              onChange={(e) => {
                setCasa(e.target.value as HouseType | 'todas');
                setPage(1);
              }}
              className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="todas">Todas as Casas</option>
              <option value="camara">Câmara dos Deputados</option>
              <option value="senado">Senado Federal</option>
            </select>
          </div>

          <div className="lg:col-span-1">
            <select
              aria-label="Filtrar por Estado (UF)"
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setPage(1);
              }}
              className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="TODOS">UF</option>
              {filterOptions.ufs.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filtrar por Partido"
              value={partido}
              onChange={(e) => {
                setPartido(e.target.value);
                setPage(1);
              }}
              className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="TODOS">Todos os Partidos</option>
              {filterOptions.partidos.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Ordenar ranking"
              value={effectiveSortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-sm font-medium text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="objective-desc">Nota objetiva (↓)</option>
              <option value="objective-asc">Nota objetiva (↑)</option>
              <option value="match-desc">Match (↓)</option>
              <option value="match-asc">Match (↑)</option>
              <optgroup label="Por pilar individual">
                <option value="atuacao-desc">Maior Atuação</option>
                <option value="producao-desc">Maior Produção</option>
                <option value="gastos-desc">Maior Eficiência de Gastos</option>
                <option value="transparencia-desc">Maior Transparência</option>
                <option value="mordomias-desc">Menor uso de Mordomias</option>
              </optgroup>
              <optgroup label="Alinhamento formal (Câmara)">
                <option value="party-alignment-desc">Maior fidelidade à bancada</option>
                <option value="gov-alignment-desc">Maior alinhamento ao Governo</option>
                <option value="gov-alignment-asc">Menor alinhamento ao Governo</option>
              </optgroup>
              <option value="age-desc">Idade (mais velhos)</option>
              <option value="age-asc">Idade (mais jovens)</option>
              {hasReliableVotes && (
                <option value="votes-desc">Votos (↓)</option>
              )}
              <option value="name-asc">Nome (A–Z)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((prev) => !prev)}
              className={`inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-sm font-medium transition-colors ${
                showMoreFilters || secondaryFilterCount > 0
                  ? 'border-[#1A6B70] bg-[#1A6B70]/10 text-[#1A6B70] dark:border-[#3DA5AC] dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]'
                  : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#A8A29E] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Mais filtros
                {secondaryFilterCount > 0 ? ` (${secondaryFilterCount})` : ''}
              </span>
              {showMoreFilters ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Painel expansível: Filtros secundários */}
        {showMoreFilters && (
          <div className="space-y-3 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 dark:border-[#273649] dark:bg-[#151F2B]">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <select
                aria-label="Filtrar por gênero"
                value={sexo}
                onChange={(e) => {
                  setSexo(e.target.value as GenderType | 'todos');
                  setPage(1);
                }}
                className="w-full rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
              >
                <option value="todos">Gênero: Homens e Mulheres</option>
                <option value="M">Somente Homens</option>
                <option value="F">Somente Mulheres</option>
              </select>

              <select
                aria-label="Filtrar por posição política"
                value={espectro}
                onChange={(e) => {
                  setEspectro(e.target.value as PoliticalSpectrum | 'todos');
                  setPage(1);
                }}
                className="w-full rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
              >
                <option value="todos">Posição política: Todas</option>
                {SPECTRUM_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por integridade"
                value={integridade}
                onChange={(e) => {
                  setIntegridade(e.target.value as IntegrityFilterOption);
                  setPage(1);
                }}
                className="w-full rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
              >
                <option value="todos">Integridade: Todos</option>
                <option value="ficha-limpa">
                  Somente sem condenação enquadrada
                </option>
                <option value="condenacoes">Com condenação enquadrada</option>
              </select>

              <select
                aria-label="Filtrar por destaque em pilar (nota mínima 7,00)"
                value={minPillar}
                onChange={(e) => {
                  setMinPillar(e.target.value as PillarKey | 'todos');
                  setPage(1);
                }}
                className="w-full rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
              >
                <option value="todos">Pilar mínimo (≥ 7,00): Todos</option>
                {PILLAR_METADATA.map((meta) => (
                  <option key={meta.key} value={meta.key}>
                    {meta.shortLabel} ≥ 7,00
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por alinhamento formal ao Governo (Câmara)"
                value={govAlignmentBand}
                onChange={(e) => {
                  setGovAlignmentBand(e.target.value as GovAlignmentBand);
                  setPage(1);
                }}
                className="w-full rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
              >
                <option value="todos">Alinh. Governo: Todos</option>
                <option value="alto">Alto (≥ 75%)</option>
                <option value="medio">Moderado (40–74%)</option>
                <option value="baixo">Baixo (&lt; 40%)</option>
                <option value="indisponivel">Indisponível / Baixa cob.</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#DDD6C7] pt-2.5 dark:border-[#273649]">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#1B2430] select-none dark:text-[#E8EDF2]">
                <input
                  type="checkbox"
                  checked={showExcluded}
                  onChange={(e) => {
                    setShowExcluded(e.target.checked);
                    setPage(1);
                  }}
                  className="h-3.5 w-3.5 accent-[#1A6B70]"
                />
                <span>
                  Mostrar cargos institucionais, licenciados, encerrados e
                  eleitos 2027
                </span>
              </label>
            </div>
          </div>
        )}

        {catalogError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#B33A3A]/30 border-l-4 border-l-[#B33A3A] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B33A3A] dark:border-[#DF6A6A]/30 dark:bg-[#450A0A]/50 dark:text-[#FECACA]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <div>
                <strong>Não foi possível atualizar a base mais recente.</strong>{' '}
                Exibindo os dados já disponíveis localmente.
              </div>
            </div>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="cursor-pointer rounded border border-[#B33A3A]/40 bg-[#FAF8F3] px-3 py-1 font-medium text-[#B33A3A] transition-colors hover:bg-[#FEE2E2] dark:border-[#FECACA]/40 dark:bg-transparent dark:text-[#FECACA] dark:hover:bg-[#7F1D1D]/40"
            >
              Tentar novamente
            </button>
          </div>
        )}

        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57606A] dark:text-[#94A3B8]"
        >
          <span>
            Exibindo{' '}
            <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
              {totalDisplayRows === 0 ? 0 : pageStart + 1}–
              {Math.min(pageStart + PAGE_SIZE, totalDisplayRows)}
            </strong>{' '}
            de{' '}
            <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
              {totalDisplayRows}
            </strong>{' '}
            parlamentares
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="cursor-pointer font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {/* Loading Skeleton or Empty State */}
      {catalogLoading && sourceParliamentarians.length === 0 ? (
        <div
          aria-label="Carregando ranking de parlamentares"
          className="divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]"
        >
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-[#DDD6C7] dark:bg-[#273649]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-40 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
                  <div className="h-2.5 w-28 animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="h-4 w-12 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
                <div className="hidden h-4 w-10 animate-pulse rounded bg-[#DDD6C7] sm:block dark:bg-[#273649]" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center border-y border-[#DDD6C7] bg-[#FAF8F3] px-6 py-14 text-center dark:border-[#273649] dark:bg-[#151F2B]">
          <Search
            aria-hidden="true"
            className="mb-3 h-8 w-8 text-[#94A3B8] dark:text-[#57606A]"
          />
          <p className="font-serif text-lg font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Nenhum parlamentar corresponde aos filtros atuais.
          </p>
          <p className="mt-1 max-w-md text-xs text-[#57606A] dark:text-[#94A3B8]">
            Experimente remover algum filtro, buscar por outro nome ou incluir
            cargos institucionais e licenciados na pesquisa.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 min-h-10 cursor-pointer rounded border border-[#1B2430] bg-[#FAF8F3] px-4 py-2 text-xs font-medium text-[#1B2430] transition-colors hover:bg-[#1B2430] hover:text-white dark:border-[#E8EDF2] dark:bg-transparent dark:text-[#E8EDF2] dark:hover:bg-[#E8EDF2] dark:hover:text-[#0E151D]"
          >
            Limpar todos os filtros
          </button>
        </div>
      ) : (
        <>
          {/* Top Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#57606A] dark:text-[#94A3B8]">
              <span>
                Página{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {safePage}
                </strong>{' '}
                de{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {totalPages}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1B2430] hover:bg-[#E8EDF2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1B2430] hover:bg-[#E8EDF2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                >
                  <span>Próxima</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Desktop Editorial Table */}
          {(() => {
            const isObjectiveSort =
              effectiveSortBy === 'objective-desc' ||
              effectiveSortBy === 'objective-asc';
            const activeSortPillar = PILLAR_SORT_MAP[effectiveSortBy] ?? null;
            const isPerfColHighlighted =
              isObjectiveSort || Boolean(activeSortPillar);
            const isGovSort =
              effectiveSortBy === 'gov-alignment-desc' ||
              effectiveSortBy === 'gov-alignment-asc';
            const isFidelSort = effectiveSortBy === 'party-alignment-desc';
            return (
              <div className="hidden rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xs lg:block dark:border-[#273649] dark:bg-[#151F2B]">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-20 z-20 bg-[#E2EFEF] dark:bg-[#1D2A3A]">
                    <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                      <th scope="col" className="w-10 py-3 pr-2 pl-3 text-right">
                        #
                      </th>
                      <th scope="col" className="py-3 pr-3 pl-2">
                        Parlamentar
                      </th>
                      <th
                        scope="col"
                        title={
                          activeSortPillar
                            ? activeSortPillar.title
                            : 'Nota Objetiva de Desempenho (0 a 10)'
                        }
                        className={`w-28 px-3 py-3 text-right transition-colors ${
                          isPerfColHighlighted
                            ? 'bg-[#1B6B4A]/12 text-[#1B6B4A] dark:bg-[#3FB984]/16 dark:text-[#6EE7B7]'
                            : ''
                        }`}
                      >
                        <span className="inline-flex items-center justify-end">
                          {activeSortPillar ? activeSortPillar.label : 'Desempenho'}
                          <ColumnInfoTooltip
                            label="Nota de Desempenho"
                            text="Nota técnica fixa (0–10) baseada nos 5 pilares objetivos (Atuação, Produção, Gastos, Transparência e Mordomias), independente de ideologia."
                          />
                        </span>
                      </th>
                      <th
                        scope="col"
                        className="w-24 px-3 py-3 text-right text-[#1A6B70] dark:text-[#3DA5AC]"
                      >
                        <span className="inline-flex items-center justify-end">
                          Match
                          <ColumnInfoTooltip
                            label="Match Ideológico"
                            text="Afinidade (0–100%) calculada conforme o perfil ideológico que você selecionou no topo ou no Quiz, combinando os 8 eixos e os votos nos Projetos-Chave."
                          />
                        </span>
                      </th>
                      <th
                        scope="col"
                        title="Alinhamento formal à orientação do Governo (Câmara)"
                        className={`w-28 px-3 py-3 text-right transition-colors ${
                          isGovSort
                            ? 'bg-[#1A3A5C]/12 text-[#1A3A5C] dark:bg-[#7DA6D2]/18 dark:text-[#9FC2E8]'
                            : 'text-[#1A3A5C] dark:text-[#7DA6D2]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-end">
                          Alinh. Gov.
                          <ColumnInfoTooltip
                            label="Alinhamento ao Governo"
                            text="Percentual de votos em plenário aderentes à orientação formal registrada pela liderança do Governo (disponível para deputados da Câmara)."
                          />
                        </span>
                      </th>
                      <th
                        scope="col"
                        title="Fidelidade formal à orientação da bancada ou federação (Câmara)"
                        className={`w-28 px-3 py-3 text-right transition-colors ${
                          isFidelSort
                            ? 'bg-[#9A4D10]/12 text-[#9A4D10] dark:bg-[#E39652]/18 dark:text-[#F4B678]'
                            : 'text-[#9A4D10] dark:text-[#E39652]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-end">
                          Fidelidade
                          <ColumnInfoTooltip
                            label="Fidelidade Partidária"
                            text="Percentual de votos em plenário aderentes à orientação formal registrada pelo próprio partido, federação ou bloco na Câmara."
                          />
                        </span>
                      </th>
                      <th scope="col" className="w-24 px-3 py-3">
                        Integridade
                      </th>
                      <th
                        scope="col"
                        className="w-24 py-3 pr-3 pl-2 text-right"
                      >
                        Ação
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                    {pageRows.map((p, idx) => {
                      const globalRank = pageStart + idx + 1;
                      const selected = isInCompare(p.id);
                      const compareFull =
                        compareIds.length >= MAX_COMPARE && !selected;
                      const scoreColor = getObjectiveScoreColor(p.displayScore);
                      const isExcluded = Boolean(p.effectiveExcluded);
                      const isPresident =
                        p.exclusionReason === 'CARGO_INSTITUCIONAL';
                      const exclusionLabel = getExclusionBadgeLabel(
                        p.exclusionReason
                      );
                      const leaderTag = isFloorLeader(p.institutionalRole)
                        ? getInstitutionalRoleLabel(p.institutionalRole)
                        : null;
                      const mandateTag = getMandateTransitionLabel(
                        p.mandateStatus2027
                      );
                      const govMetric = p.voteAlignment?.availableInHouse
                        ? p.voteAlignment.govAlignment
                        : null;
                      const partyMetric = p.voteAlignment?.availableInHouse
                        ? p.voteAlignment.partyAlignment
                        : null;

                      return (
                        <tr
                          key={p.id}
                          onClick={() => {
                            persistRankingPosition();
                            router.push(`/parlamentar/${p.id}`);
                          }}
                          className="group cursor-pointer transition-colors even:bg-[#F7F4EC] hover:bg-[#F2EDE2] dark:even:bg-[#182330]/50 dark:hover:bg-[#1D2A3A]"
                        >
                          <td className="py-3 pr-2 pl-3 text-right font-mono text-xs text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                            {isExcluded ? '—' : globalRank}
                          </td>

                          <td className="py-3 pr-3 pl-2">
                            <div className="flex items-center gap-2.5">
                              <ParliamentarianAvatar
                                nome={p.nome}
                                avatarUrl={p.avatarUrl}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Link
                                    href={`/parlamentar/${p.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      persistRankingPosition();
                                    }}
                                    className="truncate text-sm font-semibold text-[#1B2430] group-hover:underline dark:text-[#E8EDF2]"
                                  >
                                    {p.nome}
                                  </Link>
                                  <AwardBadge
                                    score={p.objectiveScore}
                                    excludedFromRanking={p.excludedFromRanking}
                                    integrityFactor={p.integrityFactor}
                                    compact
                                    mandateNote={selectedYear !== 'mandato'}
                                  />
                                  {leaderTag && (
                                    <span className="rounded-sm border border-[#1A6B70]/30 bg-[#1A6B70]/8 px-1.5 py-0.5 text-[10px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]">
                                      {leaderTag}
                                    </span>
                                  )}
                                  {mandateTag &&
                                    (!isExcluded ||
                                      p.mandateStatus2027 ===
                                        'NOVO_MANDATO') && (
                                      <span
                                        title={
                                          p.mandateStatus2027 ===
                                            'ELEITO_SENADOR' ||
                                          p.mandateStatus2027 ===
                                            'ELEITO_DEPUTADO'
                                            ? `Cargo avaliado (57.ª Leg.): ${p.cargo} · Situação eleitoral (58.ª Leg. · 2027): ${mandateTag}`
                                            : undefined
                                        }
                                        className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${
                                          p.mandateStatus2027 === 'NAO_CONTINUA'
                                            ? 'border-[#DDD6C7] bg-[#E8EDF2] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A]/70 dark:text-[#94A3B8]'
                                            : p.mandateStatus2027 ===
                                                  'ELEITO_SENADOR' ||
                                                p.mandateStatus2027 ===
                                                  'ELEITO_DEPUTADO' ||
                                                p.mandateStatus2027 ===
                                                  'NOVO_MANDATO'
                                              ? 'border-[#1A6B70]/30 bg-[#1A6B70]/8 text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]'
                                              : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]'
                                        }`}
                                      >
                                        {mandateTag}
                                      </span>
                                    )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                                  <span className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                                    {p.partido}-{p.uf}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-sm px-1.5 py-0.25 text-[10px] font-semibold ${
                                      p.casa === 'camara'
                                        ? 'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
                                        : 'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]'
                                    }`}
                                  >
                                    {getHouseLabel(p.casa)}
                                  </span>
                                  {p.idade ? <span>· {p.idade}a</span> : null}
                                  {effectiveSortBy === 'votes-desc' &&
                                  p.votosEleicao &&
                                  !p.votosEstimados ? (
                                    <span>
                                      · {formatVotes(p.votosEleicao)} votos
                                    </span>
                                  ) : null}
                                </div>
                                {isExcluded && exclusionLabel && (
                                  <div className="mt-1 inline-block rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] px-1.5 py-0.5 text-[10px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]">
                                    {exclusionLabel}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 1. Desempenho (ou Pilar Individual ativo na ordenação) */}
                          <td
                            className={`px-3 py-3 text-right transition-colors ${
                              isPerfColHighlighted
                                ? 'bg-[#1B6B4A]/[0.05] dark:bg-[#3FB984]/[0.07]'
                                : ''
                            }`}
                          >
                            {isExcluded ? (
                              <span className="font-serif text-xs text-[#57606A] dark:text-[#94A3B8]">
                                —
                              </span>
                            ) : activeSortPillar ? (
                              (() => {
                                const pVal = p.pillars[activeSortPillar.key];
                                const pillarColor =
                                  pVal !== null
                                    ? getObjectiveScoreColor(pVal)
                                    : null;
                                return (
                                  <>
                                    {pVal !== null && pillarColor ? (
                                      <>
                                        <div
                                          className={`font-serif text-[17px] font-bold tabular-nums ${pillarColor.textClass}`}
                                        >
                                          {formatScore(pVal)}
                                        </div>
                                        <div className="mt-1 ml-auto h-[3px] w-16 bg-[#DDD6C7] dark:bg-[#273649]">
                                          <div
                                            className={`h-full ${pillarColor.barClass}`}
                                            style={{
                                              width: `${Math.min(100, pVal * 10)}%`,
                                            }}
                                          />
                                        </div>
                                      </>
                                    ) : (
                                      <span
                                        title="Pilar indisponível na API oficial"
                                        className="font-mono text-xs text-[#94A3B8] dark:text-[#57606A]"
                                      >
                                        —
                                      </span>
                                    )}
                                    <div
                                      title="Nota Objetiva geral (0 a 10)"
                                      className="mt-1 font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]"
                                    >
                                      Obj.: {formatScore(p.displayScore)}
                                    </div>
                                  </>
                                );
                              })()
                            ) : (
                              <>
                                <div
                                  className={`font-serif tabular-nums ${scoreColor.textClass} ${
                                    isObjectiveSort
                                      ? 'text-[17px] font-bold'
                                      : 'text-base font-semibold'
                                  }`}
                                >
                                  {formatScore(p.displayScore)}
                                </div>
                                <div className="mt-1 ml-auto h-[3px] w-16 bg-[#DDD6C7] dark:bg-[#273649]">
                                  <div
                                    className={`h-full ${scoreColor.barClass}`}
                                    style={{
                                      width: `${Math.min(100, p.displayScore * 10)}%`,
                                    }}
                                  />
                                </div>
                                {(selectedYear === 'mandato'
                                  ? p.isPartialData
                                  : p.isAnnualPartial) && (
                                  <div
                                    title={
                                      selectedYear === 'mandato'
                                        ? (p.partialReason ??
                                          'Nota parcial: verifique a cobertura de pilares no perfil.')
                                        : `Nota anual parcial (${p.annualCoverageCount ?? 4}/5 pilares disponíveis em ${selectedYear}).`
                                    }
                                    className="mt-1 inline-block rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1 py-0.5 font-mono text-[9px] text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]"
                                  >
                                    {((selectedYear === 'mandato'
                                      ? p.availablePillarsCount
                                      : p.annualCoverageCount) ?? 5) === 4
                                      ? 'Parcial 4/5'
                                      : 'Parcial'}
                                  </div>
                                )}
                                {selectedYear !== 'mandato' &&
                                  p.isAnnualPartialYear &&
                                  p.annualActiveDays !== undefined && (
                                    <div
                                      title={`Exercício parcial em ${selectedYear}: ${p.annualActiveDays} dias efetivos (normalização proporcional pro-rata aplicada).`}
                                      className="mt-1 inline-block rounded-sm border border-[#1A6B70]/35 bg-[#E3F1F1] px-1 py-0.5 font-mono text-[9px] text-[#145357] dark:border-[#3DA5AC]/35 dark:bg-[#1A6B70]/25 dark:text-[#8EE1E6]"
                                    >
                                      Ano parcial ({p.annualActiveDays}d)
                                    </div>
                                  )}
                              </>
                            )}
                          </td>

                          {/* 2. Match (Verde-petróleo) */}
                          <td className="px-3 py-3 text-right">
                            {isPresident ? (
                              <span className="font-serif text-xs text-[#57606A] dark:text-[#94A3B8]">
                                —
                              </span>
                            ) : (
                              <>
                                <div className="font-serif text-base font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                                  {p.matchPct}%
                                </div>
                                <div className="mt-1 ml-auto h-[3px] w-14 bg-[#DDD6C7] dark:bg-[#273649]">
                                  <div
                                    className="h-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
                                    style={{ width: `${p.matchPct}%` }}
                                  />
                                </div>
                                <div
                                  title={
                                    p.matchBreakdown.totalVotesCast === 0
                                      ? `0/${p.matchBreakdown.eligibleBillsCount} votações elegíveis na Casa · estimado pela linha partidária`
                                      : `${p.matchBreakdown.totalVotesCast}/${p.matchBreakdown.eligibleBillsCount} votações elegíveis na Casa (peso dos votos: ${Math.round(p.matchBreakdown.voteWeight * 100)}%)`
                                  }
                                  className="mt-1 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]"
                                >
                                  {p.matchBreakdown.totalVotesCast === 0
                                    ? `0/${p.matchBreakdown.eligibleBillsCount} v.`
                                    : `${p.matchBreakdown.totalVotesCast}/${p.matchBreakdown.eligibleBillsCount} v.`}
                                </div>
                              </>
                            )}
                          </td>

                          {/* 3. Alinhamento ao Governo (Azul-marinho / Azul-ardósia) */}
                          <td
                            className={`px-3 py-3 text-right transition-colors ${
                              isGovSort
                                ? 'bg-[#1A3A5C]/[0.06] dark:bg-[#7DA6D2]/[0.09]'
                                : ''
                            }`}
                          >
                            {!govMetric || govMetric.totalEvaluatedVotes === 0 ? (
                              <span
                                title={
                                  p.casa === 'senado'
                                    ? 'Indisponível na API oficial do Senado'
                                    : 'Sem votações com orientação formal do Governo'
                                }
                                className="font-mono text-xs text-[#94A3B8] dark:text-[#57606A]"
                              >
                                —
                              </span>
                            ) : govMetric.lowCoverage ? (
                              <span
                                title={`Amostra insuficiente: apenas ${govMetric.totalEvaluatedVotes} votação(ões) com orientação formal do Governo`}
                                className="inline-block rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-1.5 py-0.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]"
                              >
                                &lt;5 v.
                              </span>
                            ) : (
                              <>
                                <div
                                  className={`font-serif tabular-nums text-[#1A3A5C] dark:text-[#7DA6D2] ${
                                    isGovSort
                                      ? 'text-[17px] font-bold'
                                      : 'text-base font-semibold'
                                  }`}
                                >
                                  {govMetric.alignmentPct
                                    ?.toFixed(1)
                                    .replace('.', ',')}
                                  %
                                </div>
                                <div className="mt-1 ml-auto h-[3px] w-14 bg-[#DDD6C7] dark:bg-[#273649]">
                                  <div
                                    className="h-full bg-[#1A3A5C] dark:bg-[#7DA6D2]"
                                    style={{
                                      width: `${Math.min(100, govMetric.alignmentPct ?? 0)}%`,
                                    }}
                                  />
                                </div>
                                <div
                                  title={`${govMetric.alignedVotes} alinhadas de ${govMetric.totalEvaluatedVotes} votações com orientação formal do Governo`}
                                  className="mt-1 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]"
                                >
                                  {govMetric.totalEvaluatedVotes} v.
                                </div>
                              </>
                            )}
                          </td>

                          {/* 4. Fidelidade à Bancada (Âmbar / Ocre editorial) */}
                          <td
                            className={`px-3 py-3 text-right transition-colors ${
                              isFidelSort
                                ? 'bg-[#9A4D10]/[0.06] dark:bg-[#E39652]/[0.09]'
                                : ''
                            }`}
                          >
                            {!partyMetric ||
                            partyMetric.totalEvaluatedVotes === 0 ? (
                              <span
                                title={
                                  p.casa === 'senado'
                                    ? 'Indisponível na API oficial do Senado'
                                    : 'Sem orientação partidária individual registrada (ex.: bloco com sigla truncada na API)'
                                }
                                className="font-mono text-xs text-[#94A3B8] dark:text-[#57606A]"
                              >
                                —
                              </span>
                            ) : partyMetric.lowCoverage ? (
                              <span
                                title={`Amostra insuficiente: apenas ${partyMetric.totalEvaluatedVotes} votação(ões) com orientação formal da bancada`}
                                className="inline-block rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-1.5 py-0.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]"
                              >
                                &lt;5 v.
                              </span>
                            ) : (
                              <>
                                <div
                                  className={`font-serif tabular-nums text-[#9A4D10] dark:text-[#E39652] ${
                                    isFidelSort
                                      ? 'text-[17px] font-bold'
                                      : 'text-base font-semibold'
                                  }`}
                                >
                                  {partyMetric.alignmentPct
                                    ?.toFixed(1)
                                    .replace('.', ',')}
                                  %
                                </div>
                                <div className="mt-1 ml-auto h-[3px] w-14 bg-[#DDD6C7] dark:bg-[#273649]">
                                  <div
                                    className="h-full bg-[#9A4D10] dark:bg-[#E39652]"
                                    style={{
                                      width: `${Math.min(100, partyMetric.alignmentPct ?? 0)}%`,
                                    }}
                                  />
                                </div>
                                <div
                                  title={`${partyMetric.alignedVotes} alinhadas de ${partyMetric.totalEvaluatedVotes} votações com orientação formal da bancada/federação`}
                                  className="mt-1 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]"
                                >
                                  {partyMetric.totalEvaluatedVotes} v.
                                </div>
                              </>
                            )}
                          </td>

                          {/* 5. Integridade */}
                          <td className="px-3 py-3">
                            <IntegrityBadge
                              factor={p.integrityFactor}
                              processLabel={p.integrityProcess}
                              compact
                              minimalClean
                            />
                          </td>

                          {/* 6. Ação */}
                          <td className="py-3 pr-3 pl-2 text-right">
                            <button
                              type="button"
                              disabled={compareFull}
                              aria-pressed={selected}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompare(p.id);
                              }}
                              className={`cursor-pointer rounded px-2 py-1 text-xs whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                                selected
                                  ? 'bg-[#E3F1F1] font-semibold text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
                                  : 'font-medium text-[#1A6B70] hover:bg-[#E3F1F1] hover:text-[#145357] dark:text-[#3DA5AC] dark:hover:bg-[#1D2A3A] dark:hover:text-[#52B8BF]'
                              }`}
                            >
                              {selected ? '✓ Na lista' : '+ Comparar'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {/* Mobile & Tablet List */}
          <div className="divide-y divide-[#DDD6C7] border-y border-[#DDD6C7] bg-[#FAF8F3] lg:hidden dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
            {pageRows.map((p, idx) => {
              const globalRank = pageStart + idx + 1;
              const selected = isInCompare(p.id);
              const compareFull = compareIds.length >= MAX_COMPARE && !selected;
              const scoreColor = getObjectiveScoreColor(p.displayScore);
              const hasPenalty = p.integrityFactor < 1.0;
              const isExcluded = Boolean(p.excludedFromRanking);
              const isPresident = p.exclusionReason === 'CARGO_INSTITUCIONAL';
              const exclusionLabel = getExclusionBadgeLabel(p.exclusionReason);
              const leaderTag = isFloorLeader(p.institutionalRole)
                ? getInstitutionalRoleLabel(p.institutionalRole)
                : null;
              const mandateTag = getMandateTransitionLabel(p.mandateStatus2027);

              return (
                <article
                  key={p.id}
                  onClick={() => {
                    persistRankingPosition();
                    router.push(`/parlamentar/${p.id}`);
                  }}
                  className="cursor-pointer px-4 py-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ParliamentarianAvatar
                        nome={p.nome}
                        avatarUrl={p.avatarUrl}
                        size="sm"
                      />
                      <div>
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-mono text-[11px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                            {isExcluded ? '—' : `${globalRank}.`}
                          </span>
                          <Link
                            href={`/parlamentar/${p.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              persistRankingPosition();
                            }}
                            className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]"
                          >
                            {p.nome}
                          </Link>
                          <AwardBadge
                            score={p.objectiveScore}
                            excludedFromRanking={p.excludedFromRanking}
                            integrityFactor={p.integrityFactor}
                            compact
                          />
                          {leaderTag && (
                            <span className="rounded-sm border border-[#1A6B70]/30 bg-[#1A6B70]/8 px-1 py-0.5 text-[9px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:text-[#3DA5AC]">
                              {leaderTag}
                            </span>
                          )}
                          {mandateTag &&
                            (!isExcluded ||
                              p.mandateStatus2027 === 'NOVO_MANDATO') && (
                            <span
                              className={`rounded-sm border px-1 py-0.5 text-[9px] font-medium ${
                                p.mandateStatus2027 === 'NAO_CONTINUA'
                                  ? 'border-[#DDD6C7] bg-[#E8EDF2] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A]/70 dark:text-[#94A3B8]'
                                  : p.mandateStatus2027 === 'ELEITO_SENADOR' ||
                                      p.mandateStatus2027 ===
                                        'ELEITO_DEPUTADO' ||
                                      p.mandateStatus2027 === 'NOVO_MANDATO'
                                    ? 'border-[#1A6B70]/30 bg-[#1A6B70]/8 text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#3DA5AC]'
                                    : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]'
                              }`}
                            >
                              {mandateTag}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                          {p.partido}-{p.uf} · {getHouseLabel(p.casa)}
                          {p.idade ? ` · ${p.idade} anos` : ''}
                        </p>
                        {isExcluded && exclusionLabel && (
                          <span className="mt-1 inline-block rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] px-1.5 py-0.5 text-[10px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#DDD6C7]">
                            {exclusionLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={compareFull}
                      aria-pressed={selected}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCompare(p.id);
                      }}
                      className={`shrink-0 cursor-pointer text-xs disabled:opacity-35 ${
                        selected
                          ? 'font-semibold text-[#1A6B70] dark:text-[#3DA5AC]'
                          : 'font-medium text-[#57606A] dark:text-[#94A3B8]'
                      }`}
                    >
                      {selected ? '✓ Na lista' : '+ Comparar'}
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4">
                      {(() => {
                        const isObjectiveSort =
                          effectiveSortBy === 'objective-desc' ||
                          effectiveSortBy === 'objective-asc';
                        const activeSortPillar =
                          PILLAR_SORT_MAP[effectiveSortBy] ?? null;
                        const isHighlighted =
                          isObjectiveSort || Boolean(activeSortPillar);
                        const pVal = activeSortPillar
                          ? p.pillars[activeSortPillar.key]
                          : null;
                        const pillarColor =
                          pVal !== null ? getObjectiveScoreColor(pVal) : null;
                        return (
                          <div
                            className={
                              isHighlighted
                                ? 'rounded-sm bg-[#1B6B4A]/10 px-1.5 py-0.5 dark:bg-[#3FB984]/15'
                                : ''
                            }
                          >
                            <span
                              className={`block text-[10px] tracking-wide uppercase ${
                                isHighlighted
                                  ? 'font-semibold text-[#1B6B4A] dark:text-[#6EE7B7]'
                                  : 'text-[#57606A] dark:text-[#94A3B8]'
                              }`}
                            >
                              {activeSortPillar
                                ? activeSortPillar.label
                                : 'Desempenho'}
                            </span>
                            {isExcluded ? (
                              <span className="font-mono text-sm text-[#57606A] dark:text-[#94A3B8]">
                                —
                              </span>
                            ) : activeSortPillar ? (
                              <>
                                <span
                                  className={`font-serif text-base font-bold tabular-nums ${
                                    pillarColor
                                      ? pillarColor.textClass
                                      : 'text-[#94A3B8] dark:text-[#57606A]'
                                  }`}
                                >
                                  {pVal !== null ? formatScore(pVal) : '—'}
                                </span>
                                <span className="block font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                                  Obj.: {formatScore(p.displayScore)}
                                </span>
                              </>
                            ) : (
                              <>
                                <span
                                  className={`font-serif text-base tabular-nums ${scoreColor.textClass} ${
                                    isObjectiveSort
                                      ? 'font-bold'
                                      : 'font-semibold'
                                  }`}
                                >
                                  {formatScore(p.displayScore)}
                                </span>
                                {(selectedYear === 'mandato'
                                  ? p.isPartialData
                                  : p.isAnnualPartial) && (
                                  <span
                                    title={
                                      selectedYear === 'mandato'
                                        ? p.partialReason
                                        : `Nota anual parcial (${p.annualCoverageCount ?? 4}/5 pilares em ${selectedYear}).`
                                    }
                                    className="ml-1.5 rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1 py-0.5 font-mono text-[9px] text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]"
                                  >
                                    {((selectedYear === 'mandato'
                                      ? p.availablePillarsCount
                                      : p.annualCoverageCount) ?? 5) === 4
                                      ? 'Parcial 4/5'
                                      : 'Parcial'}
                                  </span>
                                )}
                                {selectedYear !== 'mandato' &&
                                  p.isAnnualPartialYear &&
                                  p.annualActiveDays !== undefined && (
                                    <span
                                      title={`Exercício parcial em ${selectedYear}: ${p.annualActiveDays} dias efetivos (normalização pro-rata).`}
                                      className="ml-1.5 rounded-sm border border-[#1A6B70]/35 bg-[#E3F1F1] px-1 py-0.5 font-mono text-[9px] text-[#145357] dark:border-[#3DA5AC]/35 dark:bg-[#1A6B70]/25 dark:text-[#8EE1E6]"
                                    >
                                      {p.annualActiveDays}d
                                    </span>
                                  )}
                              </>
                            )}
                          </div>
                        );
                      })()}
                      <div>
                        <span className="block text-[10px] tracking-wide text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                          Match
                        </span>
                        <span className="font-serif text-base font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                          {isPresident ? '—' : `${p.matchPct}%`}
                        </span>
                      </div>
                      <div
                        className={
                          effectiveSortBy === 'gov-alignment-desc' ||
                          effectiveSortBy === 'gov-alignment-asc'
                            ? 'rounded-sm bg-[#1A3A5C]/10 px-1.5 py-0.5 dark:bg-[#7DA6D2]/15'
                            : ''
                        }
                      >
                        <span className="block text-[10px] tracking-wide text-[#1A3A5C] uppercase dark:text-[#7DA6D2]">
                          Gov.
                        </span>
                        <span className="font-serif text-base font-semibold text-[#1A3A5C] tabular-nums dark:text-[#7DA6D2]">
                          {p.voteAlignment?.availableInHouse &&
                          p.voteAlignment.govAlignment &&
                          !p.voteAlignment.govAlignment.lowCoverage &&
                          p.voteAlignment.govAlignment.alignmentPct !== null
                            ? `${p.voteAlignment.govAlignment.alignmentPct.toFixed(0)}%`
                            : '—'}
                        </span>
                      </div>
                      <div
                        className={
                          effectiveSortBy === 'party-alignment-desc'
                            ? 'rounded-sm bg-[#9A4D10]/10 px-1.5 py-0.5 dark:bg-[#E39652]/15'
                            : ''
                        }
                      >
                        <span className="block text-[10px] tracking-wide text-[#9A4D10] uppercase dark:text-[#E39652]">
                          Fidel.
                        </span>
                        <span className="font-serif text-base font-semibold text-[#9A4D10] tabular-nums dark:text-[#E39652]">
                          {p.voteAlignment?.availableInHouse &&
                          p.voteAlignment.partyAlignment &&
                          !p.voteAlignment.partyAlignment.lowCoverage &&
                          p.voteAlignment.partyAlignment.alignmentPct !== null
                            ? `${p.voteAlignment.partyAlignment.alignmentPct.toFixed(0)}%`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    <IntegrityBadge
                      factor={p.integrityFactor}
                      compact
                      minimalClean
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD6C7] pb-4 text-xs text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
              <span>
                Página{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {safePage}
                </strong>{' '}
                de{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {totalPages}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1B2430] hover:bg-[#E8EDF2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1B2430] hover:bg-[#E8EDF2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                >
                  <span>Próxima</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Export Open Data & Editorial LaTeX Formula Footer */}
      <div className="flex flex-col justify-between gap-3 border-t border-[#DDD6C7] pt-4 text-xs text-[#57606A] lg:flex-row lg:items-center dark:border-[#273649] dark:text-[#94A3B8]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            <Download className="h-3.5 w-3.5 text-[#1A6B70] dark:text-[#3DA5AC]" aria-hidden="true" />
            <span>Exportar dados ({rows.length}):</span>
          </span>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              const ufSuffix = uf !== 'TODOS' ? `-${uf.toLowerCase()}` : '';
              const yearSuffix =
                selectedYear !== 'mandato' ? `-${selectedYear}` : '';
              downloadParliamentariansCsv(
                rows,
                `congresso-em-numeros-leg${selectedLegislature}${yearSuffix}${ufSuffix}.csv`,
                { ignoreConvictions, periodYear: selectedYear }
              );
              showToast(`${rows.length} registros exportados em CSV (Excel).`);
            }}
            className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1A6B70] transition-colors hover:border-[#1A6B70] hover:bg-[#1A6B70] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#3DA5AC] dark:hover:border-[#3DA5AC] dark:hover:bg-[#3DA5AC] dark:hover:text-[#0E151D]"
          >
            CSV (Excel)
          </button>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              const ufSuffix = uf !== 'TODOS' ? `-${uf.toLowerCase()}` : '';
              const yearSuffix =
                selectedYear !== 'mandato' ? `-${selectedYear}` : '';
              downloadParliamentariansJson(
                rows,
                `congresso-em-numeros-leg${selectedLegislature}${yearSuffix}${ufSuffix}.json`,
                {
                  ignoreConvictions,
                  updatedAt,
                  periodLabel: formatPeriodLabel(catalogMeta),
                  periodYear: selectedYear,
                }
              );
              showToast(`${rows.length} registros exportados em JSON.`);
            }}
            className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#1B2430] transition-colors hover:border-[#1A6B70] hover:text-[#1A6B70] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2] dark:hover:border-[#3DA5AC] dark:hover:text-[#3DA5AC]"
          >
            JSON
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="py-1 text-xs leading-relaxed text-[#1B2430] sm:text-sm dark:text-[#E8EDF2]">
            <MathFormula
              tex="\text{Nota de Desempenho} = 0{,}25A + 0{,}25P + 0{,}25E + 0{,}20T + 0{,}05M"
              className="inline-block"
            />
          </div>
          <Link
            href="/metodologia"
            className="shrink-0 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
          >
            Ler metodologia completa →
          </Link>
        </div>
      </div>
    </div>
  );
}
