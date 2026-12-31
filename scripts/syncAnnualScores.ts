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
const EXERCISE_CACHE_PATH = path.join(CACHE_DIR, 'exercise-periods-57.json');
const SNAPSHOT_PATH = path.join(
  ROOT,
  'public',
  'data',
  'parliamentarians-snapshot.json'
);
const SNAPSHOT_57_PATH = path.join(ROOT, 'public', 'data', 'snapshot-57.json');

const CAMARA_API_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const SENADO_API_BASE = 'https://legis.senado.leg.br/dadosabertos';
const FETCH_CONCURRENCY = 10;
const FETCH_TIMEOUT_MS = 10000;
const FETCH_RETRIES = 2;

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

interface DateInterval {
  startMs: number;
  endMs: number;
}

interface LeaveEvent {
  startMs: number;
  endMs: number;
  reason: string;
}

interface ExerciseYearSummary {
  activeDays: number;
  leaveReason?: string;
}

interface ExercisePeriodsCacheFile {
  updatedAt: string;
  cutoffDate: string;
  camara: Record<string, Record<number, ExerciseYearSummary>>;
  senado: Record<string, Record<number, ExerciseYearSummary>>;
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

function parseDateToUtcDayStart(raw?: string | null): number | null {
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function overlapDays(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const s = Math.max(aStart, bStart);
  const e = Math.min(aEnd, bEnd);
  if (e < s) return 0;
  return Math.round((e - s) / 86_400_000) + 1;
}

function mergeIntervals(intervals: DateInterval[]): DateInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs);
  const out: DateInterval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur.startMs <= last.endMs + 86_400_000) {
      if (cur.endMs > last.endMs) last.endMs = cur.endMs;
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function extractCleanLeaveReason(descricaoStatus?: string | null, situacao?: string | null): string {
  const raw = String(descricaoStatus ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return situacao?.trim() || 'Afastamento / Licença';
  const parts = raw
    .split(/\s+-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    return parts[parts.length - 1];
  }
  if (parts.length === 2) {
    return parts[1];
  }
  return raw;
}

async function fetchJsonWithRetry(url: string): Promise<unknown> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CongressoEmNumeros/2.0',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < FETCH_RETRIES) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

function summarizeByYear(
  activeIntervals: DateInterval[],
  leaveEvents: LeaveEvent[],
  cutoffMs: number
): Record<number, ExerciseYearSummary> {
  const merged = mergeIntervals(activeIntervals);
  const out: Record<number, ExerciseYearSummary> = {};

  for (const year of YEARS) {
    const yearStartMs = Date.UTC(year, 0, 1);
    const yearEndMs = Math.min(Date.UTC(year, 11, 31), cutoffMs);
    let activeDays = 0;
    for (const iv of merged) {
      activeDays += overlapDays(iv.startMs, iv.endMs, yearStartMs, yearEndMs);
    }
    const maxDays = Math.max(0, Math.round((yearEndMs - yearStartMs) / 86_400_000) + 1);
    activeDays = Math.min(maxDays, activeDays);

    let leaveReason: string | undefined;
    const leavesInYear = leaveEvents.filter(
      (lv) => overlapDays(lv.startMs, lv.endMs, yearStartMs, yearEndMs) > 0
    );
    if (leavesInYear.length > 0) {
      // Prioriza o afastamento mais longo no ano
      leavesInYear.sort(
        (a, b) =>
          overlapDays(b.startMs, b.endMs, yearStartMs, yearEndMs) -
          overlapDays(a.startMs, a.endMs, yearStartMs, yearEndMs)
      );
      leaveReason = leavesInYear[0].reason;
    }

    out[year] = {
      activeDays,
      ...(leaveReason ? { leaveReason } : {}),
    };
  }
  return out;
}

function parseCamaraHistory(
  payload: unknown,
  cutoffMs: number
): Record<number, ExerciseYearSummary> | null {
  const dados = (payload as { dados?: Array<{
    idLegislatura?: number;
    dataHora?: string;
    situacao?: string | null;
    descricaoStatus?: string | null;
  }> })?.dados;
  if (!Array.isArray(dados)) return null;

  const legEvents = dados
    .filter((d) => Number(d.idLegislatura) === 57 && d.situacao)
    .map((d) => ({
      ms: parseDateToUtcDayStart(d.dataHora) ?? 0,
      rawTime: String(d.dataHora ?? ''),
      situacao: String(d.situacao ?? '').trim(),
      descricaoStatus: String(d.descricaoStatus ?? '').trim(),
    }))
    .filter((e) => e.ms > 0)
    .sort((a, b) => a.rawTime.localeCompare(b.rawTime));

  if (legEvents.length === 0) return null;

  const activeIntervals: DateInterval[] = [];
  const leaveEvents: LeaveEvent[] = [];
  let openStart: number | null = null;
  let openLeave: { startMs: number; reason: string } | null = null;

  for (const ev of legEvents) {
    const isActive = ev.situacao === 'Exercício';
    if (isActive) {
      if (openLeave) {
        leaveEvents.push({
          startMs: openLeave.startMs,
          endMs: Math.max(openLeave.startMs, ev.ms - 86_400_000),
          reason: openLeave.reason,
        });
        openLeave = null;
      }
      if (openStart === null) {
        openStart = ev.ms;
      }
    } else {
      if (openStart !== null) {
        activeIntervals.push({
          startMs: openStart,
          endMs: Math.max(openStart, ev.ms - 86_400_000),
        });
        openStart = null;
      }
      const cleanReason = extractCleanLeaveReason(ev.descricaoStatus, ev.situacao);
      if (!openLeave) {
        openLeave = { startMs: ev.ms, reason: cleanReason };
      } else {
        openLeave.reason = cleanReason;
      }
    }
  }

  if (openStart !== null && openStart <= cutoffMs) {
    activeIntervals.push({ startMs: openStart, endMs: cutoffMs });
  }
  if (openLeave && openLeave.startMs <= cutoffMs) {
    leaveEvents.push({
      startMs: openLeave.startMs,
      endMs: cutoffMs,
      reason: openLeave.reason,
    });
  }

  return summarizeByYear(activeIntervals, leaveEvents, cutoffMs);
}

function parseSenadoMandatos(
  payload: unknown,
  cutoffMs: number
): Record<number, ExerciseYearSummary> | null {
  const rawMandatos = (
    payload as {
      MandatoParlamentar?: {
        Parlamentar?: {
          Mandatos?: {
            Mandato?:
              | Array<{
                  Exercicios?: {
                    Exercicio?:
                      | Array<{
                          DataInicio?: string;
                          DataFim?: string;
                          DescricaoCausaAfastamento?: string;
                        }>
                      | {
                          DataInicio?: string;
                          DataFim?: string;
                          DescricaoCausaAfastamento?: string;
                        };
                  };
                }>
              | {
                  Exercicios?: {
                    Exercicio?:
                      | Array<{
                          DataInicio?: string;
                          DataFim?: string;
                          DescricaoCausaAfastamento?: string;
                        }>
                      | {
                          DataInicio?: string;
                          DataFim?: string;
                          DescricaoCausaAfastamento?: string;
                        };
                  };
                };
          };
        };
      };
    }
  )?.MandatoParlamentar?.Parlamentar?.Mandatos?.Mandato;

  const mandatos = Array.isArray(rawMandatos)
    ? rawMandatos
    : rawMandatos
      ? [rawMandatos]
      : [];
  if (mandatos.length === 0) return null;

  const activeIntervals: DateInterval[] = [];
  const leaveEvents: LeaveEvent[] = [];

  for (const m of mandatos) {
    const rawEx = m.Exercicios?.Exercicio;
    const exList = Array.isArray(rawEx) ? rawEx : rawEx ? [rawEx] : [];
    for (const ex of exList) {
      const s = parseDateToUtcDayStart(ex.DataInicio);
      if (s === null) continue;
      const e = parseDateToUtcDayStart(ex.DataFim) ?? cutoffMs;
      if (e >= Date.UTC(2023, 0, 1)) {
        activeIntervals.push({ startMs: s, endMs: Math.min(e, cutoffMs) });
        if (ex.DataFim && ex.DescricaoCausaAfastamento) {
          const endMs = parseDateToUtcDayStart(ex.DataFim);
          if (endMs !== null && endMs < cutoffMs) {
            leaveEvents.push({
              startMs: endMs + 86_400_000,
              endMs: cutoffMs,
              reason: String(ex.DescricaoCausaAfastamento).trim(),
            });
          }
        }
      }
    }
  }

  // Ajusta o endMs de cada leaveEvent para o início do próximo exercício, se houver
  const sortedActive = mergeIntervals(activeIntervals);
  const refinedLeaves: LeaveEvent[] = [];
  for (const lv of leaveEvents) {
    const nextActive = sortedActive.find((iv) => iv.startMs > lv.startMs);
    refinedLeaves.push({
      startMs: lv.startMs,
      endMs: nextActive ? Math.max(lv.startMs, nextActive.startMs - 86_400_000) : lv.endMs,
      reason: lv.reason,
    });
  }

  if (sortedActive.length === 0) return null;
  return summarizeByYear(sortedActive, refinedLeaves, cutoffMs);
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await fn(items[idx]);
    }
  });
  await Promise.all(workers);
}

