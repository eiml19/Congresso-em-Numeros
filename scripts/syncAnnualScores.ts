import fs from 'node:fs';
import path from 'node:path';
import {
  AnnualNormalizationBenchmarks,
  computeAnnualParliamentarianScore,
} from '@/lib/scoring';
import type {
  CongressCatalogMeta,
  Parliamentarian,
  YearlyScoreRecord,
} from '@/types/parliament';

const YEARS = [2023, 2024, 2025, 2026];
const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data', 'cache');
const SNAPSHOT_PATH = path.join(
  ROOT,
  'public',
  'data',
  'parliamentarians-snapshot.json'
);
const SNAPSHOT_57_PATH = path.join(ROOT, 'public', 'data', 'snapshot-57.json');

interface TopSupplier {
  key: string;
  val: number;
  name: string;
}

interface SpendEntry {
  total: number;
  highRisk: number;
  divulgacao: number;
  glosaTotal: number;
  glosaQtd: number;
  auxilioMoradia?: boolean;
  docCount?: number;
  docValidCount?: number;
  topSuppliers?: TopSupplier[];
  aeronavesEmbarcacoes?: number;
  locacaoVeiculos?: number;
  viagens?: number;
  segurancaPrivada?: number;
  segurancaConsultoria?: number;
}

interface SenadoDetailEntry {
  votacoes: number;
  abstencoes: number;
  relatorias: number;
  autorias: number;
}

interface YearCacheBundle {
  year: number;
  camaraCeap: Record<string, SpendEntry>;
  camaraEventos: Record<string, number>;
  camaraVotos: Record<string, number>;
  camaraAbst: Record<string, number>;
  camaraProps: Record<string, number>;
  camaraOrientacoesByRole: Record<string, number>;
  camaraActiveMonths: Record<string, string[]>;
  senadoCeaps: Record<string, SpendEntry>;
  senadoDetails: Record<string, SenadoDetailEntry>;
  senadoActiveMonths: Record<string, string[]>;
}

interface SnapshotFile {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round2(value: number, min = 0, max = 10): number {
  return Math.max(min, Math.min(max, Math.round(value * 100) / 100));
}

function computeTopSupplier(entry?: SpendEntry): { pct: number; name?: string } {
  if (!entry || !entry.topSuppliers || entry.topSuppliers.length === 0 || entry.total <= 0) {
    return { pct: 0 };
  }
  const top = entry.topSuppliers[0];
  return {
    pct: Math.round((top.val / entry.total) * 1000) / 10,
    name: top.name,
  };
}

function computeDocPct(entry?: SpendEntry): number | undefined {
  if (!entry || !entry.docCount || entry.docCount <= 0) return undefined;
  return Math.round(((entry.docValidCount ?? 0) / entry.docCount) * 1000) / 10;
}

function main() {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(`Snapshot não encontrado em ${SNAPSHOT_PATH}`);
  }
  const prevBytes = fs.statSync(SNAPSHOT_PATH).size;
  const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as SnapshotFile;

  const bundles = new Map<number, YearCacheBundle>();
  for (const year of YEARS) {
    const cacheFile = path.join(CACHE_DIR, `year-${year}.json`);
    if (!fs.existsSync(cacheFile)) {
      throw new Error(`Cache anual ausente: ${cacheFile}`);
    }
    bundles.set(year, JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as YearCacheBundle);
  }

  // Mapa id oficial -> UF para calcular medianas estaduais anuais
  const camUfById = new Map<string, string>();
  const senUfById = new Map<string, string>();
  for (const p of snap.items) {
    if (p.id.startsWith('tse2026-') || !p.officialId) continue;
    if (p.casa === 'camara') camUfById.set(String(p.officialId), p.uf);
    else senUfById.set(String(p.officialId), p.uf);
  }

