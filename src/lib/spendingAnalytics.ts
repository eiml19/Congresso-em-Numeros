import type { HouseType, Parliamentarian } from '@/types/parliament';

export interface YearlyHouseSpendingPoint {
  year: number;
  camaraTotal: number;
  senadoTotal: number;
  total: number;
}

export interface AggregatedSpendingCategory {
  categoria: string;
  valor: number;
  pct: number;
  altoRisco: boolean;
}

export interface SpendingStatisticalSignal {
  id: string;
  officialId?: number;
  nome: string;
  casa: HouseType;
  partido: string;
  uf: string;
  gastoAnual: number;
  medianaEstado: number;
  diffMedianaPct: number;
  percentualAltoRisco: number;
  topSupplierName?: string;
  topSupplierPct?: number;
  glosasValor: number;
  glosasPct?: number;
  reasons: string[];
}

export interface SpendingOverview {
  totalParlamentares: number;
  totalGastoAnualizado: number;
  totalGastoMandato: number;
  medianaCamara: number;
  medianaSenado: number;
  totalEmendas: number;
  emendasPixPct: number | null;
  yearlyEvolution: YearlyHouseSpendingPoint[];
  topCategories: AggregatedSpendingCategory[];
  topSupplierConcentrations: SpendingStatisticalSignal[];
  statisticalSignals: SpendingStatisticalSignal[];
}

function medianOf(values: number[]): number {
  const valid = values
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0
    ? Math.round((valid[mid - 1] + valid[mid]) / 2)
    : Math.round(valid[mid]);
}

function isActiveMember(p: Parliamentarian): boolean {
  if (p.id.startsWith('tse2026-')) return false;
  if (p.isHistorical) return false;
  if (p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0) {
    return false;
  }
  return true;
}

/**
 * Consolida métricas financeiras, evolução anual (2023–2026), composição por
 * rubrica e sinais estatísticos para análise pública (sem presumir irregularidade).
 */