async function loadOrFetchExercisePeriods(
  items: Parliamentarian[],
  cutoffIso: string,
  forceRefresh: boolean
): Promise<ExercisePeriodsCacheFile> {
  const cutoffMs = parseDateToUtcDayStart(cutoffIso) ?? Date.UTC(2026, 11, 29);
  const cutoffDate = new Date(cutoffMs).toISOString().slice(0, 10);

  if (!forceRefresh && fs.existsSync(EXERCISE_CACHE_PATH)) {
    const cached = JSON.parse(
      fs.readFileSync(EXERCISE_CACHE_PATH, 'utf8')
    ) as ExercisePeriodsCacheFile;
    if (
      cached &&
      Object.keys(cached.camara ?? {}).length > 400 &&
      Object.keys(cached.senado ?? {}).length > 60
    ) {
      console.log(
        `Cache de períodos de exercício carregado: ${Object.keys(cached.camara).length} Câmara · ${Object.keys(cached.senado).length} Senado (corte ${cached.cutoffDate})`
      );
      return cached;
    }
  }

  const camTargets = items.filter(
    (p) => !p.id.startsWith('tse2026-') && p.casa === 'camara' && p.officialId
  );
  const senTargets = items.filter(
    (p) => !p.id.startsWith('tse2026-') && p.casa === 'senado' && p.officialId
  );

  const camara: Record<string, Record<number, ExerciseYearSummary>> = {};
  const senado: Record<string, Record<number, ExerciseYearSummary>> = {};
  let camErrors = 0;
  let senErrors = 0;

  console.log(
    `Coletando períodos reais de exercício e afastamento (${camTargets.length} Câmara + ${senTargets.length} Senado)...`
  );

  await runPool(camTargets, FETCH_CONCURRENCY, async (p) => {
    const id = String(p.officialId);
    try {
      const json = await fetchJsonWithRetry(`${CAMARA_API_BASE}/deputados/${id}/historico`);
      const parsed = parseCamaraHistory(json, cutoffMs);
      if (parsed) camara[id] = parsed;
    } catch {
      camErrors++;
    }
  });

  await runPool(senTargets, FETCH_CONCURRENCY, async (p) => {
    const id = String(p.officialId);
    try {
      const json = await fetchJsonWithRetry(`${SENADO_API_BASE}/senador/${id}/mandatos.json`);
      const parsed = parseSenadoMandatos(json, cutoffMs);
      if (parsed) senado[id] = parsed;
    } catch {
      senErrors++;
    }
  });

  const camOk = Object.keys(camara).length;
  const senOk = Object.keys(senado).length;
  console.log(
    `Coleta concluída: Câmara ${camOk}/${camTargets.length} (${camErrors} erros) · Senado ${senOk}/${senTargets.length} (${senErrors} erros)`
  );

  if (camTargets.length > 0 && camErrors / camTargets.length > 0.2) {
    throw new Error(
      `Falha excessiva na API da Câmara (/historico): ${camErrors}/${camTargets.length}`
    );
  }
  if (senTargets.length > 0 && senErrors / senTargets.length > 0.2) {
    throw new Error(
      `Falha excessiva na API do Senado (/mandatos.json): ${senErrors}/${senTargets.length}`
    );
  }

  const out: ExercisePeriodsCacheFile = {
    updatedAt: new Date().toISOString(),
    cutoffDate,
    camara,
    senado,
  };
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(EXERCISE_CACHE_PATH, JSON.stringify(out), 'utf8');
  return out;
}