  // Medianas anuais por Casa para normalização intra-ano justa
  const rawCamMedians: Record<number, { ev: number; vot: number; prop: number }> = {};
  const rawSenMedians: Record<number, { vot: number; rel: number; aut: number }> = {};
  const camUfSpendMedian = new Map<number, Map<string, number>>();
  const camUfTravelMedian = new Map<number, Map<string, number>>();
  const senUfSpendMedian = new Map<number, Map<string, number>>();
  const senUfTravelMedian = new Map<number, Map<string, number>>();

  for (const year of YEARS) {
    const b = bundles.get(year)!;
    const fullCamKeys = Object.keys(b.camaraActiveMonths).filter(
      (k) => (b.camaraActiveMonths[k]?.length ?? 0) >= 9
    );
    const fullSenKeys = Object.keys(b.senadoActiveMonths).filter(
      (k) => (b.senadoActiveMonths[k]?.length ?? 0) >= 9
    );

    rawCamMedians[year] = {
      ev: median(fullCamKeys.map((k) => b.camaraEventos[k] ?? 0)),
      vot: median(fullCamKeys.map((k) => b.camaraVotos[k] ?? 0)),
      prop: median(fullCamKeys.map((k) => b.camaraProps[k] ?? 0)),
    };
    rawSenMedians[year] = {
      vot: median(fullSenKeys.map((k) => b.senadoDetails[k]?.votacoes ?? 0)),
      rel: median(fullSenKeys.map((k) => b.senadoDetails[k]?.relatorias ?? 0)),
      aut: median(fullSenKeys.map((k) => b.senadoDetails[k]?.autorias ?? 0)),
    };

    // Câmara UF medians (anualizados pelos meses ativos no ano)
    const camNatSpendVals: number[] = [];
    const camNatTravelVals: number[] = [];
    const camByUf = new Map<string, number[]>();
    const camTravelByUf = new Map<string, number[]>();
    for (const [k, entry] of Object.entries(b.camaraCeap)) {
      const m = b.camaraActiveMonths[k]?.length ?? 0;
      if (m < 3 || entry.total <= 0) continue;
      const ann = (entry.total / m) * 12;
      const annTravel = ((entry.viagens ?? 0) / m) * 12;
      camNatSpendVals.push(ann);
      if (annTravel > 0) camNatTravelVals.push(annTravel);
      const uf = camUfById.get(k);
      if (uf) {
        camByUf.set(uf, [...(camByUf.get(uf) ?? []), ann]);
        if (annTravel > 0) {
          camTravelByUf.set(uf, [...(camTravelByUf.get(uf) ?? []), annTravel]);
        }
      }
    }
    const camNatSpendMed = median(camNatSpendVals) || 450000;
    const camNatTravelMed = median(camNatTravelVals) || 90000;
    const ufSpendMap = new Map<string, number>();
    const ufTravelMap = new Map<string, number>();
    for (const [uf, vals] of camByUf.entries()) {
      ufSpendMap.set(uf, vals.length >= 3 ? median(vals) : camNatSpendMed);
    }
    for (const [uf, vals] of camTravelByUf.entries()) {
      ufTravelMap.set(uf, vals.length >= 3 ? median(vals) : camNatTravelMed);
    }
    ufSpendMap.set('_NAT', camNatSpendMed);
    ufTravelMap.set('_NAT', camNatTravelMed);
    camUfSpendMedian.set(year, ufSpendMap);
    camUfTravelMedian.set(year, ufTravelMap);

    // Senado UF medians com shrinkage estabilizado (n = 3 por UF)
    const senNatSpendVals: number[] = [];
    const senNatTravelVals: number[] = [];
    const senByUf = new Map<string, number[]>();
    const senTravelByUf = new Map<string, number[]>();
    for (const [k, entry] of Object.entries(b.senadoCeaps)) {
      const m = b.senadoActiveMonths[k]?.length ?? 0;
      if (m < 3 || entry.total <= 0) continue;
      const ann = (entry.total / m) * 12;
      const annTravel = ((entry.viagens ?? 0) / m) * 12;
      senNatSpendVals.push(ann);
      if (annTravel > 0) senNatTravelVals.push(annTravel);
      const uf = senUfById.get(k);
      if (uf) {
        senByUf.set(uf, [...(senByUf.get(uf) ?? []), ann]);
        if (annTravel > 0) {
          senTravelByUf.set(uf, [...(senTravelByUf.get(uf) ?? []), annTravel]);
        }
      }
    }
    const senNatSpendMed = median(senNatSpendVals) || 440000;
    const senNatTravelMed = median(senNatTravelVals) || 110000;
    const sSpendMap = new Map<string, number>();
    const sTravelMap = new Map<string, number>();
    for (const [uf, vals] of senByUf.entries()) {
      const rawMed = median(vals);
      // Shrinkage: 60% mediana da UF + 40% mediana nacional (n=3)
      sSpendMap.set(uf, rawMed * 0.6 + senNatSpendMed * 0.4);
    }
    for (const [uf, vals] of senTravelByUf.entries()) {
      const rawMed = median(vals);
      sTravelMap.set(uf, rawMed * 0.6 + senNatTravelMed * 0.4);
    }
    sSpendMap.set('_NAT', senNatSpendMed);
    sTravelMap.set('_NAT', senNatTravelMed);
    senUfSpendMedian.set(year, sSpendMap);
    senUfTravelMedian.set(year, sTravelMap);
  }

