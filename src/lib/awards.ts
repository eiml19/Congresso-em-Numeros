import { PILLAR_WEIGHTS } from '@/lib/scoring';
import type {
  HouseType,
  Parliamentarian,
  YearlyScorePillars,
} from '@/types/parliament';

export type AwardScope = 'annual' | 'legislature';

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

export interface AwardsSummary {
  computedAtIso: string;
  legislatura: number;
  periodLabel: string;
  legislatureAwards: {
    camara: AwardCategoryResult;
    senado: AwardCategoryResult;
  };
  annualYears: number[];
  annualAwardsByYear: Record<
    number,
    {
      camara: AwardCategoryResult;
      senado: AwardCategoryResult;
    }
  >;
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
    };
  }

  return {
    computedAtIso: now.toISOString(),
    legislatura,
    periodLabel: `${legislatura}.ª Legislatura (${minYear}–${legislatureEndYear})`,
    legislatureAwards,
    annualYears: years,
    annualAwardsByYear,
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
