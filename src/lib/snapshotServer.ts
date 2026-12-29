import fs from 'node:fs';
import path from 'node:path';
import {
  DistributionStats,
  calculateDistributionStats,
} from '@/lib/scoring';
import type { CongressCatalogMeta, Parliamentarian } from '@/types/parliament';

export interface ServerSnapshot {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

export interface HomeStoryStats {
  camaraDist: DistributionStats;
  senadoDist: DistributionStats;
  excludedCount: number;
  licensedCount: number;
  shortMandateCount: number;
  incoming2027Count: number;
  institutionalCount: number;
}

export interface HomeInitialData {
  meta: CongressCatalogMeta;
  updatedAt: string;
  distribution: DistributionStats;
  storyStats: HomeStoryStats;
  sampleParliamentarians: Parliamentarian[];
}

const SAMPLE_IDS = ['erika-hilton', 'nikolas-ferreira', 'alessandro-vieira'];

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
  const distribution = calculateDistributionStats(
    items.filter((p) => !p.excludedFromRanking).map((p) => p.objectiveScore)
  );

  const camaraScores = items
    .filter((p) => p.casa === 'camara' && !p.excludedFromRanking)
    .map((p) => p.objectiveScore);
  const senadoScores = items
    .filter((p) => p.casa === 'senado' && !p.excludedFromRanking)
    .map((p) => p.objectiveScore);

  const storyStats: HomeStoryStats = {
    camaraDist: calculateDistributionStats(camaraScores),
    senadoDist: calculateDistributionStats(senadoScores),
    excludedCount: items.filter((p) => p.excludedFromRanking).length,
    licensedCount: items.filter(
      (p) => p.exclusionReason === 'LICENCIADO_EXECUTIVO'
    ).length,
    shortMandateCount: items.filter(
      (p) =>
        !p.id.startsWith('tse2026-') &&
        p.exclusionReason === 'PERIODO_INSUFICIENTE'
    ).length,
    incoming2027Count: items.filter((p) => p.id.startsWith('tse2026-')).length,
    institutionalCount: items.filter(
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
    storyStats,
    sampleParliamentarians:
      foundSamples.length > 0 ? foundSamples : items.slice(0, 3),
  };
}
