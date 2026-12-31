import {
  buildCoalitionRankings,
  buildPartyRankings,
  type RankingYearScope,
} from '@/lib/partyRankings';
import { PILLAR_WEIGHTS } from '@/lib/scoring';
import { buildStateRankings } from '@/lib/stateRankings';
import type {
  HouseType,
  Parliamentarian,
  YearlyScorePillars,
} from '@/types/parliament';

export type AwardScope = 'annual' | 'legislature';
export type CollectiveAwardKind = 'partido' | 'coligacao' | 'estado';

export const MIN_PARTY_AWARD_BENCH = 5;

export interface AwardCandidate {
  id: string;
  nome: string;
  casa: HouseType;
  partido: string;
  uf: string;
  sexo?: 'M' | 'F';
  avatarUrl?: string;
  score: number;
  rawScore: number;
  pillars: YearlyScorePillars;
  isClosingYear?: boolean;
}

export interface AwardCategoryResult {
  scope: AwardScope;
  casa: HouseType;
  year?: number;
  legislatura: number;
  title: string;
  releaseDateIso: string;
  released: boolean;
  daysUntilRelease: number;
  winners: AwardCandidate[];
  runnersUp: AwardCandidate[];
  eligiblePoolSize: number;
  isClosingYear?: boolean;
}

export interface CollectiveAwardCandidate {
  id: string;
  nome: string;
  badge?: string;
  subtitle?: string;
  score: number;
  median: number;
  eligibleCount: number;
  camaraCount: number;
  senadoCount: number;
  condenadosCount: number;
  bestMember?: { id: string; nome: string; nota: number } | null;
  href: string;
}

export interface CollectiveAwardCategoryResult {
  scope: AwardScope;
  kind: CollectiveAwardKind;
  year?: number;
  legislatura: number;
  title: string;
  releaseDateIso: string;
  released: boolean;
  daysUntilRelease: number;
  winners: CollectiveAwardCandidate[];
  runnersUp: CollectiveAwardCandidate[];
  eligiblePoolSize: number;
  minBenchRequired?: number;
  isClosingYear?: boolean;
}

export interface CollectiveAwardsSet {
  partido: CollectiveAwardCategoryResult;
  coligacao: CollectiveAwardCategoryResult;
  estado: CollectiveAwardCategoryResult;
}

export type AwardLeaderboardCategory =
  | 'camara'
  | 'senado'
  | 'partido'
  | 'coligacao'
  | 'estado';

export interface AwardLeaderboardEdition {
  label: string;
  scope: AwardScope;
  year?: number;
  score: number;
}

export interface AwardLeaderboardEntry {
  id: string;
  nome: string;
  subtitle?: string;
  avatarUrl?: string;
  href: string;
  titlesCount: number;
  averageScore: number;
  latestYearOrder: number;
  editions: AwardLeaderboardEdition[];
}

export interface AwardCategoryLeaderboard {
  category: AwardLeaderboardCategory;
  label: string;
  publishedEditionsCount: number;
  entries: AwardLeaderboardEntry[];
}

export interface AwardsSummary {
  computedAtIso: string;
  legislatura: number;
  periodLabel: string;
  legislatureAwards: {
    camara: AwardCategoryResult;
    senado: AwardCategoryResult;
  };
  legislatureCollective: CollectiveAwardsSet;
  annualYears: number[];
  annualAwardsByYear: Record<
    number,
    {
      camara: AwardCategoryResult;
      senado: AwardCategoryResult;
      collective: CollectiveAwardsSet;
    }
  >;
  leaderboards: Record<AwardLeaderboardCategory, AwardCategoryLeaderboard>;
}

export interface ParliamentarianAwardBadge {
  label: string;
  scope: AwardScope;
  year?: number;
  legislatura: number;
  score: number;
}

const DEFAULT_ANNUAL_YEARS = [2026, 2025, 2024, 2023];

export function getTodayBrtIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Prêmios anuais: liberados automaticamente em 20 de dezembro às 00:00 BRT.
 */
export function getAnnualReleaseDateIso(year: number): string {
  return `${year}-12-20`;
}

/**
 * Prêmios da legislatura: liberados 10 dias antes da posse da nova legislatura
 * (posse em 01/02 -> divulgação em 22/01 às 00:00 BRT).
 * Para a 57.ª Legislatura (2023–2026), endYear = 2026 -> 2027-01-22.
 */