  // Referencial da legislatura = média dos anos já encerrados (2023–2025)
  const closedYears = [2023, 2024, 2025];
  const refCam = {
    ev: avg(closedYears.map((y) => rawCamMedians[y].ev)) || 180,
    vot: avg(closedYears.map((y) => rawCamMedians[y].vot)) || 275,
    prop: avg(closedYears.map((y) => rawCamMedians[y].prop)) || 160,
  };
  const refSen = {
    vot: avg(closedYears.map((y) => rawSenMedians[y].vot)) || 115,
    rel: avg(closedYears.map((y) => rawSenMedians[y].rel)) || 17,
    aut: avg(closedYears.map((y) => rawSenMedians[y].aut)) || 90,
  };

  const camBenchmarks = new Map<number, AnnualNormalizationBenchmarks>();
  const senBenchmarks = new Map<number, AnnualNormalizationBenchmarks>();
  for (const year of YEARS) {
    camBenchmarks.set(year, {
      eventScale: rawCamMedians[year].ev > 0 ? refCam.ev / rawCamMedians[year].ev : 1,
      voteScale: rawCamMedians[year].vot > 0 ? refCam.vot / rawCamMedians[year].vot : 1,
      prodScale: rawCamMedians[year].prop > 0 ? refCam.prop / rawCamMedians[year].prop : 1,
    });
    senBenchmarks.set(year, {
      voteScale: rawSenMedians[year].vot > 0 ? refSen.vot / rawSenMedians[year].vot : 1,
      relScale: rawSenMedians[year].rel > 0 ? refSen.rel / rawSenMedians[year].rel : 1,
      autScale: rawSenMedians[year].aut > 0 ? refSen.aut / rawSenMedians[year].aut : 1,
    });
  }

  const camAvgSums: Record<number, number[]> = { 2023: [], 2024: [], 2025: [], 2026: [] };
  const senAvgSums: Record<number, number[]> = { 2023: [], 2024: [], 2025: [], 2026: [] };

  let processedActive = 0;

