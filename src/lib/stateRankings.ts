import { calculateDistributionStats, getAwardTier } from '@/lib/scoring';
import { HouseType, Parliamentarian } from '@/types/parliament';

export type BrazilRegion =
  | 'Norte'
  | 'Nordeste'
  | 'Centro-Oeste'
  | 'Sudeste'
  | 'Sul';

export const BRAZIL_REGIONS: BrazilRegion[] = [
  'Norte',
  'Nordeste',
  'Centro-Oeste',
  'Sudeste',
  'Sul',
];

export interface StateMeta {
  uf: string;
  nome: string;
  regiao: BrazilRegion;
}

export const BRAZIL_STATES: Record<string, StateMeta> = {
  AC: { uf: 'AC', nome: 'Acre', regiao: 'Norte' },
  AL: { uf: 'AL', nome: 'Alagoas', regiao: 'Nordeste' },
  AP: { uf: 'AP', nome: 'Amapá', regiao: 'Norte' },
  AM: { uf: 'AM', nome: 'Amazonas', regiao: 'Norte' },
  BA: { uf: 'BA', nome: 'Bahia', regiao: 'Nordeste' },
  CE: { uf: 'CE', nome: 'Ceará', regiao: 'Nordeste' },
  DF: { uf: 'DF', nome: 'Distrito Federal', regiao: 'Centro-Oeste' },
  ES: { uf: 'ES', nome: 'Espírito Santo', regiao: 'Sudeste' },
  GO: { uf: 'GO', nome: 'Goiás', regiao: 'Centro-Oeste' },
  MA: { uf: 'MA', nome: 'Maranhão', regiao: 'Nordeste' },
  MT: { uf: 'MT', nome: 'Mato Grosso', regiao: 'Centro-Oeste' },
  MS: { uf: 'MS', nome: 'Mato Grosso do Sul', regiao: 'Centro-Oeste' },
  MG: { uf: 'MG', nome: 'Minas Gerais', regiao: 'Sudeste' },
  PA: { uf: 'PA', nome: 'Pará', regiao: 'Norte' },
  PB: { uf: 'PB', nome: 'Paraíba', regiao: 'Nordeste' },
  PR: { uf: 'PR', nome: 'Paraná', regiao: 'Sul' },
  PE: { uf: 'PE', nome: 'Pernambuco', regiao: 'Nordeste' },
  PI: { uf: 'PI', nome: 'Piauí', regiao: 'Nordeste' },
  RJ: { uf: 'RJ', nome: 'Rio de Janeiro', regiao: 'Sudeste' },
  RN: { uf: 'RN', nome: 'Rio Grande do Norte', regiao: 'Nordeste' },
  RS: { uf: 'RS', nome: 'Rio Grande do Sul', regiao: 'Sul' },
  RO: { uf: 'RO', nome: 'Rondônia', regiao: 'Norte' },
  RR: { uf: 'RR', nome: 'Roraima', regiao: 'Norte' },
  SC: { uf: 'SC', nome: 'Santa Catarina', regiao: 'Sul' },
  SP: { uf: 'SP', nome: 'São Paulo', regiao: 'Sudeste' },
  SE: { uf: 'SE', nome: 'Sergipe', regiao: 'Nordeste' },
  TO: { uf: 'TO', nome: 'Tocantins', regiao: 'Norte' },
};

export interface StateRankingRow {
  uf: string;
  nome: string;
  regiao: BrazilRegion;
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
  gastoMedioAnual: number;
  atuacaoMedia: number;
  selosPct: number;
  melhorParlamentar: {
    id: string;
    nome: string;
    partido: string;
    nota: number;
  } | null;
}

function isCurrentLegislatureMember(p: Parliamentarian): boolean {
  if (p.isHistorical) return false;
  if (p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0) {
    return false;
  }
  return true;
}

export type StateYearScope = 'mandato' | number;