export function getLegislatureReleaseDateIso(legislatureEndYear: number): string {
  return `${legislatureEndYear + 1}-01-22`;
}

export function getReleaseStatus(
  releaseDateIso: string,
  now = new Date()
): { released: boolean; daysUntilRelease: number } {
  const todayIso = getTodayBrtIso(now);
  if (todayIso >= releaseDateIso) {
    return { released: true, daysUntilRelease: 0 };
  }
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [ry, rm, rd] = releaseDateIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const releaseUtc = Date.UTC(ry, rm - 1, rd);
  const diffDays = Math.max(
    1,
    Math.round((releaseUtc - todayUtc) / (1000 * 60 * 60 * 24))
  );
  return { released: false, daysUntilRelease: diffDays };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function computeUnroundedScore(pillars: YearlyScorePillars): number {
  return (
    (pillars.atuacao ?? 0) * PILLAR_WEIGHTS.atuacao +
    (pillars.producao ?? 0) * PILLAR_WEIGHTS.producao +
    (pillars.gastos ?? 0) * PILLAR_WEIGHTS.eficienciaGastos +
    (pillars.transparencia ?? 0) * PILLAR_WEIGHTS.transparencia +
    (pillars.mordomias ?? 0) * PILLAR_WEIGHTS.privilegios
  );
}

/**
 * Critérios determinísticos de desempate:
 * 1. Maior nota arredondada (2 casas)
 * 2. Maior nota sem arredondamento
 * 3. Maior nota em Transparência e Mandato
 * 4. Maior nota em Atuação Parlamentar
 * 5. Maior nota em Eficiência de Gastos
 */
export function compareAwardCandidates(
  a: AwardCandidate,
  b: AwardCandidate
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (Math.abs(b.rawScore - a.rawScore) > 1e-9) return b.rawScore - a.rawScore;
  const tDiff = (b.pillars.transparencia ?? 0) - (a.pillars.transparencia ?? 0);
  if (Math.abs(tDiff) > 1e-9) return tDiff;
  const aDiff = (b.pillars.atuacao ?? 0) - (a.pillars.atuacao ?? 0);
  if (Math.abs(aDiff) > 1e-9) return aDiff;
  const gDiff = (b.pillars.gastos ?? 0) - (a.pillars.gastos ?? 0);
  if (Math.abs(gDiff) > 1e-9) return gDiff;
  return 0;
}

function hasFullFivePillars(pillars: YearlyScorePillars): boolean {
  return (
    pillars.atuacao !== null &&
    pillars.producao !== null &&
    pillars.gastos !== null &&
    pillars.transparencia !== null &&
    pillars.mordomias !== null
  );
}

function isCleanActiveMember(p: Parliamentarian): boolean {
  if (p.id.startsWith('tse2026-') || p.isHistorical) return false;
  // Proibição absoluta para qualquer condenação colegiada (0.75) ou definitiva (0.50)
  if (p.integrityFactor < 1.0) return false;
  return true;
}

function buildCategoryResult(
  candidates: AwardCandidate[],
  meta: {
    scope: AwardScope;
    casa: HouseType;
    year?: number;
    legislatura: number;
    title: string;
    releaseDateIso: string;
    isClosingYear?: boolean;
  },
  now: Date
): AwardCategoryResult {
  const { released, daysUntilRelease } = getReleaseStatus(
    meta.releaseDateIso,
    now
  );

  // Nunca vaza vencedor nem pódio antes da data oficial de liberação
  if (!released) {
    return {
      ...meta,
      released: false,
      daysUntilRelease,
      winners: [],
      runnersUp: [],
      eligiblePoolSize: candidates.length,
    };
  }

  const sorted = [...candidates].sort((a, b) => {
    const cmp = compareAwardCandidates(a, b);
    if (cmp !== 0) return cmp;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  if (sorted.length === 0) {
    return {
      ...meta,
      released: true,
      daysUntilRelease: 0,
      winners: [],
      runnersUp: [],
      eligiblePoolSize: 0,
    };
  }

  const top = sorted[0];
  const winners: AwardCandidate[] = [top];
  let idx = 1;
  while (idx < sorted.length && compareAwardCandidates(top, sorted[idx]) === 0) {
    winners.push(sorted[idx]);
    idx++;
  }

  const runnersUp = sorted.slice(idx, idx + 2);

  return {
    ...meta,
    released: true,
    daysUntilRelease: 0,
    winners,
    runnersUp,
    eligiblePoolSize: sorted.length,
  };
}

function getHouseCategoryTitle(
  casa: HouseType,
  scope: AwardScope,
  legislatura: number,
  year?: number
): string {
  const roleLabel = casa === 'camara' ? 'Deputado(a)' : 'Senador(a)';
  if (scope === 'legislature') {
    return `Melhor ${roleLabel} da ${legislatura}.ª Legislatura`;
  }
  return `Melhor ${roleLabel} de ${year}`;
}

function getCollectiveCategoryTitle(
  kind: CollectiveAwardKind,
  scope: AwardScope,
  legislatura: number,
  year?: number
): string {
  const label =
    kind === 'partido'
      ? 'Partido'
      : kind === 'coligacao'
        ? 'Coligação'
        : 'Estado';
  if (scope === 'legislature') {
    return `Melhor ${label} da ${legislatura}.ª Legislatura`;
  }
  return `Melhor ${label} de ${year}`;
}

function isNoPartyName(nome: string): boolean {
  const n = nome.trim().toLowerCase();
  return n === 's/partido' || n === 'sem partido' || n === 's.part.';
}

/**
 * Desempate coletivo determinístico:
 * 1. Maior média de desempenho
 * 2. Maior mediana
 * 3. Maior bancada elegível
 */
export function compareCollectiveCandidates(
  a: CollectiveAwardCandidate,
  b: CollectiveAwardCandidate
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.median !== a.median) return b.median - a.median;
  if (b.eligibleCount !== a.eligibleCount) {
    return b.eligibleCount - a.eligibleCount;
  }
  return 0;
}

function buildCollectiveCategoryResult(
  candidates: CollectiveAwardCandidate[],
  meta: {
    scope: AwardScope;
    kind: CollectiveAwardKind;
    year?: number;
    legislatura: number;
    title: string;
    releaseDateIso: string;
    minBenchRequired?: number;
    isClosingYear?: boolean;
  },
  now: Date
): CollectiveAwardCategoryResult {
  const { released, daysUntilRelease } = getReleaseStatus(
    meta.releaseDateIso,
    now
  );

  if (!released) {
    return {
      ...meta,
      released: false,
      daysUntilRelease,
      winners: [],
      runnersUp: [],
      eligiblePoolSize: candidates.length,
    };
  }

  const sorted = [...candidates].sort((a, b) => {
    const cmp = compareCollectiveCandidates(a, b);
    if (cmp !== 0) return cmp;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  if (sorted.length === 0) {
    return {
      ...meta,
      released: true,
      daysUntilRelease: 0,
      winners: [],
      runnersUp: [],
      eligiblePoolSize: 0,
    };
  }

  const top = sorted[0];
  const winners: CollectiveAwardCandidate[] = [top];
  let idx = 1;
  while (
    idx < sorted.length &&
    compareCollectiveCandidates(top, sorted[idx]) === 0
  ) {
    winners.push(sorted[idx]);
    idx++;
  }

  const runnersUp = sorted.slice(idx, idx + 2);

  return {
    ...meta,
    released: true,
    daysUntilRelease: 0,
    winners,
    runnersUp,
    eligiblePoolSize: sorted.length,
  };
}

function buildCollectiveAwardsSet(
  items: Parliamentarian[],
  yearScope: RankingYearScope,
  meta: {
    scope: AwardScope;
    year?: number;
    legislatura: number;
    releaseDateIso: string;
    isClosingYear?: boolean;
  },
  now: Date
): CollectiveAwardsSet {
  const yearQuery = yearScope === 'mandato' ? '' : `?ano=${yearScope}`;

  // 1. Melhor Partido (>= 5 elegíveis, exclui S/Partido)
  const partyCandidates: CollectiveAwardCandidate[] = buildPartyRankings(
    items,
    'todas',
    false,
    yearScope
  )
    .filter(
      (row) =>
        !isNoPartyName(row.nome) && row.elegiveis >= MIN_PARTY_AWARD_BENCH
    )
    .map((row) => ({
      id: row.id,
      nome: row.nome,
      subtitle: `${row.camaraCount} Câm · ${row.senadoCount} Sen`,
      score: round2(row.mediaObjetiva),
      median: round2(row.medianaObjetiva),
      eligibleCount: row.elegiveis,
      camaraCount: row.camaraCount,
      senadoCount: row.senadoCount,
      condenadosCount: row.condenadosCount,
      bestMember: row.melhorParlamentar,
      href: `/partidos${yearQuery}`,
    }));

  // 2. Melhor Coligação / Federação (exclui agrupamento residual de independentes, >= 5 elegíveis)
  const coalitionCandidates: CollectiveAwardCandidate[] =
    buildCoalitionRankings(items, 'todas', false, yearScope)
      .filter(
        (row) =>
          row.id !== 'outros-independentes' &&
          row.elegiveis >= MIN_PARTY_AWARD_BENCH
      )
      .map((row) => ({
        id: row.id,
        nome: row.nome,
        badge: row.tipo,
        subtitle: row.partidos.join(' · '),
        score: round2(row.mediaObjetiva),
        median: round2(row.medianaObjetiva),
        eligibleCount: row.elegiveis,
        camaraCount: row.camaraCount,
        senadoCount: row.senadoCount,
        condenadosCount: row.condenadosCount,
        bestMember: row.melhorParlamentar,
        href: `/partidos${yearQuery}`,
      }));

  // 3. Melhor Estado (todas as 27 UFs com elegíveis)
  const stateCandidates: CollectiveAwardCandidate[] = buildStateRankings(
    items,
    'todas',
    'todas',
    false,
    'TODOS',
    yearScope
  ).map((row) => ({
    id: row.uf,
    nome: row.nome,
    badge: row.uf,
    subtitle: `Região ${row.regiao} · ${row.camaraCount} Câm · ${row.senadoCount} Sen`,
    score: round2(row.mediaObjetiva),
    median: round2(row.medianaObjetiva),
    eligibleCount: row.elegiveis,
    camaraCount: row.camaraCount,
    senadoCount: row.senadoCount,
    condenadosCount: row.condenadosCount,
    bestMember: row.melhorParlamentar
      ? {
          id: row.melhorParlamentar.id,
          nome: row.melhorParlamentar.nome,
          nota: row.melhorParlamentar.nota,
        }
      : null,
    href: `/estados${yearQuery}`,
  }));

  return {
    partido: buildCollectiveCategoryResult(
      partyCandidates,
      {
        ...meta,
        kind: 'partido',
        title: getCollectiveCategoryTitle(
          'partido',
          meta.scope,
          meta.legislatura,
          meta.year
        ),
        minBenchRequired: MIN_PARTY_AWARD_BENCH,
      },
      now
    ),
    coligacao: buildCollectiveCategoryResult(
      coalitionCandidates,
      {
        ...meta,
        kind: 'coligacao',
        title: getCollectiveCategoryTitle(
          'coligacao',
          meta.scope,
          meta.legislatura,
          meta.year
        ),
        minBenchRequired: MIN_PARTY_AWARD_BENCH,
      },
      now
    ),
    estado: buildCollectiveCategoryResult(
      stateCandidates,
      {
        ...meta,
        kind: 'estado',
        title: getCollectiveCategoryTitle(
          'estado',
          meta.scope,
          meta.legislatura,
          meta.year
        ),
      },
      now
    ),
  };
}

export function computeAwardsSummary(
  items: Parliamentarian[],
  options?: {
    now?: Date;
    legislatura?: number;
    legislatureEndYear?: number;
    years?: number[];
  }
): AwardsSummary {
  const now = options?.now ?? new Date();
  const legislatura = options?.legislatura ?? 57;
  const years = [...(options?.years ?? DEFAULT_ANNUAL_YEARS)].sort(
    (a, b) => b - a
  );
  const legislatureEndYear =
    options?.legislatureEndYear ?? Math.max(...years, 2026);
  const minYear = Math.min(...years, 2023);

  const buildLegislatureCandidates = (casa: HouseType): AwardCandidate[] => {
    const out: AwardCandidate[] = [];
    for (const p of items) {
      if (p.casa !== casa) continue;
      if (!isCleanActiveMember(p)) continue;
      if (p.excludedFromRanking) continue;
      if ((p.availablePillarsCount ?? 5) < 5) continue;

      const pillars: YearlyScorePillars = {
        atuacao: p.pillars.atuacao,
        producao: p.pillars.producao,
        gastos: p.pillars.eficienciaGastos,
        transparencia: p.pillars.transparencia,
        mordomias: p.pillars.privilegios,
      };
      if (!hasFullFivePillars(pillars)) continue;

      const rawScore = computeUnroundedScore(pillars);
      out.push({
        id: p.id,
        nome: p.nome,
        casa: p.casa,
        partido: p.partido,
        uf: p.uf,
        sexo: p.sexo,
        avatarUrl: p.avatarUrl,
        score: round2(p.objectiveScore),
        rawScore,
        pillars,
      });
    }
    return out;
  };

  const buildAnnualCandidates = (
    casa: HouseType,
    year: number
  ): AwardCandidate[] => {
    const out: AwardCandidate[] = [];
    for (const p of items) {
      if (p.casa !== casa) continue;
      if (!isCleanActiveMember(p)) continue;
      const ys = p.yearlyScores?.find((r) => r.year === year);
      if (!ys || !ys.eligible || ys.score === null) continue;
      if (ys.coverageCount < 5 || ys.isPartial) continue;
      if (!hasFullFivePillars(ys.pillars)) continue;

      const rawScore = computeUnroundedScore(ys.pillars);
      out.push({
        id: p.id,
        nome: p.nome,
        casa: p.casa,
        partido: p.partido,
        uf: p.uf,
        sexo: p.sexo,
        avatarUrl: p.avatarUrl,
        score: round2(ys.score),
        rawScore,
        pillars: ys.pillars,
        isClosingYear: ys.isClosingYear,
      });
    }
    return out;
  };

  const legReleaseDate = getLegislatureReleaseDateIso(legislatureEndYear);
  const legislatureAwards = {
    camara: buildCategoryResult(
      buildLegislatureCandidates('camara'),
      {
        scope: 'legislature',
        casa: 'camara',
        legislatura,
        title: getHouseCategoryTitle('camara', 'legislature', legislatura),
        releaseDateIso: legReleaseDate,
      },
      now
    ),
    senado: buildCategoryResult(
      buildLegislatureCandidates('senado'),
      {
        scope: 'legislature',
        casa: 'senado',
        legislatura,
        title: getHouseCategoryTitle('senado', 'legislature', legislatura),
        releaseDateIso: legReleaseDate,
      },
      now
    ),
  };

  const legislatureCollective = buildCollectiveAwardsSet(
    items,
    'mandato',
    {
      scope: 'legislature',
      legislatura,
      releaseDateIso: legReleaseDate,
    },
    now
  );

  const annualAwardsByYear: AwardsSummary['annualAwardsByYear'] = {};
  for (const year of years) {
    const releaseDateIso = getAnnualReleaseDateIso(year);
    const isClosingYear = year === 2026;
    annualAwardsByYear[year] = {
      camara: buildCategoryResult(
        buildAnnualCandidates('camara', year),
        {
          scope: 'annual',
          casa: 'camara',
          year,
          legislatura,
          title: getHouseCategoryTitle('camara', 'annual', legislatura, year),
          releaseDateIso,
          isClosingYear,
        },
        now
      ),
      senado: buildCategoryResult(
        buildAnnualCandidates('senado', year),
        {
          scope: 'annual',
          casa: 'senado',
          year,
          legislatura,
          title: getHouseCategoryTitle('senado', 'annual', legislatura, year),
          releaseDateIso,
          isClosingYear,
        },
        now
      ),
      collective: buildCollectiveAwardsSet(
        items,
        year,
        {
          scope: 'annual',
          year,
          legislatura,
          releaseDateIso,
          isClosingYear,
        },
        now
      ),
    };
  }

  const buildLeaderboard = (
    category: AwardLeaderboardCategory,
    label: string,
    batches: Array<{
      released: boolean;
      editionLabel: string;
      scope: AwardScope;
      year?: number;
      yearOrder: number;
      winners: Array<{
        id: string;
        nome: string;
        subtitle?: string;
        avatarUrl?: string;
        href: string;
        score: number;
      }>;
    }>
  ): AwardCategoryLeaderboard => {
    const map = new Map<
      string,
      {
        id: string;
        nome: string;
        subtitle?: string;
        avatarUrl?: string;
        href: string;
        scoreSum: number;
        latestYearOrder: number;
        editions: AwardLeaderboardEdition[];
      }
    >();

    let publishedEditionsCount = 0;

    for (const batch of batches) {
      if (!batch.released) continue;
      publishedEditionsCount++;
      for (const w of batch.winners) {
        const existing = map.get(w.id);
        const edition: AwardLeaderboardEdition = {
          label: batch.editionLabel,
          scope: batch.scope,
          year: batch.year,
          score: w.score,
        };
        if (existing) {
          existing.scoreSum += w.score;
          existing.editions.push(edition);
          if (batch.yearOrder > existing.latestYearOrder) {
            existing.latestYearOrder = batch.yearOrder;
            existing.subtitle = w.subtitle ?? existing.subtitle;
            existing.avatarUrl = w.avatarUrl ?? existing.avatarUrl;
          }
        } else {
          map.set(w.id, {
            id: w.id,
            nome: w.nome,
            subtitle: w.subtitle,
            avatarUrl: w.avatarUrl,
            href: w.href,
            scoreSum: w.score,
            latestYearOrder: batch.yearOrder,
            editions: [edition],
          });
        }
      }
    }

    const entries: AwardLeaderboardEntry[] = Array.from(map.values())
      .map((item) => ({
        id: item.id,
        nome: item.nome,
        subtitle: item.subtitle,
        avatarUrl: item.avatarUrl,
        href: item.href,
        titlesCount: item.editions.length,
        averageScore: round2(item.scoreSum / item.editions.length),
        latestYearOrder: item.latestYearOrder,
        editions: item.editions,
      }))
      .sort((a, b) => {
        if (b.titlesCount !== a.titlesCount) {
          return b.titlesCount - a.titlesCount;
        }
        if (b.averageScore !== a.averageScore) {
          return b.averageScore - a.averageScore;
        }
        if (b.latestYearOrder !== a.latestYearOrder) {
          return b.latestYearOrder - a.latestYearOrder;
        }
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });

    return {
      category,
      label,
      publishedEditionsCount,
      entries,
    };
  };

  const legEditionLabel = `${legislatura}.ª Leg.`;
  const legYearOrder = legislatureEndYear + 1;

  const leaderboards: Record<AwardLeaderboardCategory, AwardCategoryLeaderboard> = {
    camara: buildLeaderboard('camara', 'Deputados Federais', [
      {
        released: legislatureAwards.camara.released,
        editionLabel: legEditionLabel,
        scope: 'legislature',
        yearOrder: legYearOrder,
        winners: legislatureAwards.camara.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: `${w.partido}-${w.uf}`,
          avatarUrl: w.avatarUrl,
          href: `/parlamentar/${w.id}`,
          score: w.score,
        })),
      },
      ...years.map((y) => ({
        released: annualAwardsByYear[y].camara.released,
        editionLabel: String(y),
        scope: 'annual' as const,
        year: y,
        yearOrder: y,
        winners: annualAwardsByYear[y].camara.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: `${w.partido}-${w.uf}`,
          avatarUrl: w.avatarUrl,
          href: `/parlamentar/${w.id}`,
          score: w.score,
        })),
      })),
    ]),
    senado: buildLeaderboard('senado', 'Senadores', [
      {
        released: legislatureAwards.senado.released,
        editionLabel: legEditionLabel,
        scope: 'legislature',
        yearOrder: legYearOrder,
        winners: legislatureAwards.senado.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: `${w.partido}-${w.uf}`,
          avatarUrl: w.avatarUrl,
          href: `/parlamentar/${w.id}`,
          score: w.score,
        })),
      },
      ...years.map((y) => ({
        released: annualAwardsByYear[y].senado.released,
        editionLabel: String(y),
        scope: 'annual' as const,
        year: y,
        yearOrder: y,
        winners: annualAwardsByYear[y].senado.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: `${w.partido}-${w.uf}`,
          avatarUrl: w.avatarUrl,
          href: `/parlamentar/${w.id}`,
          score: w.score,
        })),
      })),
    ]),
    partido: buildLeaderboard('partido', 'Partidos', [
      {
        released: legislatureCollective.partido.released,
        editionLabel: legEditionLabel,
        scope: 'legislature',
        yearOrder: legYearOrder,
        winners: legislatureCollective.partido.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: w.subtitle,
          href: '/partidos',
          score: w.score,
        })),
      },
      ...years.map((y) => ({
        released: annualAwardsByYear[y].collective.partido.released,
        editionLabel: String(y),
        scope: 'annual' as const,
        year: y,
        yearOrder: y,
        winners: annualAwardsByYear[y].collective.partido.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: w.subtitle,
          href: `/partidos?ano=${y}`,
          score: w.score,
        })),
      })),
    ]),
    coligacao: buildLeaderboard('coligacao', 'Coligações', [
      {
        released: legislatureCollective.coligacao.released,
        editionLabel: legEditionLabel,
        scope: 'legislature',
        yearOrder: legYearOrder,
        winners: legislatureCollective.coligacao.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: w.subtitle,
          href: '/partidos',
          score: w.score,
        })),
      },
      ...years.map((y) => ({
        released: annualAwardsByYear[y].collective.coligacao.released,
        editionLabel: String(y),
        scope: 'annual' as const,
        year: y,
        yearOrder: y,
        winners: annualAwardsByYear[y].collective.coligacao.winners.map((w) => ({
          id: w.id,
          nome: w.nome,
          subtitle: w.subtitle,
          href: `/partidos?ano=${y}`,
          score: w.score,
        })),
      })),
    ]),
    estado: buildLeaderboard('estado', 'Estados', [
      {
        released: legislatureCollective.estado.released,
        editionLabel: legEditionLabel,
        scope: 'legislature',
        yearOrder: legYearOrder,
        winners: legislatureCollective.estado.winners.map((w) => ({
          id: w.id,
          nome: `${w.nome}${w.badge ? ` (${w.badge})` : ''}`,
          subtitle: w.subtitle,
          href: '/estados',
          score: w.score,
        })),
      },
      ...years.map((y) => ({
        released: annualAwardsByYear[y].collective.estado.released,
        editionLabel: String(y),
        scope: 'annual' as const,
        year: y,
        yearOrder: y,
        winners: annualAwardsByYear[y].collective.estado.winners.map((w) => ({
          id: w.id,
          nome: `${w.nome}${w.badge ? ` (${w.badge})` : ''}`,
          subtitle: w.subtitle,
          href: `/estados?ano=${y}`,
          score: w.score,
        })),
      })),
    ]),
  };

  return {
    computedAtIso: now.toISOString(),
    legislatura,
    periodLabel: `${legislatura}.ª Legislatura (${minYear}–${legislatureEndYear})`,
    legislatureAwards,
    legislatureCollective,
    annualYears: years,
    annualAwardsByYear,
    leaderboards,
  };
}