  for (const p of snap.items) {
    if (p.id.startsWith('tse2026-') || !p.officialId) continue;
    processedActive++;
    const k = String(p.officialId);

    const ca = p.pillarDetails.transparencia.conformidadeAdministrativa;
    const emendasCgu =
      ca?.emendasTotal !== undefined &&
      ca.emendasTotal !== null &&
      ca.emendasTotal > 0
        ? {
            total: ca.emendasTotal,
            empenhado: ca.emendasTotal,
            pago: ca.emendasTotal,
            pixValor:
              ca.emendasPixValor ??
              Math.round((ca.emendasTotal * (ca.emendasPixPct ?? 0)) / 100),
            pixPct: ca.emendasPixPct ?? 0,
          }
        : undefined;

    const yearlyScores: YearlyScoreRecord[] = [];

    for (const year of YEARS) {
      const b = bundles.get(year)!;
      const role = p.institutionalRole ?? null;
      const isLeader = Boolean(role && role.startsWith('LIDER_'));

      if (p.casa === 'camara') {
        const ceap = b.camaraCeap[k];
        const monthsList = b.camaraActiveMonths[k] ?? [];
        const activeMonths = monthsList.length;
        const activeDays = Math.round(activeMonths * 30.4375);
        const total = ceap?.total ?? 0;
        const annSpend = activeMonths > 0 ? Math.round((total / activeMonths) * 12) : 0;
        const ufSpendMed =
          camUfSpendMedian.get(year)?.get(p.uf) ??
          camUfSpendMedian.get(year)?.get('_NAT') ??
          450000;
        const ufTravelMed =
          camUfTravelMedian.get(year)?.get(p.uf) ??
          camUfTravelMedian.get(year)?.get('_NAT') ??
          90000;
        const highRiskPct =
          total > 0 ? Math.round(((ceap?.highRisk ?? 0) / total) * 1000) / 10 : 0;
        const divPct =
          total > 0 ? Math.round(((ceap?.divulgacao ?? 0) / total) * 1000) / 10 : 0;
        const topSup = computeTopSupplier(ceap);
        const orientacoes =
          isLeader && role ? (b.camaraOrientacoesByRole[role] ?? 0) : 0;

        const missingMandatory: ('eficienciaGastos' | 'atuacao' | 'producao')[] = [];
        if (activeMonths >= 3 && !ceap) missingMandatory.push('eficienciaGastos');

        const ys = computeAnnualParliamentarianScore({
          year,
          casa: 'camara',
          integrityFactor: p.integrityFactor,
          situacao: 'Exercício',
          institutionalRole: role,
          activeDays,
          activeMonths,
          orientacoesBancada2025: orientacoes,
          eventos2025: b.camaraEventos[k] ?? 0,
          votacoes2025: b.camaraVotos[k] ?? 0,
          abstencoes2025: b.camaraAbst[k] ?? 0,
          proposicoes2025: b.camaraProps[k] ?? 0,
          glosaQtd: ceap?.glosaQtd ?? 0,
          glosaTotal: ceap?.glosaTotal ?? 0,
          camaraGlosasAvailable: Boolean(ceap),
          auxilioMoradia: Boolean(ceap?.auxilioMoradia),
          camaraHousingAvailable: Boolean(ceap),
          camaraGabineteAberto: Boolean(p.email),
          topSupplierPct: topSup.pct,
          topSupplierName: topSup.name,
          docComprovacaoPct: computeDocPct(ceap),
          aeronavesEmbarcacoesValor: ceap?.aeronavesEmbarcacoes ?? 0,
          locacaoVeiculosValor: ceap?.locacaoVeiculos ?? 0,
          viagensValor: ceap?.viagens ?? 0,
          viagensMedianaUf: ufTravelMed,
          segurancaPrivadaValor: ceap?.segurancaPrivada ?? 0,
          segurancaConsultoriaValor: ceap?.segurancaConsultoria ?? 0,
          emendasCgu,
          gastoAnual: annSpend,
          medianaEstado: ufSpendMed,
          percentualAltoRisco: highRiskPct,
          divulgacaoPct: divPct,
          missingMandatoryPillars: missingMandatory,
          benchmarks: camBenchmarks.get(year),
        });

        yearlyScores.push(ys);
        if (ys.eligible && ys.score !== null) {
          camAvgSums[year].push(ys.score);
        }
      } else {
        const ceaps = b.senadoCeaps[k];
        const det = b.senadoDetails[k];
        const monthsList = b.senadoActiveMonths[k] ?? [];
        const activeMonths = monthsList.length;
        const activeDays = Math.round(activeMonths * 30.4375);
        const total = ceaps?.total ?? 0;
        const annSpend = activeMonths > 0 ? Math.round((total / activeMonths) * 12) : 0;
        const ufSpendMed =
          senUfSpendMedian.get(year)?.get(p.uf) ??
          senUfSpendMedian.get(year)?.get('_NAT') ??
          440000;
        const ufTravelMed =
          senUfTravelMedian.get(year)?.get(p.uf) ??
          senUfTravelMedian.get(year)?.get('_NAT') ??
          110000;
        const highRiskPct =
          total > 0 ? Math.round(((ceaps?.highRisk ?? 0) / total) * 1000) / 10 : 0;
        const divPct =
          total > 0 ? Math.round(((ceaps?.divulgacao ?? 0) / total) * 1000) / 10 : 0;
        const topSup = computeTopSupplier(ceaps);

        const missingMandatory: ('eficienciaGastos' | 'atuacao' | 'producao')[] = [];
        if (activeMonths >= 3 && !ceaps) missingMandatory.push('eficienciaGastos');

        const ys = computeAnnualParliamentarianScore({
          year,
          casa: 'senado',
          integrityFactor: p.integrityFactor,
          situacao: 'Exercício',
          institutionalRole: role,
          activeDays,
          activeMonths,
          orientacoesBancada2025: 0,
          missingMandatoryPillars: missingMandatory,
          topSupplierPct: topSup.pct,
          topSupplierName: topSup.name,
          docComprovacaoPct: computeDocPct(ceaps),
          aeronavesEmbarcacoesValor: ceaps?.aeronavesEmbarcacoes ?? 0,
          locacaoVeiculosValor: ceaps?.locacaoVeiculos ?? 0,
          viagensValor: ceaps?.viagens ?? 0,
          viagensMedianaUf: ufTravelMed,
          segurancaPrivadaValor: ceaps?.segurancaPrivada ?? 0,
          segurancaConsultoriaValor: ceaps?.segurancaConsultoria ?? 0,
          emendasCgu,
          votacoes2025: det?.votacoes ?? 0,
          abstencoes2025: det?.abstencoes ?? 0,
          relatorias2025: det?.relatorias ?? 0,
          autorias2025: det?.autorias ?? 0,
          gastoAnual: annSpend,
          medianaEstado: ufSpendMed,
          percentualAltoRisco: highRiskPct,
          divulgacaoPct: divPct,
          benchmarks: senBenchmarks.get(year),
        });

        yearlyScores.push(ys);
        if (ys.eligible && ys.score !== null) {
          senAvgSums[year].push(ys.score);
        }
      }
    }

    p.yearlyScores = yearlyScores;
  }

