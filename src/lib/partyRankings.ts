import {
  calculateDistributionStats,
  getAwardTier,
} from '@/lib/scoring';
import { HouseType, Parliamentarian } from '@/types/parliament';

export interface CoalitionDefinition {
  id: string;
  nome: string;
  tipo: 'Federação Oficial (TSE)' | 'Bloco / Coligação Parlamentar' | 'Independente';
  partidos: string[];
  descricao: string;
}

export const COALITION_DEFINITIONS: CoalitionDefinition[] = [
  {
    id: 'federacao-brasil-esperanca',
    nome: 'Federação Brasil da Esperança (FE Brasil)',
    tipo: 'Federação Oficial (TSE)',
    partidos: ['PT', 'PCdoB', 'PV'],
    descricao: 'Federação partidária oficial registrada no TSE (PT, PCdoB e PV).',
  },
  {
    id: 'federacao-psol-rede',
    nome: 'Federação PSOL REDE',
    tipo: 'Federação Oficial (TSE)',
    partidos: ['PSOL', 'REDE'],
    descricao: 'Federação partidária oficial registrada no TSE (PSOL e REDE).',
  },
  {
    id: 'federacao-psdb-cidadania',
    nome: 'Federação PSDB Cidadania',
    tipo: 'Federação Oficial (TSE)',
    partidos: ['PSDB', 'CIDADANIA'],
    descricao: 'Federação partidária oficial registrada no TSE (PSDB e Cidadania).',
  },
  {
    id: 'federacao-uniao-progressista',
    nome: 'União Progressista (PP + UNIÃO)',
    tipo: 'Bloco / Coligação Parlamentar',
    partidos: ['PP', 'UNIÃO'],
    descricao: 'Federação/coligação articulada entre Progressistas (PP) e União Brasil.',
  },
  {
    id: 'bloco-centro-pragmatico',
    nome: 'Bloco MDB · PSD · Republicanos · Podemos',
    tipo: 'Bloco / Coligação Parlamentar',
    partidos: ['MDB', 'PSD', 'REPUBLICANOS', 'PODE'],
    descricao: 'Bloco parlamentar de centro atuante em votações conjuntas no Congresso.',
  },
  {
    id: 'bloco-oposicao-direita',
    nome: 'Bloco PL · NOVO',
    tipo: 'Bloco / Coligação Parlamentar',
    partidos: ['PL', 'NOVO'],
    descricao: 'Alinhamento parlamentar de oposição liberal-conservadora.',
  },
  {
    id: 'bloco-centro-esquerda',
    nome: 'Bloco PSB · PDT · Avante · Solidariedade',
    tipo: 'Bloco / Coligação Parlamentar',
    partidos: ['PSB', 'PDT', 'AVANTE', 'SOLIDARIEDADE'],
    descricao: 'Partidos de centro-esquerda e trabalhistas fora das federações do TSE.',
  },
  {
    id: 'outros-independentes',
    nome: 'PRD · Missão · Sem Partido',
    tipo: 'Independente',
    partidos: ['PRD', 'MISSÃO', 'S/Partido'],
    descricao: 'Legendas menores e mandatos sem filiação partidária ativa.',
  },
];

export interface PartyRankingRow {
  id: string;
  nome: string;
  subtitulo?: string;
  tipo?: CoalitionDefinition['tipo'];
  partidos: string[];
  elegiveis: number;
  totalBancada: number;
  camaraCount: number;
  senadoCount: number;
  mediaObjetiva: number;
  medianaObjetiva: number;
  p25: number;
  p75: number;
  diamanteCount: number;
  ouroCount: number;
  prataCount: number;
  bronzeCount: number;
  condenadosCount: number;
  govAlignmentPct: number | null;
  govAlignmentCount: number;
  melhorParlamentar: { id: string; nome: string; nota: number } | null;
}

export type RankingYearScope = 'mandato' | number;

function resolveScopedScore(
  p: Parliamentarian,
  yearScope: RankingYearScope,
  ignoreConvictions: boolean
): { eligible: boolean; score: number | null } {
  if (yearScope === 'mandato') {
    if (p.excludedFromRanking) return { eligible: false, score: null };
    return {
      eligible: true,
      score: ignoreConvictions ? p.baseObjectiveScore : p.objectiveScore,
    };
  }
  const ys = p.yearlyScores?.find((r) => r.year === yearScope);
  if (!ys || !ys.eligible || ys.score === null) {
    return { eligible: false, score: null };
  }
  return { eligible: true, score: ys.score };
}