/**
 * Retorna as premiações já publicadas vencidas por um parlamentar específico
 * (para exibição discreta no topo do Perfil).
 */
export function getParliamentarianPublishedAwards(
  parliamentarianId: string,
  items: Parliamentarian[],
  now = new Date()
): ParliamentarianAwardBadge[] {
  if (!parliamentarianId || items.length === 0) return [];
  const summary = computeAwardsSummary(items, { now });
  const badges: ParliamentarianAwardBadge[] = [];

  for (const cat of [
    summary.legislatureAwards.camara,
    summary.legislatureAwards.senado,
  ]) {
    if (!cat.released) continue;
    const hit = cat.winners.find((w) => w.id === parliamentarianId);
    if (hit) {
      badges.push({
        label: cat.title,
        scope: 'legislature',
        legislatura: cat.legislatura,
        score: hit.score,
      });
    }
  }

  for (const year of summary.annualYears) {
    const pair = summary.annualAwardsByYear[year];
    if (!pair) continue;
    for (const cat of [pair.camara, pair.senado]) {
      if (!cat.released) continue;
      const hit = cat.winners.find((w) => w.id === parliamentarianId);
      if (hit) {
        badges.push({
          label: cat.title,
          scope: 'annual',
          year,
          legislatura: cat.legislatura,
          score: hit.score,
        });
      }
    }
  }

  return badges;
}