async function main() {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(`Snapshot não encontrado em ${SNAPSHOT_PATH}`);
  }
  const forceExercise = process.argv.includes('--force-exercise');
  const prevBytes = fs.statSync(SNAPSHOT_PATH).size;
  const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as SnapshotFile;

  const exerciseCache = await loadOrFetchExercisePeriods(
    snap.items,
    snap.updatedAt || snap.meta.syncedAt,
    forceExercise
  );

  const bundles = new Map<number, YearCacheBundle>();
  for (const year of YEARS) {
    const cacheFile = path.join(CACHE_DIR, `year-${year}.json`);
    if (!fs.existsSync(cacheFile)) {
      throw new Error(`Cache anual ausente: ${cacheFile}`);
    }
    bundles.set(year, JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as YearCacheBundle);
  }

  // Guarda valores anteriores de Gleisi Hoffmann para relatório comparativo
  const gleisiBefore = snap.items
    .find((p) => p.nome.toLowerCase().includes('gleisi'))
    ?.yearlyScores?.map((y) => ({ ...y }));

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
    const daysInYear = year % 4 === 0 ? 366 : 365;
    const fullCamKeys = Object.keys(b.camaraActiveMonths).filter((k) => {
      const exDays = exerciseCache.camara[k]?.[year]?.activeDays;
      return exDays !== undefined ? exDays >= 270 : (b.camaraActiveMonths[k]?.length ?? 0) >= 9;
    });
    const fullSenKeys = Object.keys(b.senadoActiveMonths).filter((k) => {
      const exDays = exerciseCache.senado[k]?.[year]?.activeDays;
      return exDays !== undefined ? exDays >= 270 : (b.senadoActiveMonths[k]?.length ?? 0) >= 9;
    });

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

    // Câmara UF medians (anualizados pelos dias reais ativos no ano)
    const camNatSpendVals: number[] = [];
    const camNatTravelVals: number[] = [];
    const camByUf = new Map<string, number[]>();
    const camTravelByUf = new Map<string, number[]>();
    for (const [k, entry] of Object.entries(b.camaraCeap)) {
      const exDays = exerciseCache.camara[k]?.[year]?.activeDays;
      const m = b.camaraActiveMonths[k]?.length ?? 0;
      const effDays = exDays !== undefined ? exDays : Math.round(m * 30.4375);
      if (effDays < 90 || entry.total <= 0) continue;
      const ann = (entry.total / effDays) * daysInYear;
      const annTravel = ((entry.viagens ?? 0) / effDays) * daysInYear;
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
      const exDays = exerciseCache.senado[k]?.[year]?.activeDays;
      const m = b.senadoActiveMonths[k]?.length ?? 0;
      const effDays = exDays !== undefined ? exDays : Math.round(m * 30.4375);
      if (effDays < 90 || entry.total <= 0) continue;
      const ann = (entry.total / effDays) * daysInYear;
      const annTravel = ((entry.viagens ?? 0) / effDays) * daysInYear;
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
  let totalCorrectedLeaveYears = 0;
  let totalPartialProRataYears = 0;
  const affectedMembers = new Set<string>();
  const leaveIneligibleMembers = new Set<string>();

  for (const p of snap.items) {
    if (p.id.startsWith('tse2026-') || !p.officialId) continue;
    processedActive++;
    const k = String(p.officialId);

    const prevYearlyByYear = new Map(
      (p.yearlyScores ?? []).map((ys) => [ys.year, ys])
    );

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
      const daysInYear = year % 4 === 0 ? 366 : 365;
      const role = p.institutionalRole ?? null;
      const isLeader = Boolean(role && role.startsWith('LIDER_'));
      const prevRec = prevYearlyByYear.get(year);

      if (p.casa === 'camara') {
        const ceap = b.camaraCeap[k];
        const monthsList = b.camaraActiveMonths[k] ?? [];
        const activeMonths = monthsList.length;
        const ex = exerciseCache.camara[k]?.[year];
        const activeDays = ex ? ex.activeDays : Math.round(activeMonths * 30.4375);
        const leaveReason = ex?.leaveReason;

        const total = ceap?.total ?? 0;
        // Passamos o gasto bruto real do ano (total): computeUnifiedParliamentarianScores
        // já ajusta a mediana estadual proporcionalmente quando activeDays < 330 (pro-rata).
        const yearSpendRaw = Math.round(total);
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
        if (activeDays >= 90 && !ceap) missingMandatory.push('eficienciaGastos');

        const ys = computeAnnualParliamentarianScore({
          year,
          casa: 'camara',
          integrityFactor: p.integrityFactor,
          situacao: 'Exercício',
          institutionalRole: role,
          activeDays,
          activeMonths,
          leaveReason,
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
          gastoAnual: yearSpendRaw,
          medianaEstado: ufSpendMed,
          percentualAltoRisco: highRiskPct,
          divulgacaoPct: divPct,
          missingMandatoryPillars: missingMandatory,
          benchmarks: camBenchmarks.get(year),
        });

        // Sincroniza resumo compacto em yearlyHistory
        const yh = p.yearlyHistory?.find((h) => h.year === year);
        if (yh) {
          yh.activeDaysInYear = activeDays;
          if (leaveReason) yh.leaveReason = leaveReason;
          else delete yh.leaveReason;
          if (ys.isPartialYear) yh.isPartialYear = true;
          else delete yh.isPartialYear;
        }

        if (prevRec?.eligible && !ys.eligible) {
          totalCorrectedLeaveYears++;
          affectedMembers.add(p.id);
          leaveIneligibleMembers.add(p.id);
        } else if (ys.isPartialYear) {
          totalPartialProRataYears++;
          affectedMembers.add(p.id);
        }

        yearlyScores.push(ys);
        if (ys.eligible && ys.score !== null) {
          camAvgSums[year].push(ys.score);
        }
      } else {
        const ceaps = b.senadoCeaps[k];
        const det = b.senadoDetails[k];
        const monthsList = b.senadoActiveMonths[k] ?? [];
        const activeMonths = monthsList.length;
        const ex = exerciseCache.senado[k]?.[year];
        const activeDays = ex ? ex.activeDays : Math.round(activeMonths * 30.4375);
        const leaveReason = ex?.leaveReason;

        const total = ceaps?.total ?? 0;
        // Passamos o gasto bruto real do ano (total): computeUnifiedParliamentarianScores
        // já ajusta a mediana estadual proporcionalmente quando activeDays < 330 (pro-rata).
        const yearSpendRaw = Math.round(total);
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
        if (activeDays >= 90 && !ceaps) missingMandatory.push('eficienciaGastos');

        const ys = computeAnnualParliamentarianScore({
          year,
          casa: 'senado',
          integrityFactor: p.integrityFactor,
          situacao: 'Exercício',
          institutionalRole: role,
          activeDays,
          activeMonths,
          leaveReason,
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
          gastoAnual: yearSpendRaw,
          medianaEstado: ufSpendMed,
          percentualAltoRisco: highRiskPct,
          divulgacaoPct: divPct,
          benchmarks: senBenchmarks.get(year),
        });

        const yh = p.yearlyHistory?.find((h) => h.year === year);
        if (yh) {
          yh.activeDaysInYear = activeDays;
          if (leaveReason) yh.leaveReason = leaveReason;
          else delete yh.leaveReason;
          if (ys.isPartialYear) yh.isPartialYear = true;
          else delete yh.isPartialYear;
        }

        if (prevRec?.eligible && !ys.eligible) {
          totalCorrectedLeaveYears++;
          affectedMembers.add(p.id);
          leaveIneligibleMembers.add(p.id);
        } else if (ys.isPartialYear) {
          totalPartialProRataYears++;
          affectedMembers.add(p.id);
        }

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

  console.log('=== Notas Anuais Calculadas com Exercício Real (57.ª Legislatura 2023–2026) ===');
  console.log(`Parlamentares ativos processados: ${processedActive}`);
  console.log(
    `Anos corrigidos de elegível -> afastado/inelegível (<90d): ${totalCorrectedLeaveYears} (${leaveIneligibleMembers.size} parlamentares)`
  );
  console.log(
    `Anos com exercício parcial pro-rata (90–299d): ${totalPartialProRataYears} (${affectedMembers.size} parlamentares no total impactados)`
  );
  for (const year of YEARS) {
    console.log(
      `  ${year}: Câmara ${camAvgSums[year].length} eleg. (média ${camAverages[year].toFixed(2)}) | Senado ${senAvgSums[year].length} eleg. (média ${senAverages[year].toFixed(2)})`
    );
  }

  const gleisiAfter = snap.items.find((p) =>
    p.nome.toLowerCase().includes('gleisi')
  );
  if (gleisiAfter?.yearlyScores) {
    console.log('\n=== Comparativo Gleisi Hoffmann ===');
    for (const ys of gleisiAfter.yearlyScores) {
      const prev = gleisiBefore?.find((b) => b.year === ys.year);
      console.log(
        `  ${ys.year}: diasAtivos=${ys.activeDaysInYear} | motivo="${ys.leaveReason ?? '—'}" | antes=${prev ? `${prev.eligible ? prev.score : 'null'}` : '—'} -> depois=${ys.eligible ? `${ys.score}${ys.isPartialYear ? ' (parcial)' : ''}` : `null (${ys.reason})`}`
      );
    }
  }

  console.log(
    `\nTamanho do snapshot: ${prevBytes.toLocaleString('pt-BR')} → ${newBytes.toLocaleString('pt-BR')} bytes (${newBytes >= prevBytes ? '+' : ''}${((newBytes - prevBytes) / 1024).toFixed(1)} KiB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
