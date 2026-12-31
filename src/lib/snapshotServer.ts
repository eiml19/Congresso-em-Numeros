import fs from 'node:fs';
import path from 'node:path';
import {
  PartyRankingRow,
  buildCoalitionRankings,
  buildPartyRankings,
} from '@/lib/partyRankings';
import {
  CatalogSummary,
  DistributionStats,
  calculateDistributionStats,
  computeCatalogSummary,
} from '@/lib/scoring';
import {
  SpendingOverview,
  buildSpendingOverview,
} from '@/lib/spendingAnalytics';
import { StateRankingRow, buildStateRankings } from '@/lib/stateRankings';
import { getFilterOptions } from '@/services/parliamentApi';
import type { CongressCatalogMeta, Parliamentarian } from '@/types/parliament';

export interface ServerSnapshot {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

export interface HomeStoryStats {
  camaraDist: DistributionStats;
  senadoDist: DistributionStats;
  /** Somente parlamentares ativos da legislatura atual fora do ranking comparativo (ex.: 3). */
  excludedCount: number;
  licensedCount: number;
  shortMandateCount: number;
  /** Novos eleitos para a próxima legislatura (ex.: 231 para 2027), exibidos separadamente. */
  incoming2027Count: number;
  institutionalCount: number;
}

export interface HomeInitialData {
  meta: CongressCatalogMeta;
  updatedAt: string;
  distribution: DistributionStats;
  catalogSummary: CatalogSummary;
  storyStats: HomeStoryStats;
  sampleParliamentarians: Parliamentarian[];
}

export interface RankingInitialData {
  meta: CongressCatalogMeta;
  updatedAt: string;
  catalogSummary: CatalogSummary;
  distribution: DistributionStats;
  filterOptions: { ufs: string[]; partidos: string[] };
  /** Primeira página (25 primeiros elegíveis por Nota Objetiva decrescente) para SSR imediato. */
  pageRows: Parliamentarian[];
  totalEligibleCount: number;
}

export interface StatesInitialData {
  rows: StateRankingRow[];
  partidos: string[];
}

export interface PartiesInitialData {
  meta: CongressCatalogMeta;
  updatedAt: string;
  partyRows: PartyRankingRow[];
  coalitionRows: PartyRankingRow[];
}

export interface SpendingInitialData {
  meta: CongressCatalogMeta;
  updatedAt: string;
  overview: SpendingOverview;
  filterOptions: { ufs: string[]; partidos: string[] };
}

const SAMPLE_IDS = ['erika-hilton', 'camara-204374', 'alessandro-vieira'];
const RANKING_INITIAL_PAGE_SIZE = 25;

let cachedSnapshot: ServerSnapshot | null = null;

export function getServerSnapshot(): ServerSnapshot | null {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    const filePath = path.join(
      process.cwd(),
      'public/data/parliamentarians-snapshot.json'
    );
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as ServerSnapshot;
    if (Array.isArray(parsed.items) && parsed.items.length > 0) {
      cachedSnapshot = parsed;
      return cachedSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export function getHomeInitialData(): HomeInitialData | null {
  const snap = getServerSnapshot();
  if (!snap) return null;

  const { items, meta, updatedAt } = snap;
  const catalogSummary = computeCatalogSummary(items);
  const distribution = calculateDistributionStats(
    items.filter((p) => !p.excludedFromRanking).map((p) => p.objectiveScore)
  );

  const camaraScores = items
    .filter((p) => p.casa === 'camara' && !p.excludedFromRanking)
    .map((p) => p.objectiveScore);
  const senadoScores = items
    .filter((p) => p.casa === 'senado' && !p.excludedFromRanking)
    .map((p) => p.objectiveScore);

  const activeItems = items.filter(
    (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
  );

  const storyStats: HomeStoryStats = {
    camaraDist: calculateDistributionStats(camaraScores),
    senadoDist: calculateDistributionStats(senadoScores),
    excludedCount: catalogSummary.excludedActive,
    licensedCount: activeItems.filter(
      (p) => p.exclusionReason === 'LICENCIADO_EXECUTIVO'
    ).length,
    shortMandateCount: activeItems.filter(
      (p) => p.exclusionReason === 'PERIODO_INSUFICIENTE'
    ).length,
    incoming2027Count: catalogSummary.incomingNextLeg,
    institutionalCount: activeItems.filter(
      (p) => p.exclusionReason === 'CARGO_INSTITUCIONAL'
    ).length,
  };

  const foundSamples = SAMPLE_IDS.map((id) =>
    items.find((p) => p.id === id)
  ).filter((p): p is Parliamentarian => Boolean(p));

  return {
    meta,
    updatedAt: updatedAt || meta.syncedAt,
    distribution,
    catalogSummary,
    storyStats,
    sampleParliamentarians:
      foundSamples.length > 0 ? foundSamples : items.slice(0, 3),
  };
}

export function getRankingInitialData(): RankingInitialData | null {
  const snap = getServerSnapshot();
  if (!snap) return null;

  const { items, meta, updatedAt } = snap;
  const catalogSummary = computeCatalogSummary(items);
  const eligible = items
    .filter((p) => !p.excludedFromRanking)
    .sort((a, b) => {
      if (b.objectiveScore !== a.objectiveScore) {
        return b.objectiveScore - a.objectiveScore;
      }
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });

  const distribution = calculateDistributionStats(
    eligible.map((p) => p.objectiveScore)
  );

  return {
    meta,
    updatedAt: updatedAt || meta.syncedAt,
    catalogSummary,
    distribution,
    filterOptions: getFilterOptions(items),
    pageRows: eligible.slice(0, RANKING_INITIAL_PAGE_SIZE),
    totalEligibleCount: eligible.length,
  };
}

export function getStatesInitialData(): StatesInitialData | null {
  const snap = getServerSnapshot();
  if (!snap) return null;

  const { items } = snap;
  const rows = buildStateRankings(items, 'todas', 'todas', false, 'TODOS').sort(
    (a, b) => {
      if (b.mediaObjetiva !== a.mediaObjetiva) {
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      return b.elegiveis - a.elegiveis;
    }
  );
  const partidos = Array.from(
    new Set(
      items
        .filter((p) => !p.id.startsWith('tse2026-') && !p.isHistorical)
        .map((p) => p.partido)
    )
  ).sort();

  return { rows, partidos };
}

export function getPartiesInitialData(): PartiesInitialData | null {
  const snap = getServerSnapshot();
  if (!snap) return null;

  const { items, meta, updatedAt } = snap;
  return {
    meta,
    updatedAt: updatedAt || meta.syncedAt,
    partyRows: buildPartyRankings(items, 'todas', false, 'mandato'),
    coalitionRows: buildCoalitionRankings(items, 'todas', false, 'mandato'),
  };
}

export function getSpendingInitialData(): SpendingInitialData | null {
  const snap = getServerSnapshot();
  if (!snap) return null;

  const { items, meta, updatedAt } = snap;
  const active = items.filter(
    (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
  );
  return {
    meta,
    updatedAt: updatedAt || meta.syncedAt,
    overview: buildSpendingOverview(items, {
      casa: 'todas',
      uf: 'TODOS',
      partido: 'TODOS',
    }),
    filterOptions: {
      ufs: Array.from(new Set(active.map((p) => p.uf))).sort(),
      partidos: Array.from(new Set(active.map((p) => p.partido))).sort(),
    },
  };
}