  const camAverages: Record<number, number> = {};
  const senAverages: Record<number, number> = {};
  for (const year of YEARS) {
    camAverages[year] = round2(avg(camAvgSums[year]), 0, 10);
    senAverages[year] = round2(avg(senAvgSums[year]), 0, 10);
  }

  snap.meta.yearlyHouseAverages = {
    camara: camAverages,
    senado: senAverages,
  };

  const outJson = JSON.stringify(snap);
  fs.writeFileSync(SNAPSHOT_PATH, outJson, 'utf8');
  if (fs.existsSync(SNAPSHOT_57_PATH)) {
    fs.writeFileSync(SNAPSHOT_57_PATH, outJson, 'utf8');
  }
  const newBytes = fs.statSync(SNAPSHOT_PATH).size;

  console.log('=== Notas Anuais Calculadas (57.ª Legislatura 2023–2026) ===');
  console.log(`Parlamentares ativos processados: ${processedActive}`);
  for (const year of YEARS) {
    console.log(
      `  ${year}: Câmara ${camAvgSums[year].length} eleg. (média ${camAverages[year].toFixed(2)}) | Senado ${senAvgSums[year].length} eleg. (média ${senAverages[year].toFixed(2)})`
    );
  }
  console.log(
    `Tamanho do snapshot: ${prevBytes.toLocaleString('pt-BR')} → ${newBytes.toLocaleString('pt-BR')} bytes (+${((newBytes - prevBytes) / 1024).toFixed(1)} KiB)`
  );
}

main();