export function buildSpendingOverview(
  parliamentarians: Parliamentarian[],
  filters?: { casa?: HouseType | 'todas'; uf?: string; partido?: string }
): SpendingOverview {
  const active = parliamentarians.filter((p) => {
    if (!isActiveMember(p)) return false;
    if (filters?.casa && filters.casa !== 'todas' && p.casa !== filters.casa) {
      return false;
    }
    if (filters?.uf && filters.uf !== 'TODOS' && p.uf !== filters.uf) {
      return false;
    }
    if (
      filters?.partido &&
      filters.partido !== 'TODOS' &&
      p.partido !== filters.partido
    ) {
      return false;
    }
    return true;
  });

  let totalGastoAnualizado = 0;
  let totalGastoMandato = 0;
  let totalEmendas = 0;
  let totalEmendasPix = 0;

  const camaraSpends: number[] = [];
  const senadoSpends: number[] = [];
  const yearlyMap = new Map<number, { camara: number; senado: number }>();
  const categoryMap = new Map<string, { valor: number; altoRisco: boolean }>();

  const allSignals: SpendingStatisticalSignal[] = [];

  for (const p of active) {
    const ef = p.pillarDetails.eficienciaGastos;
    const admin = p.pillarDetails.transparencia.conformidadeAdministrativa;

    totalGastoAnualizado += ef.gastoAnual;
    totalGastoMandato += ef.gastoTotalMandato ?? ef.gastoAnual;

    if (p.casa === 'camara') camaraSpends.push(ef.gastoAnual);
    else senadoSpends.push(ef.gastoAnual);

    if (admin.emendasTotal && admin.emendasTotal > 0) {
      totalEmendas += admin.emendasTotal;
      totalEmendasPix += admin.emendasPixValor ?? 0;
    }

    for (const yh of p.yearlyHistory ?? []) {
      const bucket = yearlyMap.get(yh.year) ?? { camara: 0, senado: 0 };
      if (p.casa === 'camara') bucket.camara += yh.gasto;
      else bucket.senado += yh.gasto;
      yearlyMap.set(yh.year, bucket);
    }

    for (const cat of ef.categorias ?? []) {
      const key = cat.categoria.trim();
      if (!key || cat.valor <= 0) continue;
      const prev = categoryMap.get(key) ?? { valor: 0, altoRisco: false };
      prev.valor += cat.valor;
      if (cat.altoRisco) prev.altoRisco = true;
      categoryMap.set(key, prev);
    }

    const diffMedianaPct =
      ef.medianaEstado > 0
        ? Math.round(
            ((ef.gastoAnual - ef.medianaEstado) / ef.medianaEstado) * 1000
          ) / 10
        : 0;

    const reasons: string[] = [];
    if (ef.medianaEstado > 0 && ef.gastoAnual > ef.medianaEstado * 1.3) {
      reasons.push(
        `+${diffMedianaPct.toFixed(1).replace('.', ',')}% acima da mediana de ${p.uf}`
      );
    }
    if (ef.percentualAltoRisco >= 35) {
      reasons.push(`${ef.percentualAltoRisco}% em rubricas de maior risco`);
    }
    if ((admin.topSupplierPct ?? 0) >= 40 && admin.topSupplierName) {
      reasons.push(`${admin.topSupplierPct}% concentrados no maior fornecedor`);
    }
    if (admin.glosasDisponivel && (admin.glosasPct ?? 0) >= 2.0) {
      reasons.push(
        `${admin.glosasPct?.toFixed(1).replace('.', ',')}% em glosas CEAP`
      );
    }

    allSignals.push({
      id: p.id,
      officialId: p.officialId,
      nome: p.nome,
      casa: p.casa,
      partido: p.partido,
      uf: p.uf,
      gastoAnual: ef.gastoAnual,
      medianaEstado: ef.medianaEstado,
      diffMedianaPct,
      percentualAltoRisco: ef.percentualAltoRisco,
      topSupplierName: admin.topSupplierName,
      topSupplierPct: admin.topSupplierPct,
      glosasValor: admin.glosasValor,
      glosasPct: admin.glosasPct,
      reasons,
    });
  }

  const yearlyEvolution: YearlyHouseSpendingPoint[] = Array.from(
    yearlyMap.entries()
  )
    .sort(([a], [b]) => a - b)
    .map(([year, v]) => ({
      year,
      camaraTotal: Math.round(v.camara),
      senadoTotal: Math.round(v.senado),
      total: Math.round(v.camara + v.senado),
    }));

  const categorySum = Array.from(categoryMap.values()).reduce(
    (acc, c) => acc + c.valor,
    0
  );
  const topCategories: AggregatedSpendingCategory[] = Array.from(
    categoryMap.entries()
  )
    .map(([categoria, v]) => ({
      categoria,
      valor: Math.round(v.valor),
      pct:
        categorySum > 0
          ? Math.round((v.valor / categorySum) * 1000) / 10
          : 0,
      altoRisco: v.altoRisco,
    }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 10);

  const topSupplierConcentrations = allSignals
    .filter((s) => Boolean(s.topSupplierName) && (s.topSupplierPct ?? 0) > 0)
    .sort((a, b) => (b.topSupplierPct ?? 0) - (a.topSupplierPct ?? 0))
    .slice(0, 12);

  const statisticalSignals = allSignals
    .filter((s) => s.reasons.length > 0)
    .sort(
      (a, b) =>
        b.reasons.length - a.reasons.length ||
        b.diffMedianaPct - a.diffMedianaPct ||
        b.gastoAnual - a.gastoAnual
    );

  return {
    totalParlamentares: active.length,
    totalGastoAnualizado: Math.round(totalGastoAnualizado),
    totalGastoMandato: Math.round(totalGastoMandato),
    medianaCamara: medianOf(camaraSpends),
    medianaSenado: medianOf(senadoSpends),
    totalEmendas: Math.round(totalEmendas),
    emendasPixPct:
      totalEmendas > 0
        ? Math.round((totalEmendasPix / totalEmendas) * 1000) / 10
        : null,
    yearlyEvolution,
    topCategories,
    topSupplierConcentrations,
    statisticalSignals,
  };
}