export function buildStateRankings(
  parliamentarians: Parliamentarian[],
  casa: HouseType | 'todas' = 'todas',
  regiao: BrazilRegion | 'todas' = 'todas',
  ignoreConvictions = false,
  partido = 'TODOS',
  yearScope: StateYearScope = 'mandato'
): StateRankingRow[] {
  const activePool = parliamentarians.filter(isCurrentLegislatureMember);
  const scoped = activePool.filter((p) => {
    if (casa !== 'todas' && p.casa !== casa) return false;
    if (partido !== 'TODOS' && p.partido !== partido) return false;
    return true;
  });

  const byUf = new Map<string, Parliamentarian[]>();
  for (const p of scoped) {
    const uf = (p.uf || '').toUpperCase();
    if (!uf || !BRAZIL_STATES[uf]) continue;
    if (regiao !== 'todas' && BRAZIL_STATES[uf].regiao !== regiao) continue;
    const arr = byUf.get(uf) ?? [];
    arr.push(p);
    byUf.set(uf, arr);
  }

  return Array.from(byUf.entries())
    .map(([uf, members]) => {
      const meta = BRAZIL_STATES[uf];

      const eligibleEntries = members
        .map((p) => {
          if (yearScope === 'mandato') {
            if (p.excludedFromRanking) return null;
            return {
              p,
              score: ignoreConvictions ? p.baseObjectiveScore : p.objectiveScore,
              atuacao: p.pillars.atuacao,
              gasto: p.pillarDetails.eficienciaGastos.gastoAnual,
            };
          }
          const ys = p.yearlyScores?.find((r) => r.year === yearScope);
          if (!ys || !ys.eligible || ys.score === null) return null;
          const yh = p.yearlyHistory?.find((h) => h.year === yearScope);
          return {
            p,
            score: ys.score,
            atuacao: ys.pillars.atuacao,
            gasto: yh?.gasto ?? 0,
          };
        })
        .filter(
          (
            e
          ): e is {
            p: Parliamentarian;
            score: number;
            atuacao: number | null;
            gasto: number;
          } => e !== null
        );

      const eligible = eligibleEntries.map((e) => e.p);
      const scores = eligibleEntries.map((e) => e.score);
      const stats = calculateDistributionStats(scores);

      let diamanteCount = 0;
      let ouroCount = 0;
      let prataCount = 0;
      let bronzeCount = 0;
      let condenadosCount = 0;
      let best: {
        id: string;
        nome: string;
        partido: string;
        nota: number;
      } | null = null;

      const poolForCounts = yearScope === 'mandato' ? members : eligible;
      for (const p of poolForCounts) {
        if (p.integrityFactor < 1.0) condenadosCount++;
      }

      for (const { p, score } of eligibleEntries) {
        // Selos permanecem sempre referentes ao mandato consolidado (Metodologia v2.0)
        const tier = getAwardTier(
          p.objectiveScore,
          p.excludedFromRanking,
          p.integrityFactor
        );
        if (tier === 'diamante') diamanteCount++;
        else if (tier === 'ouro') ouroCount++;
        else if (tier === 'prata') prataCount++;
        else if (tier === 'bronze') bronzeCount++;

        if (!best || score > best.nota) {
          best = { id: p.id, nome: p.nome, partido: p.partido, nota: score };
        }
      }

      const spendingValues =
        yearScope === 'mandato'
          ? members
              .map((p) => p.pillarDetails.eficienciaGastos.gastoAnual)
              .filter((v) => v > 0)
          : eligibleEntries.map((e) => e.gasto).filter((v) => v > 0);

      const gastoMedioAnual =
        spendingValues.length > 0
          ? Math.round(
              spendingValues.reduce((acc, v) => acc + v, 0) /
                spendingValues.length
            )
          : 0;
      const atuacaoValues = eligibleEntries
        .map((e) => e.atuacao)
        .filter((v): v is number => v !== null);
      const atuacaoMedia =
        atuacaoValues.length > 0
          ? Math.round(
              (atuacaoValues.reduce((acc, v) => acc + v, 0) /
                atuacaoValues.length) *
                100
            ) / 100
          : 0;
      const selosPct =
        eligible.length > 0
          ? Math.round(
              ((diamanteCount + ouroCount + prataCount + bronzeCount) /
                eligible.length) *
                1000
            ) / 10
          : 0;

      return {
        uf,
        nome: meta.nome,
        regiao: meta.regiao,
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
        gastoMedioAnual,
        atuacaoMedia,
        selosPct,
        melhorParlamentar: best,
      };
    })
    .filter((row) => row.elegiveis > 0)
    .sort((a, b) => {
      if (b.mediaObjetiva !== a.mediaObjetiva) {
        return b.mediaObjetiva - a.mediaObjetiva;
      }
      return b.elegiveis - a.elegiveis;
    });
}