function summarizeGroup(
  id: string,
  nome: string,
  partidos: string[],
  members: Parliamentarian[],
  ignoreConvictions: boolean,
  extra?: { subtitulo?: string; tipo?: CoalitionDefinition['tipo'] },
  yearScope: RankingYearScope = 'mandato'
): PartyRankingRow {
  const eligibleEntries = members
    .map((p) => ({
      p,
      scoped: resolveScopedScore(p, yearScope, ignoreConvictions),
    }))
    .filter(
      (entry): entry is { p: Parliamentarian; scoped: { eligible: true; score: number } } =>
        entry.scoped.eligible && entry.scoped.score !== null
    );

  const eligible = eligibleEntries.map((e) => e.p);
  const scores = eligibleEntries.map((e) => e.scoped.score);
  const stats = calculateDistributionStats(scores);

  let diamanteCount = 0;
  let ouroCount = 0;
  let prataCount = 0;
  let bronzeCount = 0;
  let condenadosCount = 0;
  let best: { id: string; nome: string; nota: number } | null = null;

  const poolForCounts = yearScope === 'mandato' ? members : eligible;
  for (const p of poolForCounts) {
    if (p.integrityFactor < 1.0) condenadosCount++;
  }

  const govValues = poolForCounts
    .map((p) =>
      p.voteAlignment?.availableInHouse &&
      p.voteAlignment.govAlignment &&
      !p.voteAlignment.govAlignment.lowCoverage
        ? p.voteAlignment.govAlignment.alignmentPct
        : null
    )
    .filter((v): v is number => v !== null);
  const govAlignmentCount = govValues.length;
  const govAlignmentPct =
    govAlignmentCount > 0
      ? Math.round(
          (govValues.reduce((acc, v) => acc + v, 0) / govAlignmentCount) * 10
        ) / 10
      : null;

  for (const { p, scoped } of eligibleEntries) {
    const score = scoped.score;
    // Selos permanecem sempre referentes ao mandato consolidado (Metodologia v2.0)
    const tier = getAwardTier(p.objectiveScore, p.excludedFromRanking, p.integrityFactor);
    if (tier === 'diamante') diamanteCount++;
    else if (tier === 'ouro') ouroCount++;
    else if (tier === 'prata') prataCount++;
    else if (tier === 'bronze') bronzeCount++;

    if (!best || score > best.nota) {
      best = { id: p.id, nome: p.nome, nota: score };
    }
  }

  return {
    id,
    nome,
    subtitulo: extra?.subtitulo,
    tipo: extra?.tipo,
    partidos,
    elegiveis: eligible.length,
    totalBancada: poolForCounts.length,
    camaraCount: poolForCounts.filter((p) => p.casa === 'camara').length,
    senadoCount: poolForCounts.filter((p) => p.casa === 'senado').length,
    mediaObjetiva: stats.media,
    medianaObjetiva: stats.mediana,
    p25: stats.p25,
    p75: stats.p75,
    diamanteCount,
    ouroCount,
    prataCount,
    bronzeCount,
    condenadosCount,
    govAlignmentPct,
    govAlignmentCount,
    melhorParlamentar: best,
  };
}

function isCurrentLegislatureMember(p: Parliamentarian): boolean {
  if (p.isHistorical) return false;
  if (p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0) {
    return false;
  }
  return true;
}

export function buildPartyRankings(
  parliamentarians: Parliamentarian[],
  casa: HouseType | 'todas' = 'todas',
  ignoreConvictions = false,
  yearScope: RankingYearScope = 'mandato'
): PartyRankingRow[] {
  const activePool = parliamentarians.filter(isCurrentLegislatureMember);
  const scoped =
    casa === 'todas'
      ? activePool
      : activePool.filter((p) => p.casa === casa);

  const byParty = new Map<string, Parliamentarian[]>();
  for (const p of scoped) {
    const key = p.partido || 'S/Partido';
    const arr = byParty.get(key) ?? [];
    arr.push(p);
    byParty.set(key, arr);
  }

  return Array.from(byParty.entries())
    .map(([party, members]) =>
      summarizeGroup(party, party, [party], members, ignoreConvictions, undefined, yearScope)
    )
    .filter((row) => row.elegiveis > 0)
    .sort((a, b) => {
      if (b.mediaObjetiva !== a.mediaObjetiva) {
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      return b.elegiveis - a.elegiveis;
    });
}

export function buildCoalitionRankings(
  parliamentarians: Parliamentarian[],
  casa: HouseType | 'todas' = 'todas',
  ignoreConvictions = false,
  yearScope: RankingYearScope = 'mandato'
): PartyRankingRow[] {
  const activePool = parliamentarians.filter(isCurrentLegislatureMember);
  const scoped =
    casa === 'todas'
      ? activePool
      : activePool.filter((p) => p.casa === casa);

  const partyToCoalition = new Map<string, CoalitionDefinition>();
  for (const def of COALITION_DEFINITIONS) {
    for (const sig of def.partidos) {
      partyToCoalition.set(sig, def);
    }
  }

  const buckets = new Map<string, { def: CoalitionDefinition; members: Parliamentarian[] }>();
  for (const def of COALITION_DEFINITIONS) {
    buckets.set(def.id, { def, members: [] });
  }

  const fallbackDef = COALITION_DEFINITIONS[COALITION_DEFINITIONS.length - 1];
  for (const p of scoped) {
    const def = partyToCoalition.get(p.partido) ?? fallbackDef;
    buckets.get(def.id)!.members.push(p);
  }

  return Array.from(buckets.values())
    .map(({ def, members }) =>
      summarizeGroup(
        def.id,
        def.nome,
        def.partidos,
        members,
        ignoreConvictions,
        {
          subtitulo: def.descricao,
          tipo: def.tipo,
        },
        yearScope
      )
    )
    .filter((row) => row.elegiveis > 0)
    .sort((a, b) => {
      if (b.mediaObjetiva !== a.mediaObjetiva) {
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      return b.elegiveis - a.elegiveis;
    });
}
