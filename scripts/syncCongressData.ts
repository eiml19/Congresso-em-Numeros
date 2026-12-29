import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import {
  MOCK_PARLIAMENTARIANS,
  STATE_CEAP_CEILING,
  STATE_CEAP_MEDIAN_ESTIMATE,
  estimateElectionVotes,
  getPartyBaselineIdeology,
} from '@/data/mockData';
import { findIntegrityRecord } from '@/data/integrityRecords';
import { findOngoingProceedings } from '@/data/ongoingProceedings';
import {
  LEGISLATURE_57_YEARS,
  formatPeriodLabel,
  formatPeriodYearsShort,
  resolveActiveLegislatureState,
} from '@/lib/legislature';
import {
  NameAliasMap,
  lookupInNameMap,
  normalizeName,
  stripCguLdoSuffix,
} from '@/lib/normalizeName';
import {
  calculateAge,
  computeUnifiedParliamentarianScores,
  getInstitutionalRoleLabel,
} from '@/lib/scoring';
import {
  CongressCatalogMeta,
  GenderType,
  HouseType,
  InstitutionalRole,
  MandateTransitionStatus,
  Parliamentarian,
  ParliamentarianRaw,
  PillarKey,
  SpendingCategory,
} from '@/types/parliament';

// ---------- CLI & Legislatura / Regra de Transição de 90 Dias ----------

const transitionState = resolveActiveLegislatureState();
const FORCE_FULL = process.argv.includes('--force-full');
const FORCE_PROMOTE = process.argv.includes('--promote');

const LEG_ARG = process.argv.find((a) => a.startsWith('--legislatura='));
const YEAR_ARG = process.argv.find((a) => a.startsWith('--year='));
const EXPLICIT_YEAR = YEAR_ARG ? Number(YEAR_ARG.split('=')[1]) : null;
const EXPLICIT_LEG = LEG_ARG
  ? Number(LEG_ARG.split('=')[1])
  : process.env.SYNC_LEGISLATURE
    ? Number(process.env.SYNC_LEGISLATURE)
    : null;

const CURRENT_CALENDAR_YEAR = new Date().getUTCFullYear();

const LEGISLATURA: 57 | 58 =
  EXPLICIT_LEG === 58 || (EXPLICIT_YEAR !== null && EXPLICIT_YEAR >= 2027)
    ? 58
    : EXPLICIT_LEG === 57 || (EXPLICIT_YEAR !== null && EXPLICIT_YEAR < 2027)
      ? 57
      : transitionState.backgroundSyncLegislature;

const SYNC_YEARS: number[] = (() => {
  if (EXPLICIT_YEAR !== null && Number.isFinite(EXPLICIT_YEAR)) {
    return [EXPLICIT_YEAR];
  }
  if (LEGISLATURA === 57) {
    return [...LEGISLATURE_57_YEARS];
  }
  const years: number[] = [];
  const endY = Math.max(2027, CURRENT_CALENDAR_YEAR);
  for (let y = 2027; y <= endY; y++) years.push(y);
  return years;
})();

const PERIOD_YEARS = SYNC_YEARS.length;
const PERIOD_YEARS_SHORT =
  SYNC_YEARS.length > 1
    ? `${SYNC_YEARS[0]}–${SYNC_YEARS[SYNC_YEARS.length - 1]}`
    : String(SYNC_YEARS[0]);

const DATA_CACHE_DIR = path.resolve(process.cwd(), 'data/cache');
const SNAPSHOT_DIR = path.resolve(process.cwd(), 'public/data');
const OUTPUT_PATH = path.join(SNAPSHOT_DIR, 'parliamentarians-snapshot.json');
const LEG_SNAPSHOT_PATH = path.join(SNAPSHOT_DIR, `snapshot-${LEGISLATURA}.json`);
const SNAPSHOT_57_PATH = path.join(SNAPSHOT_DIR, 'snapshot-57.json');
const ARCHIVE_57_PATH = path.join(SNAPSHOT_DIR, 'archive/legislatura-57.json');
const TRANSITION_2027_PATH = path.resolve(
  process.cwd(),
  'data/transition2027.json'
);
const ALIASES_PATH = path.resolve(process.cwd(), 'data/nameAliases.json');

const MAX_CONCURRENCY = 5;
const BATCH_DELAY_MS = 140;
const RETRY_BACKOFF_MS = [1000, 2000, 4000, 8000];
const DEFAULT_TIMEOUT_MS = 20000;

const CAMARA_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const CAMARA_BULK_DEPUTADOS =
  'https://dadosabertos.camara.leg.br/arquivos/deputados/json/deputados.json';
const CAMARA_FUNCIONARIOS_URL =
  'https://dadosabertos.camara.leg.br/arquivos/funcionarios/json/funcionarios.json';

const SENADO_BASE = 'https://legis.senado.leg.br/dadosabertos';
const SENADO_HOUSING_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais';
const SENADO_APOSENTADOS_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/aposentados';
const SENADO_APOSENTADOS_IPC_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/aposentados-ipc';
const SENADO_ESCRITORIOS_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/escritorios-apoio';

const CGU_EMENDAS_API_URL =
  'https://api.portaldatransparencia.gov.br/api-de-dados/emendas';
const CGU_EMENDAS_ZIP_URL =
  'https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/emendas-parlamentares/EmendasParlamentares.zip';
const CGU_CACHE_DIR = path.join(os.tmpdir(), 'congresso-em-numeros-cache');
const CGU_CACHE_ZIP_PATH = path.join(CGU_CACHE_DIR, 'EmendasParlamentares.zip');
const CGU_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'CongressoEmNumeros-SSOT-Sync/4.0',
};
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

// ---------- Tipos ----------

interface SenadoHousingInfo {
  auxilioMoradia: boolean;
  imovelFuncional: boolean;
}

interface SenadoEscritorioInfo {
  quantidade: number;
  cidades: string[];
}

interface CguEmendasAgg {
  total: number;
  empenhado: number;
  pago: number;
  pixValor: number;
  pixPct: number;
}

interface CachedCeapAgg {
  total: number;
  highRisk: number;
  divulgacao: number;
  glosaTotal: number;
  glosaQtd: number;
  auxilioMoradia: boolean;
  auxilioMoradiaValor: number;
  byCat: Record<string, number>;
  docCount: number;
  docValidCount: number;
  topSuppliers: Array<{ key: string; val: number; name: string }>;
  aeronavesEmbarcacoes: number;
  locacaoVeiculos: number;
  viagens: number;
  segurancaPrivada: number;
  segurancaConsultoria: number;
}

interface RuntimeCeapAgg {
  total: number;
  highRisk: number;
  divulgacao: number;
  glosaTotal: number;
  glosaQtd: number;
  auxilioMoradia: boolean;
  auxilioMoradiaValor: number;
  byCat: Record<string, number>;
  docCount: number;
  docValidCount: number;
  bySupplier: Record<string, { val: number; name: string }>;
  aeronavesEmbarcacoes: number;
  locacaoVeiculos: number;
  viagens: number;
  segurancaPrivada: number;
  segurancaConsultoria: number;
}

interface CachedSenatorYear {
  votacoes: number;
  abstencoes: number;
  relatorias: number;
  autorias: number;
  failedEndpoints: string[];
}

interface YearCacheData {
  cacheVersion: 1;
  year: number;
  savedAt: string;
  camaraCeap: Record<string, CachedCeapAgg>;
  camaraEventos: Record<string, number>;
  camaraVotos: Record<string, number>;
  camaraAbst: Record<string, number>;
  camaraProps: Record<string, number>;
  camaraOrientacoesByRole: Record<string, number>;
  camaraActiveMonths: Record<string, string[]>;
  senadoCeaps: Record<string, CachedCeapAgg>;
  senadoDetails: Record<string, CachedSenatorYear>;
  senadoActiveMonths: Record<string, string[]>;
}

interface SnapshotFile {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

interface CamaraListDep {
  id: number;
  nome: string;
  siglaPartido: string;
  siglaUf: string;
  urlFoto?: string;
  email?: string;
}

interface CamaraBulkDep {
  uri?: string;
  siglaSexo?: string;
  dataNascimento?: string;
  nomeCivil?: string;
}

interface SenadoListEntry {
  IdentificacaoParlamentar?: {
    CodigoParlamentar: string;
    NomeParlamentar: string;
    NomeCompletoParlamentar?: string;
    SexoParlamentar?: string;
    SiglaPartidoParlamentar?: string;
    UfParlamentar?: string;
    UrlFotoParlamentar?: string;
    EmailParlamentar?: string;
    MembroMesa?: string;
  };
}

interface SenadoLiderancaEntry {
  casa?: string;
  codigoParlamentar?: number;
  nomeParlamentar?: string;
  siglaTipoLideranca?: string;
  descricaoTipoUnidadeLideranca?: string;
}

interface CeapsRow {
  codSenador?: number;
  tipoDespesa?: string;
  valorReembolsado?: number;
  data?: string;
  mes?: number;
  ano?: number;
  cpfCnpj?: string | null;
  fornecedor?: string | null;
  documento?: string | null;
}

// ---------- Aliases & logs ----------

function loadNameAliases(): { aliases: NameAliasMap; raw: Record<string, unknown> } {
  try {
    const raw = JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8')) as Record<
      string,
      unknown
    >;
    return { aliases: (raw.aliases as NameAliasMap) ?? {}, raw };
  } catch {
    return { aliases: {}, raw: {} };
  }
}

const nameAliases = loadNameAliases();

type MatchSource = 'housing' | 'emendas';
const matchLog: Record<
  MatchSource,
  {
    consumed: Set<string>;
    unmatched: { casa: string; nome: string; nomeCivil?: string }[];
    methods: Record<string, number>;
  }
> = {
  housing: { consumed: new Set(), unmatched: [], methods: {} },
  emendas: { consumed: new Set(), unmatched: [], methods: {} },
};

const sourceChecks: { fonte: string; ok: boolean; detalhe: string }[] = [];
const yearStats: Record<string, Record<string, number>> = {};

function bumpYear(label: string, value: unknown) {
  const y = String(value ?? '').slice(0, 4);
  if (!/^\d{4}$/.test(y)) return;
  const bucket = (yearStats[label] ??= {});
  bucket[y] = (bucket[y] ?? 0) + 1;
}

// ---------- Helpers ----------

function parsePtBrNumber(raw?: string | number | null): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? '')
    .trim()
    .replace(/\./g, '')
    .replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function splitSemicolonCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ';' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function extractZip(zipPath: string, destDir: string) {
  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'pipe' }
    );
  } else {
    execFileSync('unzip', ['-o', zipPath, '-d', destDir], { stdio: 'pipe' });
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  options?: { timeoutMs?: number; maxAttempts?: number; label?: string }
): Promise<Response> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = options?.maxAttempts ?? 4;
  const label = options?.label ?? url;

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return res;

      const statusErr = new Error(`HTTP ${res.status} em ${label}`);
      if (!RETRYABLE_STATUS.has(res.status) || attempt === maxAttempts - 1) {
        throw statusErr;
      }
      const waitMs = RETRY_BACKOFF_MS[attempt] ?? 8000;
      console.warn(
        `   [retry ${attempt + 1}/${maxAttempts}] HTTP ${res.status} em ${label} — aguardando ${waitMs}ms...`
      );
      await sleep(waitMs);
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts - 1) throw err;
      const waitMs = RETRY_BACKOFF_MS[attempt] ?? 8000;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `   [retry ${attempt + 1}/${maxAttempts}] Erro em ${label} (${msg}) — aguardando ${waitMs}ms...`
      );
      await sleep(waitMs);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`Falha ao buscar ${label}`);
}

async function fetchJsonWithRetry<T>(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  label?: string
): Promise<T> {
  const res = await fetchWithRetry(url, { timeoutMs, maxAttempts: 4, label });
  return (await res.json()) as T;
}

async function runWithConcurrency<T, R>(
  items: T[],
  maxConcurrency: number,
  delayMs: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += maxConcurrency) {
    const batch = items.slice(i, i + maxConcurrency);
    const batchResults = await Promise.all(batch.map(worker));
    results.push(...batchResults);
    if (delayMs > 0 && i + maxConcurrency < items.length) {
      await sleep(delayMs);
    }
  }
  return results;
}

function stableHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 1000003;
  }
  return hash;
}

function toHttpsUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/^http:\/\//i, 'https://');
}

function isHighRiskExpenseType(tipo: string, casa: HouseType): boolean {
  const norm = String(tipo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (
    norm.includes('ALUGUEL DE IMOVEIS') ||
    norm.includes('ESCRITORIO POLITICO') ||
    norm.includes('LOCACAO DE SOFTWARE') ||
    norm.includes('MATERIAL DE CONSUMO')
  ) {
    return false;
  }

  if (
    norm.includes('DIVULGACAO') ||
    norm.includes('CONSULTORIA') ||
    norm.includes('PESQUISA') ||
    norm.includes('FRETAMENTO') ||
    norm.includes('AERONAVE') ||
    norm.includes('EMBARCACAO') ||
    norm.includes('LOCACAO OU FRETAMENTO DE VEICULOS')
  ) {
    return true;
  }

  if (casa === 'camara' && norm.includes('COMBUSTIVE')) {
    return true;
  }

  return false;
}

function formatCategoryLabel(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\.$/, '');
  if (!cleaned) return 'Outras despesas';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function buildCategories(
  byCategory: Record<string, number>,
  casa: HouseType
): SpendingCategory[] {
  return Object.entries(byCategory)
    .filter(([, val]) => val > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([categoria, valor]) => ({
      categoria: formatCategoryLabel(categoria),
      valor: Math.round(valor),
      altoRisco: isHighRiskExpenseType(categoria, casa),
    }));
}

function computeMedian(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

function classifyLeadershipRole(desc?: string): InstitutionalRole {
  const norm = String(desc || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (norm.includes('lideranca do governo')) return 'LIDER_GOVERNO';
  if (norm.includes('lideranca da oposicao')) return 'LIDER_OPOSICAO';
  if (norm.includes('lideranca da maioria')) return 'LIDER_MAIORIA';
  if (norm.includes('lideranca da minoria')) return 'LIDER_MINORIA';
  return null;
}

function recordActiveMonth(
  map: Map<number, Set<string>>,
  id: number,
  dateStr: string | null | undefined,
  expectedYear: number
) {
  if (!dateStr) return;
  const m = String(dateStr).match(/^(\d{4})-(\d{2})/);
  if (!m) return;
  if (Number(m[1]) !== expectedYear) return;
  let set = map.get(id);
  if (!set) {
    set = new Set<string>();
    map.set(id, set);
  }
  set.add(`${m[1]}-${m[2]}`);
}

function emptyRuntimeCeap(): RuntimeCeapAgg {
  return {
    total: 0,
    highRisk: 0,
    divulgacao: 0,
    glosaTotal: 0,
    glosaQtd: 0,
    auxilioMoradia: false,
    auxilioMoradiaValor: 0,
    byCat: {},
    docCount: 0,
    docValidCount: 0,
    bySupplier: {},
    aeronavesEmbarcacoes: 0,
    locacaoVeiculos: 0,
    viagens: 0,
    segurancaPrivada: 0,
    segurancaConsultoria: 0,
  };
}

function toCachedCeap(agg: RuntimeCeapAgg): CachedCeapAgg {
  const topSuppliers = Object.entries(agg.bySupplier)
    .map(([key, v]) => ({ key, val: Math.round(v.val), name: v.name }))
    .sort((a, b) => b.val - a.val)
    .slice(0, 6);
  const byCatRounded: Record<string, number> = {};
  for (const [k, v] of Object.entries(agg.byCat)) {
    byCatRounded[k] = Math.round(v);
  }
  return {
    total: Math.round(agg.total),
    highRisk: Math.round(agg.highRisk),
    divulgacao: Math.round(agg.divulgacao),
    glosaTotal: Math.round(agg.glosaTotal * 100) / 100,
    glosaQtd: agg.glosaQtd,
    auxilioMoradia: agg.auxilioMoradia,
    auxilioMoradiaValor: Math.round(agg.auxilioMoradiaValor),
    byCat: byCatRounded,
    docCount: agg.docCount,
    docValidCount: agg.docValidCount,
    topSuppliers,
    aeronavesEmbarcacoes: Math.round(agg.aeronavesEmbarcacoes),
    locacaoVeiculos: Math.round(agg.locacaoVeiculos),
    viagens: Math.round(agg.viagens),
    segurancaPrivada: Math.round(agg.segurancaPrivada),
    segurancaConsultoria: Math.round(agg.segurancaConsultoria),
  };
}

function mergeCachedCeap(target: RuntimeCeapAgg, src: CachedCeapAgg) {
  target.total += src.total;
  target.highRisk += src.highRisk;
  target.divulgacao += src.divulgacao;
  target.glosaTotal += src.glosaTotal;
  target.glosaQtd += src.glosaQtd;
  target.auxilioMoradia = target.auxilioMoradia || src.auxilioMoradia;
  target.auxilioMoradiaValor += src.auxilioMoradiaValor;
  for (const [k, v] of Object.entries(src.byCat)) {
    target.byCat[k] = (target.byCat[k] ?? 0) + v;
  }
  target.docCount += src.docCount;
  target.docValidCount += src.docValidCount;
  for (const sup of src.topSuppliers) {
    const prev = target.bySupplier[sup.key] ?? { val: 0, name: sup.name };
    prev.val += sup.val;
    target.bySupplier[sup.key] = prev;
  }
  target.aeronavesEmbarcacoes += src.aeronavesEmbarcacoes;
  target.locacaoVeiculos += src.locacaoVeiculos;
  target.viagens += src.viagens;
  target.segurancaPrivada += src.segurancaPrivada;
  target.segurancaConsultoria += src.segurancaConsultoria;
}

function getTopSupplierStats(
  bySupplier: Record<string, { val: number; name: string }>,
  total: number
): { topSupplierPct: number | undefined; topSupplierName: string | undefined } {
  if (total <= 0) return { topSupplierPct: undefined, topSupplierName: undefined };
  let topVal = 0;
  let topName: string | undefined;
  for (const entry of Object.values(bySupplier)) {
    if (entry.val > topVal) {
      topVal = entry.val;
      topName = entry.name;
    }
  }
  if (topVal <= 0) return { topSupplierPct: undefined, topSupplierName: undefined };
  return {
    topSupplierPct: Math.round((topVal / total) * 1000) / 10,
    topSupplierName: topName,
  };
}

function applyIntegrityRecord(
  raw: ParliamentarianRaw,
  nomeCivil?: string
): ParliamentarianRaw {
  const record = findIntegrityRecord(
    raw.casa,
    raw.officialId,
    nomeCivil ?? raw.officialDetails?.nomeCivil,
    raw.nome,
    raw.uf
  );
  const procs = findOngoingProceedings(
    raw.casa,
    raw.officialId,
    nomeCivil ?? raw.officialDetails?.nomeCivil,
    raw.nome,
    raw.uf
  );
  return {
    ...raw,
    ...(record
      ? {
          integrityFactor: record.factor,
          integritySummary: record.resumo,
          integrityTribunal: record.tribunal,
          integrityProcess: record.processo,
          integritySource: record.fonte,
        }
      : {}),
    ...(procs.length > 0 ? { ongoingProceedings: procs } : {}),
  };
}

function lookupByNames<T>(
  map: Map<string, T>,
  source: MatchSource,
  casa: string,
  nome: string,
  nomeCivil?: string
): T | null {
  const log = matchLog[source];
  const m = lookupInNameMap(map, [nome, nomeCivil], nameAliases.aliases);
  if (m) {
    log.consumed.add(m.key);
    log.methods[m.method] = (log.methods[m.method] ?? 0) + 1;
    return m.value;
  }
  log.unmatched.push({ casa, nome, nomeCivil });
  return null;
}

// ---------- Coleta Anual (com Cache Incremental) ----------

async function downloadAndUnzipCamaraCeap(
  year: number
): Promise<Record<string, unknown>[]> {
  const url = `https://www.camara.leg.br/cotas/Ano-${year}.json.zip`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `ceap-${year}-`));
  const zipPath = path.join(tmpDir, `Ano-${year}.json.zip`);
  try {
    const res = await fetchWithRetry(url, {
      timeoutMs: 90000,
      maxAttempts: 4,
      label: `CEAP-${year}.zip`,
    });
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(zipPath, buf);
    extractZip(zipPath, tmpDir);

    const jsonFile = fs
      .readdirSync(tmpDir)
      .find((f) => f.toLowerCase().endsWith('.json'));
    if (!jsonFile) throw new Error(`JSON não encontrado dentro de CEAP-${year}.zip`);

    const rawText = fs.readFileSync(path.join(tmpDir, jsonFile), 'utf8');
    const parsed = JSON.parse(rawText) as
      | Record<string, unknown>[]
      | { dados?: Record<string, unknown>[] };
    return Array.isArray(parsed) ? parsed : parsed.dados ?? [];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function fetchSenatorYearBundle(
  cod: number,
  year: number
): Promise<{ cod: number; data: CachedSenatorYear; voteDates: string[] }> {
  const [vot, rel, aut] = await Promise.allSettled([
    fetchJsonWithRetry<{
      VotacaoParlamentar?: {
        Parlamentar?: {
          Votacoes?: {
            Votacao?:
              | {
                  SiglaDescricaoVoto?: string;
                  SessaoPlenaria?: { DataSessao?: string };
                }
              | {
                  SiglaDescricaoVoto?: string;
                  SessaoPlenaria?: { DataSessao?: string };
                }[];
          };
        };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}/votacoes.json?ano=${year}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/votacoes/${year}`
    ),
    fetchJsonWithRetry<{
      MateriasRelatoriaParlamentar?: {
        Parlamentar?: { Relatorias?: { Relatoria?: unknown } };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}/relatorias.json?ano=${year}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/relatorias/${year}`
    ),
    fetchJsonWithRetry<{
      MateriasAutoriaParlamentar?: {
        Parlamentar?: { Autorias?: { Autoria?: unknown } };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}/autorias.json?ano=${year}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/autorias/${year}`
    ),
  ]);

  const failedEndpoints: string[] = [];
  let votacoes = 0;
  let abstencoes = 0;
  const voteDates: string[] = [];
  if (vot.status === 'fulfilled') {
    const rawV = vot.value.VotacaoParlamentar?.Parlamentar?.Votacoes?.Votacao;
    const arr = Array.isArray(rawV) ? rawV : rawV ? [rawV] : [];
    votacoes = arr.length;
    for (const v of arr) {
      if (String(v.SiglaDescricaoVoto ?? '').toUpperCase().includes('ABST')) {
        abstencoes += 1;
      }
      if (v.SessaoPlenaria?.DataSessao) {
        voteDates.push(v.SessaoPlenaria.DataSessao);
      }
    }
  } else {
    failedEndpoints.push('votacoes');
  }

  let relatorias = 0;
  if (rel.status === 'fulfilled') {
    const rawR =
      rel.value.MateriasRelatoriaParlamentar?.Parlamentar?.Relatorias?.Relatoria;
    relatorias = Array.isArray(rawR) ? rawR.length : rawR ? 1 : 0;
  } else {
    failedEndpoints.push('relatorias');
  }

  let autorias = 0;
  if (aut.status === 'fulfilled') {
    const rawA =
      aut.value.MateriasAutoriaParlamentar?.Parlamentar?.Autorias?.Autoria;
    autorias = Array.isArray(rawA) ? rawA.length : rawA ? 1 : 0;
  } else {
    failedEndpoints.push('autorias');
  }

  return {
    cod,
    data: { votacoes, abstencoes, relatorias, autorias, failedEndpoints },
    voteDates,
  };
}

async function fetchOrLoadYearData(
  year: number,
  activeDepIds: Set<number>,
  depIdByName: Map<string, number>,
  senIds: number[]
): Promise<{ data: YearCacheData; fromCache: boolean }> {
  const cachePath = path.join(DATA_CACHE_DIR, `year-${year}.json`);
  const isClosedYear = year < CURRENT_CALENDAR_YEAR;

  if (!FORCE_FULL && isClosedYear && fs.existsSync(cachePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8')) as YearCacheData;
      if (parsed.cacheVersion === 1 && parsed.year === year) {
        console.log(
          `   [CACHE HIT] Ano ${year} carregado de data/cache/year-${year}.json (salvo em ${parsed.savedAt})`
        );
        return { data: parsed, fromCache: true };
      }
    } catch {
      console.warn(`   [AVISO] Cache year-${year}.json inválido; recoletando...`);
    }
  }

  console.log(
    `\n   [SYNC ANO ${year}] Baixando fontes oficiais (${isClosedYear ? 'ano encerrado' : 'ano corrente'})...`
  );

  const eventosUrl = `https://dadosabertos.camara.leg.br/arquivos/eventosPresencaDeputados/json/eventosPresencaDeputados-${year}.json`;
  const votacoesUrl = `https://dadosabertos.camara.leg.br/arquivos/votacoesVotos/json/votacoesVotos-${year}.json`;
  const orientacoesUrl = `https://dadosabertos.camara.leg.br/arquivos/votacoesOrientacoes/json/votacoesOrientacoes-${year}.json`;
  const autoresUrl = `https://dadosabertos.camara.leg.br/arquivos/proposicoesAutores/json/proposicoesAutores-${year}.json`;
  const senCeapsUrl = `https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps/${year}`;

  const [ceapRes, evRes, votRes, oriRes, autRes, senCeapsRes] =
    await Promise.allSettled([
      downloadAndUnzipCamaraCeap(year),
      fetchJsonWithRetry<{ dados?: { idDeputado?: number; dataHoraInicio?: string }[] }>(
        eventosUrl,
        60000,
        `camara/eventos-${year}`
      ),
      fetchJsonWithRetry<{
        dados?: {
          dataHoraVoto?: string;
          voto?: string;
          deputado_?: { id?: string | number };
        }[];
      }>(votacoesUrl, 90000, `camara/votacoes-${year}`),
      fetchJsonWithRetry<{ dados?: { siglaBancada?: string }[] }>(
        orientacoesUrl,
        60000,
        `camara/orientacoes-${year}`
      ),
      fetchJsonWithRetry<{ dados?: { idDeputadoAutor?: number }[] }>(
        autoresUrl,
        90000,
        `camara/autores-${year}`
      ),
      fetchJsonWithRetry<CeapsRow[]>(senCeapsUrl, 60000, `senado/ceaps/${year}`),
    ]);

  const camCeapMap = new Map<number, RuntimeCeapAgg>();
  const camActiveMonths = new Map<number, Set<string>>();
  if (ceapRes.status === 'fulfilled') {
    for (const row of ceapRes.value) {
      bumpYear(`CEAP Câmara ${year}`, row.ano ?? row.numAno ?? row.dataEmissao);
      let depId = Number(row.ideCadastro ?? row.idDeputado ?? 0);
      if (!activeDepIds.has(depId)) {
        depId =
          depIdByName.get(normalizeName(String(row.nomeParlamentar ?? ''))) ?? 0;
      }
      if (!depId || !activeDepIds.has(depId)) continue;

      recordActiveMonth(
        camActiveMonths,
        depId,
        String(row.dataEmissao ?? row.datEmissao ?? ''),
        year
      );

      const vDoc = Number(String(row.valorDocumento ?? 0).replace(',', '.'));
      const vGlosa = Number(String(row.valorGlosa ?? 0).replace(',', '.'));
      const vLiq = Number(
        String(row.valorLiquido ?? row.vlrLiquido ?? 0).replace(',', '.')
      );
      const glosaVal = Number.isFinite(vGlosa) && vGlosa > 0 ? vGlosa : 0;
      const val =
        Number.isFinite(vDoc) && vDoc > 0
          ? Math.max(0, vDoc - glosaVal)
          : Number.isFinite(vLiq) && vLiq > 0
            ? vLiq
            : 0;
      if (!Number.isFinite(val) || val <= 0) continue;

      const tipo = String(row.descricao ?? row.tipoDespesa ?? 'Outras despesas');
      const normTipo = tipo
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();

      const agg = camCeapMap.get(depId) ?? emptyRuntimeCeap();
      agg.total += val;
      agg.byCat[tipo] = (agg.byCat[tipo] ?? 0) + val;
      if (isHighRiskExpenseType(tipo, 'camara')) agg.highRisk += val;
      if (normTipo.includes('DIVULGACAO')) agg.divulgacao += val;
      if (glosaVal > 0) {
        agg.glosaTotal += glosaVal;
        agg.glosaQtd += 1;
      }
      if (
        normTipo.includes('AUXILIO-MORADIA') ||
        normTipo.includes('AUXILIO MORADIA')
      ) {
        agg.auxilioMoradia = true;
        agg.auxilioMoradiaValor += val;
      }
      if (normTipo.includes('AERONAVE') || normTipo.includes('EMBARCACA')) {
        agg.aeronavesEmbarcacoes += val;
      }
      if (
        normTipo.includes('LOCACAO OU FRETAMENTO DE VEICULOS') ||
        normTipo.includes('VEICULOS AUTOMOTORES')
      ) {
        agg.locacaoVeiculos += val;
      }
      if (normTipo.includes('PASSAGEM') || normTipo.includes('HOSPEDAGEM')) {
        agg.viagens += val;
      }
      if (normTipo.includes('SEGURANCA')) agg.segurancaPrivada += val;
      if (normTipo.includes('SEGURANCA') || normTipo.includes('CONSULTORIA')) {
        agg.segurancaConsultoria += val;
      }

      const rawCnpj = String(
        row.cnpjCPF ?? row.txtCNPJCPF ?? row.cnpjCpfFornecedor ?? ''
      ).trim();
      const rawDoc = String(
        row.urlDocumento ?? row.numero ?? row.numDocumento ?? ''
      ).trim();
      agg.docCount += 1;
      if (rawCnpj.length > 0 || rawDoc.length > 0) agg.docValidCount += 1;

      const rawSupplierName = String(
        row.fornecedor ?? row.txtFornecedor ?? ''
      ).trim();
      const supplierKey =
        rawCnpj.replace(/\D/g, '') || normalizeName(rawSupplierName);
      if (supplierKey) {
        const prev = agg.bySupplier[supplierKey] ?? {
          val: 0,
          name: rawSupplierName || rawCnpj || supplierKey,
        };
        prev.val += val;
        agg.bySupplier[supplierKey] = prev;
      }
      camCeapMap.set(depId, agg);
    }
    console.log(`     Câmara CEAP ${year}: ${ceapRes.value.length} notas`);
  } else {
    console.warn(`   [AVISO] Câmara CEAP ${year} indisponível: ${ceapRes.reason}`);
  }

  const camaraEventos: Record<string, number> = {};
  if (evRes.status === 'fulfilled') {
    for (const ev of evRes.value.dados ?? []) {
      const depId = Number(ev.idDeputado ?? 0);
      if (!depId || !activeDepIds.has(depId)) continue;
      camaraEventos[depId] = (camaraEventos[depId] ?? 0) + 1;
      recordActiveMonth(camActiveMonths, depId, ev.dataHoraInicio, year);
    }
  } else {
    console.warn(`   [AVISO] Câmara eventos ${year} indisponível: ${evRes.reason}`);
  }

  const camaraVotos: Record<string, number> = {};
  const camaraAbst: Record<string, number> = {};
  if (votRes.status === 'fulfilled') {
    for (const v of votRes.value.dados ?? []) {
      const depId = Number(v.deputado_?.id ?? 0);
      if (!depId || !activeDepIds.has(depId)) continue;
      camaraVotos[depId] = (camaraVotos[depId] ?? 0) + 1;
      if (String(v.voto ?? '').toLowerCase().includes('absten')) {
        camaraAbst[depId] = (camaraAbst[depId] ?? 0) + 1;
      }
      recordActiveMonth(camActiveMonths, depId, v.dataHoraVoto, year);
    }
  } else {
    console.warn(`   [AVISO] Câmara votações ${year} indisponível: ${votRes.reason}`);
  }

  const camaraOrientacoesByRole: Record<string, number> = {
    LIDER_GOVERNO: 0,
    LIDER_OPOSICAO: 0,
    LIDER_MAIORIA: 0,
    LIDER_MINORIA: 0,
  };
  if (oriRes.status === 'fulfilled') {
    for (const o of oriRes.value.dados ?? []) {
      const norm = String(o.siglaBancada ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (norm === 'governo') camaraOrientacoesByRole.LIDER_GOVERNO += 1;
      else if (norm === 'oposicao') camaraOrientacoesByRole.LIDER_OPOSICAO += 1;
      else if (norm === 'maioria') camaraOrientacoesByRole.LIDER_MAIORIA += 1;
      else if (norm === 'minoria') camaraOrientacoesByRole.LIDER_MINORIA += 1;
    }
  }

  const camaraProps: Record<string, number> = {};
  if (autRes.status === 'fulfilled') {
    for (const a of autRes.value.dados ?? []) {
      const depId = Number(a.idDeputadoAutor ?? 0);
      if (!depId || !activeDepIds.has(depId)) continue;
      camaraProps[depId] = (camaraProps[depId] ?? 0) + 1;
    }
  } else {
    console.warn(`   [AVISO] Câmara autorias ${year} indisponível: ${autRes.reason}`);
  }

  const senCeapsMap = new Map<number, RuntimeCeapAgg>();
  const senActiveMonths = new Map<number, Set<string>>();
  if (senCeapsRes.status === 'fulfilled' && Array.isArray(senCeapsRes.value)) {
    for (const row of senCeapsRes.value) {
      bumpYear(`CEAPS Senado ${year}`, row.ano ?? row.data);
      const cod = Number(row.codSenador);
      const val = Number(row.valorReembolsado ?? 0);
      if (!Number.isFinite(cod) || !Number.isFinite(val) || val <= 0) continue;

      if (row.data) {
        recordActiveMonth(senActiveMonths, cod, row.data, year);
      } else if (row.mes && row.mes >= 1 && row.mes <= 12) {
        recordActiveMonth(
          senActiveMonths,
          cod,
          `${year}-${String(row.mes).padStart(2, '0')}-15`,
          year
        );
      }

      const tipo = row.tipoDespesa ?? 'Outras despesas';
      const normTipo = tipo
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
      const agg = senCeapsMap.get(cod) ?? emptyRuntimeCeap();
      agg.total += val;
      agg.byCat[tipo] = (agg.byCat[tipo] ?? 0) + val;
      if (isHighRiskExpenseType(tipo, 'senado')) agg.highRisk += val;
      if (normTipo.includes('DIVULGACAO')) agg.divulgacao += val;
      if (normTipo.includes('AERONAVE') || normTipo.includes('EMBARCACA')) {
        agg.aeronavesEmbarcacoes += val;
      }
      if (normTipo.includes('LOCOMOCAO')) agg.locacaoVeiculos += val;
      if (normTipo.includes('PASSAGENS')) agg.viagens += val;
      if (normTipo.includes('SEGURANCA')) agg.segurancaPrivada += val;
      if (normTipo.includes('SEGURANCA') || normTipo.includes('CONSULTORIA')) {
        agg.segurancaConsultoria += val;
      }

      const rawCnpj = String(row.cpfCnpj ?? '').trim();
      const rawDoc = String(row.documento ?? '').trim();
      agg.docCount += 1;
      if (rawCnpj.length > 0 || rawDoc.length > 0) agg.docValidCount += 1;

      const rawSupplierName = String(row.fornecedor ?? '').trim();
      const supplierKey =
        rawCnpj.replace(/\D/g, '') || normalizeName(rawSupplierName);
      if (supplierKey) {
        const prev = agg.bySupplier[supplierKey] ?? {
          val: 0,
          name: rawSupplierName || rawCnpj || supplierKey,
        };
        prev.val += val;
        agg.bySupplier[supplierKey] = prev;
      }
      senCeapsMap.set(cod, agg);
    }
    console.log(`     Senado CEAPS ${year}: ${senCeapsRes.value.length} notas`);
  } else if (senCeapsRes.status === 'rejected') {
    console.warn(`   [AVISO] Senado CEAPS ${year} indisponível: ${senCeapsRes.reason}`);
  }

  console.log(
    `     Senado legislativo ${year}: buscando votações/relatorias/autorias de ${senIds.length} senadores...`
  );
  const senFirstPass = await runWithConcurrency(
    senIds,
    MAX_CONCURRENCY,
    BATCH_DELAY_MS,
    (cod) => fetchSenatorYearBundle(cod, year)
  );
  const senDetailsMap = new Map<number, CachedSenatorYear>(
    senFirstPass.map((r) => [r.cod, r.data])
  );
  for (const r of senFirstPass) {
    for (const dt of r.voteDates) {
      recordActiveMonth(senActiveMonths, r.cod, dt, year);
    }
  }
  const senFailed = senFirstPass
    .filter((r) => r.data.failedEndpoints.length > 0)
    .map((r) => r.cod);
  if (senFailed.length > 0) {
    console.log(`     2ª passada Senado ${year} para ${senFailed.length} senador(es)...`);
    const senSecondPass = await runWithConcurrency(
      senFailed,
      2,
      350,
      (cod) => fetchSenatorYearBundle(cod, year)
    );
    for (const r of senSecondPass) {
      const prev = senDetailsMap.get(r.cod);
      senDetailsMap.set(r.cod, {
        votacoes: r.data.failedEndpoints.includes('votacoes')
          ? prev?.votacoes ?? 0
          : r.data.votacoes,
        abstencoes: r.data.failedEndpoints.includes('votacoes')
          ? prev?.abstencoes ?? 0
          : r.data.abstencoes,
        relatorias: r.data.failedEndpoints.includes('relatorias')
          ? prev?.relatorias ?? 0
          : r.data.relatorias,
        autorias: r.data.failedEndpoints.includes('autorias')
          ? prev?.autorias ?? 0
          : r.data.autorias,
        failedEndpoints: r.data.failedEndpoints,
      });
      for (const dt of r.voteDates) {
        recordActiveMonth(senActiveMonths, r.cod, dt, year);
      }
    }
  }

  const camaraCeapObj: Record<string, CachedCeapAgg> = {};
  for (const [id, agg] of camCeapMap.entries()) {
    camaraCeapObj[id] = toCachedCeap(agg);
  }
  const senadoCeapsObj: Record<string, CachedCeapAgg> = {};
  for (const [cod, agg] of senCeapsMap.entries()) {
    senadoCeapsObj[cod] = toCachedCeap(agg);
  }
  const camActiveObj: Record<string, string[]> = {};
  for (const [id, set] of camActiveMonths.entries()) {
    camActiveObj[id] = Array.from(set).sort();
  }
  const senActiveObj: Record<string, string[]> = {};
  for (const [cod, set] of senActiveMonths.entries()) {
    senActiveObj[cod] = Array.from(set).sort();
  }
  const senDetailsObj: Record<string, CachedSenatorYear> = {};
  for (const [cod, det] of senDetailsMap.entries()) {
    senDetailsObj[cod] = det;
  }

  const cacheData: YearCacheData = {
    cacheVersion: 1,
    year,
    savedAt: new Date().toISOString(),
    camaraCeap: camaraCeapObj,
    camaraEventos,
    camaraVotos,
    camaraAbst,
    camaraProps,
    camaraOrientacoesByRole,
    camaraActiveMonths: camActiveObj,
    senadoCeaps: senadoCeapsObj,
    senadoDetails: senDetailsObj,
    senadoActiveMonths: senActiveObj,
  };

  fs.mkdirSync(DATA_CACHE_DIR, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cacheData), 'utf8');
  const kb = Math.round(fs.statSync(cachePath).size / 1024);
  console.log(`   [CACHE SAVED] data/cache/year-${year}.json (${kb} KB)`);

  return { data: cacheData, fromCache: false };
}

// ---------- APIs Complementares (Auxílio-Moradia, Aposentados, Escritórios, CGU) ----------

async function fetchSenadoAposentadosMap(): Promise<{
  available: boolean;
  map: Map<string, string>;
}> {
  const map = new Map<string, string>();
  let anyOk = false;
  for (const [label, url] of [
    ['senado/aposentados', SENADO_APOSENTADOS_URL],
    ['senado/aposentados-ipc', SENADO_APOSENTADOS_IPC_URL],
  ] as const) {
    try {
      const httpRes = await fetchWithRetry(url, {
        timeoutMs: 20000,
        maxAttempts: 3,
        label,
      });
      const text = await httpRes.text();
      if (text.trimStart().startsWith('<')) continue;
      const parsed = JSON.parse(text) as
        | Array<{ nome?: string; tipo?: string }>
        | { data?: Array<{ nome?: string; tipo?: string }> };
      const rows = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.data)
          ? parsed.data
          : [];
      anyOk = true;
      for (const row of rows) {
        const key = normalizeName(row.nome ?? '');
        if (key && !map.has(key)) map.set(key, (row.tipo ?? 'IPC/PSSC').trim());
      }
    } catch (err) {
      console.warn(
        `[AVISO] ${label} indisponível: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
  sourceChecks.push({
    fonte: 'Senado Aposentadoria Especial / IPC (API Adm.)',
    ok: anyOk,
    detalhe: anyOk
      ? `${map.size} registros oficiais de aposentados/IPC cruzados`
      : 'indisponível nesta execução',
  });
  return { available: anyOk, map };
}

async function fetchSenadoEscritoriosMap(): Promise<{
  available: boolean;
  map: Map<string, SenadoEscritorioInfo>;
}> {
  const map = new Map<string, SenadoEscritorioInfo>();
  try {
    const httpRes = await fetchWithRetry(SENADO_ESCRITORIOS_URL, {
      timeoutMs: 20000,
      maxAttempts: 3,
      label: 'senado/escritorios-apoio',
    });
    const text = await httpRes.text();
    if (text.trimStart().startsWith('<')) throw new Error('resposta HTML inesperada');
    const parsed = JSON.parse(text) as {
      data?: Array<{
        parlamentar?: { nome?: string };
        setor?: { endereco?: string };
      }>;
    };
    const rows = Array.isArray(parsed?.data) ? parsed.data : [];
    for (const row of rows) {
      const key = normalizeName(row.parlamentar?.nome ?? '');
      if (!key) continue;
      const cur = map.get(key) ?? { quantidade: 0, cidades: [] };
      cur.quantidade += 1;
      const addr = (row.setor?.endereco ?? '').replace(/\.$/, '').trim();
      if (addr && !cur.cidades.includes(addr)) cur.cidades.push(addr);
      map.set(key, cur);
    }
    sourceChecks.push({
      fonte: 'Senado Escritórios de Apoio (API Adm.)',
      ok: rows.length > 0,
      detalhe: `HTTP ${httpRes.status} · ${rows.length} escritórios oficiais publicados`,
    });
    return { available: rows.length > 0, map };
  } catch (err) {
    console.warn(
      `[AVISO] senado/escritorios-apoio indisponível: ${err instanceof Error ? err.message : String(err)}`
    );
    return { available: false, map };
  }
}

async function checkCamaraFuncionariosOpenData(): Promise<boolean> {
  try {
    const res = await fetch(CAMARA_FUNCIONARIOS_URL, {
      method: 'HEAD',
      signal: AbortSignal.timeout(12000),
    });
    const ok = res.ok;
    sourceChecks.push({
      fonte: 'Câmara Quadro de Pessoal / Gabinetes (Dados Abertos)',
      ok,
      detalhe: ok
        ? `HTTP ${res.status} · arquivo oficial funcionarios.json ativo`
        : `HTTP ${res.status}`,
    });
    return ok;
  } catch {
    return false;
  }
}

async function fetchSenadoHousingMap(): Promise<{
  available: boolean;
  map: Map<string, SenadoHousingInfo>;
}> {
  const map = new Map<string, SenadoHousingInfo>();
  try {
    const httpRes = await fetchWithRetry(SENADO_HOUSING_URL, {
      timeoutMs: 25000,
      maxAttempts: 4,
      label: 'senado/auxilio-moradia-imoveis-funcionais',
    });
    const contentType = httpRes.headers.get('content-type') ?? '';
    const bodyText = await httpRes.text();
    if (
      !contentType.toLowerCase().includes('json') ||
      bodyText.trimStart().startsWith('<')
    ) {
      throw new Error(`resposta não-JSON (content-type=${contentType})`);
    }
    const res = JSON.parse(bodyText) as {
      data?: {
        nomeParlamentar?: string;
        auxilioMoradia?: string;
        imovelFuncional?: string;
      }[];
    };
    const rows = Array.isArray(res?.data) ? res.data : [];
    sourceChecks.push({
      fonte: 'Senado Auxílio-Moradia (API Adm.)',
      ok: rows.length > 0,
      detalhe: `HTTP ${httpRes.status} · ${rows.length} registros`,
    });
    for (const row of rows) {
      const key = normalizeName(row.nomeParlamentar ?? '');
      if (!key) continue;
      map.set(key, {
        auxilioMoradia: String(row.auxilioMoradia ?? '').toUpperCase() === 'S',
        imovelFuncional: String(row.imovelFuncional ?? '').toUpperCase() === 'S',
      });
    }
    return { available: map.size > 0, map };
  } catch (err) {
    console.warn(
      `   [AVISO] Auxílio-Moradia Senado indisponível: ${err instanceof Error ? err.message : String(err)}`
    );
    return { available: false, map };
  }
}

function finalizeEmendasMap(
  rawMap: Map<string, { empenhado: number; pago: number; pixValor: number }>
): Map<string, CguEmendasAgg> {
  const result = new Map<string, CguEmendasAgg>();
  for (const [key, agg] of rawMap.entries()) {
    const total = agg.empenhado > 0 ? agg.empenhado : agg.pago;
    if (total <= 0) continue;
    const pixPct =
      Math.round(Math.min(100, (agg.pixValor / total) * 100) * 10) / 10;
    result.set(key, {
      total: Math.round(total),
      empenhado: Math.round(agg.empenhado),
      pago: Math.round(agg.pago),
      pixValor: Math.round(agg.pixValor),
      pixPct,
    });
  }
  return result;
}

async function fetchCguEmendasFromApi(
  apiKey: string,
  years: number[]
): Promise<Map<string, CguEmendasAgg>> {
  const rawMap = new Map<
    string,
    { empenhado: number; pago: number; pixValor: number }
  >();
  for (const yr of years) {
    let page = 1;
    while (page <= 60) {
      const url = `${CGU_EMENDAS_API_URL}?ano=${yr}&pagina=${page}`;
      let res: Response | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const r = await fetch(url, {
            headers: {
              Accept: 'application/json',
              'chave-api-dados': apiKey,
              'User-Agent': HEADERS['User-Agent'],
            },
            signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
          });
          if (r.ok) {
            res = r;
            break;
          }
          if (!RETRYABLE_STATUS.has(r.status) || attempt === 3) {
            throw new Error(`HTTP ${r.status} em CGU API ano ${yr} pág. ${page}`);
          }
        } catch (err) {
          if (attempt === 3) throw err;
        }
        await sleep(RETRY_BACKOFF_MS[attempt] ?? 8000);
      }
      if (!res) break;
      const rows = (await res.json()) as {
        nomeAutor?: string;
        tipoEmenda?: string;
        valorEmpenhado?: string | number;
        valorPago?: string | number;
      }[];
      if (!Array.isArray(rows) || rows.length === 0) break;

      for (const row of rows) {
        const tipoNorm = String(row.tipoEmenda ?? '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!tipoNorm.includes('emenda individual')) continue;
        const rawAuthor = row.nomeAutor ?? '';
        const authorKey = normalizeName(rawAuthor);
        if (!authorKey) continue;
        const empenhado = parsePtBrNumber(row.valorEmpenhado);
        const pago = parsePtBrNumber(row.valorPago);
        const baseVal = empenhado > 0 ? empenhado : pago;
        if (baseVal <= 0) continue;
        const isPix =
          tipoNorm.includes('transferencia especial') ||
          tipoNorm.includes('transferencias especiais');
        const aggKey = stripCguLdoSuffix(rawAuthor) || authorKey;
        const agg = rawMap.get(aggKey) ?? { empenhado: 0, pago: 0, pixValor: 0 };
        agg.empenhado += empenhado;
        agg.pago += pago;
        if (isPix) agg.pixValor += baseVal;
        rawMap.set(aggKey, agg);
      }
      if (rows.length < 15) break;
      page += 1;
      await sleep(100);
    }
  }
  return finalizeEmendasMap(rawMap);
}

async function fetchCguEmendasMap(years: number[]): Promise<{
  available: boolean;
  source: 'api' | 'csv' | 'none';
  map: Map<string, CguEmendasAgg>;
}> {
  const apiKey = process.env.TRANSPARENCIA_API_KEY?.trim();
  if (apiKey) {
    try {
      console.log(
        `   Consultando Emendas ${PERIOD_YEARS_SHORT} via API Portal da Transparência...`
      );
      const map = await fetchCguEmendasFromApi(apiKey, years);
      if (map.size > 0) return { available: true, source: 'api', map };
    } catch (err) {
      console.warn(
        `   [AVISO] API Portal da Transparência falhou (${err instanceof Error ? err.message : String(err)}); usando ZIP/CSV...`
      );
    }
  }

  const yearStrSet = new Set(years.map(String));
  const tmpExtractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgu-emendas-'));
  try {
    fs.mkdirSync(CGU_CACHE_DIR, { recursive: true });
    let useCache = false;
    if (fs.existsSync(CGU_CACHE_ZIP_PATH)) {
      const stat = fs.statSync(CGU_CACHE_ZIP_PATH);
      if (Date.now() - stat.mtimeMs < CGU_CACHE_TTL_MS && stat.size > 1_000_000) {
        useCache = true;
      }
    }
    if (useCache) {
      console.log('   Reutilizando cache local de EmendasParlamentares.zip (< 6h)...');
    } else {
      console.log('   Baixando EmendasParlamentares.zip (Portal da Transparência / CGU)...');
      const res = await fetchWithRetry(CGU_EMENDAS_ZIP_URL, {
        timeoutMs: 120000,
        maxAttempts: 4,
        label: 'CGU/EmendasParlamentares.zip',
      });
      const buf = Buffer.from(await res.arrayBuffer());
      const zipContentType = res.headers.get('content-type') ?? '';
      if (
        zipContentType.toLowerCase().includes('html') ||
        buf.subarray(0, 2).toString('latin1') !== 'PK'
      ) {
        throw new Error(`download CGU inválido (content-type=${zipContentType})`);
      }
      fs.writeFileSync(CGU_CACHE_ZIP_PATH, buf);
    }

    extractZip(CGU_CACHE_ZIP_PATH, tmpExtractDir);
    const csvName = fs
      .readdirSync(tmpExtractDir)
      .find((f) => f.toLowerCase() === 'emendasparlamentares.csv');
    if (!csvName) throw new Error('EmendasParlamentares.csv não encontrado no zip CGU');

    const csvText = fs.readFileSync(path.join(tmpExtractDir, csvName), 'latin1');
    const lines = csvText.split(/\r?\n/);
    if (!(lines[0] ?? '').includes('Ano da Emenda')) {
      throw new Error('CSV de emendas com cabeçalho inesperado');
    }
    const rawMap = new Map<
      string,
      { empenhado: number; pago: number; pixValor: number }
    >();

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const ym = line.match(/^"[^"]*";"(\d{4})"/);
      if (!ym) continue;
      bumpYear('Emendas CGU (CSV, multi-ano)', ym[1]);
      if (!yearStrSet.has(ym[1])) continue;
      const cols = splitSemicolonCsvLine(line);
      if (!yearStrSet.has(cols[1])) continue;

      const tipoNorm = (cols[2] ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!tipoNorm.includes('emenda individual')) continue;

      const rawAuthor = cols[4] ?? '';
      const authorKey = normalizeName(rawAuthor);
      if (!authorKey || authorKey === 'sem informacao') continue;
      const strippedKey = stripCguLdoSuffix(rawAuthor) || authorKey;

      const empenhado = parsePtBrNumber(cols[23]);
      const pago = parsePtBrNumber(cols[25]);
      const baseVal = empenhado > 0 ? empenhado : pago;
      if (baseVal <= 0) continue;

      const isPix =
        tipoNorm.includes('transferencia especial') ||
        tipoNorm.includes('transferencias especiais');

      const agg = rawMap.get(strippedKey) ?? { empenhado: 0, pago: 0, pixValor: 0 };
      agg.empenhado += empenhado;
      agg.pago += pago;
      if (isPix) agg.pixValor += baseVal;
      rawMap.set(strippedKey, agg);
    }

    const map = finalizeEmendasMap(rawMap);
    return { available: map.size > 0, source: 'csv', map };
  } catch (err) {
    console.warn(
      `   [AVISO] Emendas CGU indisponíveis: ${err instanceof Error ? err.message : String(err)}`
    );
    return { available: false, source: 'none', map: new Map() };
  } finally {
    fs.rmSync(tmpExtractDir, { recursive: true, force: true });
  }
}

async function fetchSenatorMeta(
  cod: number,
  checkMesa: boolean
): Promise<{ cod: number; dataNascimento?: string; isSenatePresident: boolean }> {
  const [det, com] = await Promise.allSettled([
    fetchJsonWithRetry<{
      DetalheParlamentar?: {
        Parlamentar?: {
          DadosBasicosParlamentar?: { DataNascimento?: string };
        };
      };
    }>(`${SENADO_BASE}/senador/${cod}.json`, DEFAULT_TIMEOUT_MS, `senado/${cod}/det`),
    checkMesa
      ? fetchJsonWithRetry<{
          CargoParlamentar?: {
            Parlamentar?: {
              Cargos?: {
                Cargo?:
                  | {
                      IdentificacaoComissao?: { SiglaComissao?: string };
                      DescricaoCargo?: string;
                      DataFim?: string;
                    }
                  | {
                      IdentificacaoComissao?: { SiglaComissao?: string };
                      DescricaoCargo?: string;
                      DataFim?: string;
                    }[];
              };
            };
          };
        }>(
          `${SENADO_BASE}/senador/${cod}/cargos.json`,
          DEFAULT_TIMEOUT_MS,
          `senado/${cod}/cargos`
        )
      : Promise.resolve(null),
  ]);

  let dataNascimento: string | undefined;
  if (det.status === 'fulfilled') {
    dataNascimento =
      det.value.DetalheParlamentar?.Parlamentar?.DadosBasicosParlamentar
        ?.DataNascimento;
  }

  let isSenatePresident = false;
  if (com.status === 'fulfilled' && com.value) {
    const rawC = com.value.CargoParlamentar?.Parlamentar?.Cargos?.Cargo;
    const cArr = Array.isArray(rawC) ? rawC : rawC ? [rawC] : [];
    isSenatePresident = cArr.some(
      (c) =>
        !c.DataFim &&
        (c.IdentificacaoComissao?.SiglaComissao === 'CDIR' ||
          c.IdentificacaoComissao?.SiglaComissao === 'Mesa') &&
        /^presidente$/i.test(String(c.DescricaoCargo ?? '').trim())
    );
  }
  return { cod, dataNascimento, isSenatePresident };
}

// ---------- Main ----------

async function main() {
  const startedAt = Date.now();
  const updatedAt = new Date().toISOString();
  console.log(
    `=== Congresso em Números — Sync Multi-Ano (${LEGISLATURA}.ª Leg.: ${PERIOD_YEARS_SHORT}) ===`
  );
  console.log(
    `    Regra 90 dias (${transitionState.referenceDateIso}): ativa=${transitionState.activeLegislature}.ª | syncBg=${transitionState.backgroundSyncLegislature}.ª | carência=${transitionState.isInGracePeriod} | forceFull=${FORCE_FULL}`
  );

  // 1. Cadastros base Câmara e Senado
  console.log('1/5 Carregando cadastros base (Câmara + Senado + Mesa + Lideranças)...');
  const [
    camaraListRes,
    camaraBulkRes,
    camaraMesaRes,
    senadoListRes,
    senadoLidRes,
    senadoAfastRes,
  ] = await Promise.all([
    fetchJsonWithRetry<{ dados?: CamaraListDep[] }>(
      `${CAMARA_BASE}/deputados?itens=1000&ordem=ASC&ordenarPor=nome`,
      30000,
      'camara/deputados'
    ),
    fetchJsonWithRetry<{ dados?: CamaraBulkDep[] }>(
      CAMARA_BULK_DEPUTADOS,
      45000,
      'camara/bulk/deputados.json'
    ),
    fetchJsonWithRetry<{
      dados?: { id?: number; nome?: string; titulo?: string; dataFim?: string | null }[];
    }>(`${CAMARA_BASE}/orgaos/4/membros`, 25000, 'camara/orgaos/4/mesa'),
    fetchJsonWithRetry<{
      ListaParlamentarEmExercicio?: {
        Parlamentares?: { Parlamentar?: SenadoListEntry[] };
      };
    }>(`${SENADO_BASE}/senador/lista/atual.json`, 30000, 'senado/lista/atual'),
    fetchJsonWithRetry<SenadoLiderancaEntry[]>(
      `${SENADO_BASE}/composicao/lideranca.json`,
      30000,
      'senado/composicao/lideranca'
    ),
    fetchJsonWithRetry<{
      AfastamentoAtual?: {
        Parlamentares?: {
          Parlamentar?: {
            IdentificacaoParlamentar?: { CodigoParlamentar?: string };
            Mandato?: {
              Exercicios?: {
                Exercicio?:
                  | { DescricaoCausaAfastamento?: string }
                  | { DescricaoCausaAfastamento?: string }[];
              };
            };
          }[];
        };
      };
    }>(`${SENADO_BASE}/senador/lista/afastados.json`, 30000, 'senado/lista/afastados'),
  ]);

  const activeDeps = camaraListRes.dados ?? [];
  const activeDepIds = new Set(activeDeps.map((d) => Number(d.id)));
  const depUfMap = new Map(activeDeps.map((d) => [Number(d.id), d.siglaUf]));
  const depIdByName = new Map(
    activeDeps.map((d) => [normalizeName(d.nome), Number(d.id)])
  );

  const camaraPresidentEntry = (camaraMesaRes.dados ?? []).find(
    (m) => !m.dataFim && /^presidente$/i.test(String(m.titulo ?? '').trim())
  );
  const camaraPresidentId = camaraPresidentEntry?.id ?? null;

  const camaraBioById = new Map<
    number,
    { sexo?: GenderType; dataNascimento?: string; nomeCivil?: string }
  >();
  for (const item of camaraBulkRes.dados ?? []) {
    const m = item.uri?.match(/\/deputados\/(\d+)$/);
    if (!m) continue;
    const depId = Number(m[1]);
    camaraBioById.set(depId, {
      sexo:
        item.siglaSexo === 'F' ? 'F' : item.siglaSexo === 'M' ? 'M' : undefined,
      dataNascimento: item.dataNascimento,
      nomeCivil: item.nomeCivil,
    });
  }

  const senRoleById = new Map<number, InstitutionalRole>();
  const camRoleById = new Map<number, InstitutionalRole>();
  if (camaraPresidentId) camRoleById.set(camaraPresidentId, 'PRESIDENTE_CAMARA');
  for (const lid of Array.isArray(senadoLidRes) ? senadoLidRes : []) {
    if (lid.siglaTipoLideranca !== 'L') continue;
    const role = classifyLeadershipRole(lid.descricaoTipoUnidadeLideranca);
    if (!role) continue;
    if (lid.casa === 'SF' || lid.casa === 'CN') {
      if (lid.codigoParlamentar && !senRoleById.has(lid.codigoParlamentar)) {
        senRoleById.set(lid.codigoParlamentar, role);
      }
    }
    if (lid.casa === 'CD' || lid.casa === 'CN') {
      const depId = depIdByName.get(normalizeName(lid.nomeParlamentar ?? ''));
      if (depId && !camRoleById.has(depId)) camRoleById.set(depId, role);
    }
  }

  const senLicensedExecIds = new Set<number>();
  for (const af of senadoAfastRes.AfastamentoAtual?.Parlamentares?.Parlamentar ?? []) {
    const cod = Number(af.IdentificacaoParlamentar?.CodigoParlamentar);
    if (!Number.isFinite(cod)) continue;
    const rawEx = af.Mandato?.Exercicios?.Exercicio;
    const exArr = Array.isArray(rawEx) ? rawEx : rawEx ? [rawEx] : [];
    if (
      exArr.some((ex) =>
        /ministro|secret[aá]rio|executivo|cargo/i.test(
          String(ex.DescricaoCausaAfastamento ?? '')
        )
      )
    ) {
      senLicensedExecIds.add(cod);
    }
  }

  const senadores =
    senadoListRes.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar ?? [];
  const senUfMap = new Map<number, string>();
  const senMesaSet = new Set<number>();
  const senIds: number[] = [];
  for (const s of senadores) {
    const cod = Number(s.IdentificacaoParlamentar?.CodigoParlamentar);
    if (!Number.isFinite(cod)) continue;
    senIds.push(cod);
    senUfMap.set(cod, s.IdentificacaoParlamentar?.UfParlamentar ?? 'DF');
    if (
      String(s.IdentificacaoParlamentar?.MembroMesa ?? '').toLowerCase() === 'sim'
    ) {
      senMesaSet.add(cod);
    }
  }

  console.log(`   Câmara: ${activeDeps.length} | Senado: ${senadores.length}`);

  // 2. Coleta / Cache incremental por ano
  console.log(
    `2/5 Coletando e consolidando anos [${SYNC_YEARS.join(', ')}] com cache incremental...`
  );
  const yearBundles: YearCacheData[] = [];
  let cacheHits = 0;
  for (const year of SYNC_YEARS) {
    const res = await fetchOrLoadYearData(year, activeDepIds, depIdByName, senIds);
    if (res.fromCache) cacheHits += 1;
    yearBundles.push(res.data);
  }
  console.log(
    `   Resumo cache: ${cacheHits} ano(s) reaproveitado(s) do cache | ${SYNC_YEARS.length - cacheHits} ano(s) coletado(s) da API.`
  );

  // Consolidação multi-ano em memória
  const camaraCeapById = new Map<number, RuntimeCeapAgg>();
  const camaraEventosById = new Map<number, number>();
  const camaraVotosById = new Map<number, number>();
  const camaraAbstById = new Map<number, number>();
  const camaraPropsById = new Map<number, number>();
  const camaraActiveMonthsById = new Map<number, Set<string>>();
  const orientacoesByRole: Record<string, number> = {
    LIDER_GOVERNO: 0,
    LIDER_OPOSICAO: 0,
    LIDER_MAIORIA: 0,
    LIDER_MINORIA: 0,
  };

  const senCeapsById = new Map<number, RuntimeCeapAgg>();
  const senDetailAggById = new Map<
    number,
    { votacoes: number; abstencoes: number; relatorias: number; autorias: number; failedCount: number }
  >();
  const senActiveMonthsById = new Map<number, Set<string>>();

  for (const yb of yearBundles) {
    for (const [idStr, cached] of Object.entries(yb.camaraCeap)) {
      const id = Number(idStr);
      const agg = camaraCeapById.get(id) ?? emptyRuntimeCeap();
      mergeCachedCeap(agg, cached);
      camaraCeapById.set(id, agg);
    }
    for (const [idStr, cnt] of Object.entries(yb.camaraEventos)) {
      const id = Number(idStr);
      camaraEventosById.set(id, (camaraEventosById.get(id) ?? 0) + cnt);
    }
    for (const [idStr, cnt] of Object.entries(yb.camaraVotos)) {
      const id = Number(idStr);
      camaraVotosById.set(id, (camaraVotosById.get(id) ?? 0) + cnt);
    }
    for (const [idStr, cnt] of Object.entries(yb.camaraAbst)) {
      const id = Number(idStr);
      camaraAbstById.set(id, (camaraAbstById.get(id) ?? 0) + cnt);
    }
    for (const [idStr, cnt] of Object.entries(yb.camaraProps)) {
      const id = Number(idStr);
      camaraPropsById.set(id, (camaraPropsById.get(id) ?? 0) + cnt);
    }
    for (const [role, cnt] of Object.entries(yb.camaraOrientacoesByRole)) {
      orientacoesByRole[role] = (orientacoesByRole[role] ?? 0) + cnt;
    }
    for (const [idStr, months] of Object.entries(yb.camaraActiveMonths)) {
      const id = Number(idStr);
      const set = camaraActiveMonthsById.get(id) ?? new Set<string>();
      for (const m of months) set.add(m);
      camaraActiveMonthsById.set(id, set);
    }

    for (const [codStr, cached] of Object.entries(yb.senadoCeaps)) {
      const cod = Number(codStr);
      const agg = senCeapsById.get(cod) ?? emptyRuntimeCeap();
      mergeCachedCeap(agg, cached);
      senCeapsById.set(cod, agg);
    }
    for (const [codStr, det] of Object.entries(yb.senadoDetails)) {
      const cod = Number(codStr);
      const cur = senDetailAggById.get(cod) ?? {
        votacoes: 0,
        abstencoes: 0,
        relatorias: 0,
        autorias: 0,
        failedCount: 0,
      };
      cur.votacoes += det.votacoes;
      cur.abstencoes += det.abstencoes;
      cur.relatorias += det.relatorias;
      cur.autorias += det.autorias;
      cur.failedCount += det.failedEndpoints.length > 0 ? 1 : 0;
      senDetailAggById.set(cod, cur);
    }
    for (const [codStr, months] of Object.entries(yb.senadoActiveMonths)) {
      const cod = Number(codStr);
      const set = senActiveMonthsById.get(cod) ?? new Set<string>();
      for (const m of months) set.add(m);
      senActiveMonthsById.set(cod, set);
    }
  }

  // Metadados atuais dos senadores (dataNascimento + Presidente do Senado)
  console.log('3/5 Buscando metadados atuais dos senadores e licenças curtas na Câmara...');
  const senMetaList = await runWithConcurrency(
    senIds,
    MAX_CONCURRENCY,
    BATCH_DELAY_MS,
    (cod) => fetchSenatorMeta(cod, senMesaSet.has(cod))
  );
  const senBirthById = new Map<number, string | undefined>();
  for (const sm of senMetaList) {
    senBirthById.set(sm.cod, sm.dataNascimento);
    if (sm.isSenatePresident) senRoleById.set(sm.cod, 'PRESIDENTE_SENADO');
  }

  // Checa licenças na Câmara somente para quem teve < 3 meses ativos no período
  const shortCamDepIds = activeDeps
    .map((d) => Number(d.id))
    .filter((id) => (camaraActiveMonthsById.get(id)?.size ?? 0) < 3);
  const camSituacaoById = new Map<number, string>();
  if (shortCamDepIds.length > 0) {
    await runWithConcurrency(
      shortCamDepIds,
      MAX_CONCURRENCY,
      BATCH_DELAY_MS,
      async (depId) => {
        try {
          const hist = await fetchJsonWithRetry<{
            dados?: { dataHora?: string; situacao?: string; descricaoStatus?: string }[];
          }>(
            `${CAMARA_BASE}/deputados/${depId}/historico`,
            15000,
            `camara/${depId}/historico`
          );
          const hadExec = (hist.dados ?? []).some((e) => {
            const desc = String(e.descricaoStatus ?? '');
            const sit = String(e.situacao ?? '');
            const dt = String(e.dataHora ?? '');
            const inPeriod = SYNC_YEARS.some((y) => dt.startsWith(String(y)));
            return (
              inPeriod &&
              (/afastamento.*cargo|ministro|secret[aá]rio|licen[çc]a/i.test(desc) ||
                (sit && sit !== 'Exercício'))
            );
          });
          if (hadExec) camSituacaoById.set(depId, 'Licenciado');
        } catch {
          // Mantém fallback por activeMonths < 3
        }
      }
    );
  }

  // 4. APIs complementares (Auxílio-Moradia, Aposentados, Escritórios, Gabinetes, CGU Emendas multi-ano)
  console.log(
    `4/5 Integrando Auxílio-Moradia, Aposentados/IPC, Escritórios, Gabinetes e Emendas CGU (${PERIOD_YEARS_SHORT})...`
  );
  const [
    senadoHousingResult,
    cguEmendasResult,
    senadoAposentadosResult,
    senadoEscritoriosResult,
    camaraGabineteAberto,
  ] = await Promise.all([
    fetchSenadoHousingMap(),
    fetchCguEmendasMap(SYNC_YEARS),
    fetchSenadoAposentadosMap(),
    fetchSenadoEscritoriosMap(),
    checkCamaraFuncionariosOpenData(),
  ]);

  // Medianas ANUALIZADAS por UF (evita distorção de suplentes e mandatos parciais)
  const camaraAnnTotalsByUf = new Map<string, number[]>();
  const camaraAnnViagensByUf = new Map<string, number[]>();
  const allCamaraAnnTotals: number[] = [];
  const allCamaraAnnViagens: number[] = [];
  for (const dep of activeDeps) {
    const id = Number(dep.id);
    const months = camaraActiveMonthsById.get(id)?.size ?? 0;
    const ceap = camaraCeapById.get(id);
    if (months < 3 || !ceap || ceap.total <= 0) continue;
    const activeYears = Math.max(months / 12, 0.25);
    const annTotal = ceap.total / activeYears;
    const annViagens = ceap.viagens / activeYears;
    allCamaraAnnTotals.push(annTotal);
    allCamaraAnnViagens.push(annViagens);
    const uf = depUfMap.get(id) ?? 'SP';
    (camaraAnnTotalsByUf.get(uf) ?? (() => { const a: number[] = []; camaraAnnTotalsByUf.set(uf, a); return a; })()).push(annTotal);
    (camaraAnnViagensByUf.get(uf) ?? (() => { const a: number[] = []; camaraAnnViagensByUf.set(uf, a); return a; })()).push(annViagens);
  }
  const camaraGlobalMedian = computeMedian(allCamaraAnnTotals) || 400000;
  const camaraGlobalViagensMedian = computeMedian(allCamaraAnnViagens) || 60000;
  const camaraMedianByUf: Record<string, number> = {};
  const camaraViagensMedianByUf: Record<string, number> = {};
  for (const [uf, vals] of camaraAnnTotalsByUf.entries()) {
    camaraMedianByUf[uf] = computeMedian(vals);
  }
  for (const [uf, vals] of camaraAnnViagensByUf.entries()) {
    camaraViagensMedianByUf[uf] = computeMedian(vals);
  }

  const senAnnTotalsByUf = new Map<string, number[]>();
  const senAnnViagensByUf = new Map<string, number[]>();
  const allSenAnnTotals: number[] = [];
  const allSenAnnViagens: number[] = [];
  for (const cod of senIds) {
    const months = senActiveMonthsById.get(cod)?.size ?? 0;
    const ceaps = senCeapsById.get(cod);
    if (months < 3 || !ceaps || ceaps.total <= 0) continue;
    const activeYears = Math.max(months / 12, 0.25);
    const annTotal = ceaps.total / activeYears;
    const annViagens = ceaps.viagens / activeYears;
    allSenAnnTotals.push(annTotal);
    allSenAnnViagens.push(annViagens);
    const uf = senUfMap.get(cod) ?? 'DF';
    (senAnnTotalsByUf.get(uf) ?? (() => { const a: number[] = []; senAnnTotalsByUf.set(uf, a); return a; })()).push(annTotal);
    (senAnnViagensByUf.get(uf) ?? (() => { const a: number[] = []; senAnnViagensByUf.set(uf, a); return a; })()).push(annViagens);
  }
  const senGlobalMedian = computeMedian(allSenAnnTotals) || 400000;
  const senGlobalViagensMedian = computeMedian(allSenAnnViagens) || 60000;
  const senMedianByUf: Record<string, number> = {};
  const senViagensMedianByUf: Record<string, number> = {};
  for (const [uf, vals] of senAnnTotalsByUf.entries()) {
    senMedianByUf[uf] = Math.round(0.65 * senGlobalMedian + 0.35 * computeMedian(vals));
  }
  for (const [uf, vals] of senAnnViagensByUf.entries()) {
    senViagensMedianByUf[uf] = Math.round(
      0.65 * senGlobalViagensMedian + 0.35 * computeMedian(vals)
    );
  }

  // 5. Cálculo unificado (SSOT)
  console.log('5/5 Calculando notas unificadas via src/lib/scoring.ts...');
  let housingRealCamara = 0;
  let housingRealSenado = 0;
  let emendasRealCamara = 0;
  let emendasRealSenado = 0;

  const curatedByKey = new Map<string, ParliamentarianRaw>();
  const curatedMatchedIds = new Set<string>();
  for (const raw of MOCK_PARLIAMENTARIANS) {
    if (raw.isIllustrative) continue;
    curatedByKey.set(`${raw.casa}:${normalizeName(raw.nome)}`, raw);
  }

  const items: Parliamentarian[] = [];
  const maxPeriodMonths = PERIOD_YEARS * 12;
  const fmtMoney = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;

  // --- CÂMARA ---
  for (const dep of activeDeps) {
    const id = Number(dep.id);
    const uf = dep.siglaUf || 'SP';
    const partido = dep.siglaPartido || 'S/P';
    const foto = toHttpsUrl(dep.urlFoto);
    const bio = camaraBioById.get(id);
    const curated = curatedByKey.get(`camara:${normalizeName(dep.nome)}`);
    const institutionalRole: InstitutionalRole = camRoleById.get(id) ?? null;
    const situacao = camSituacaoById.get(id) ?? 'Exercício';
    const orientacoesTotal =
      institutionalRole && orientacoesByRole[institutionalRole]
        ? orientacoesByRole[institutionalRole]
        : 0;

    const ceap = camaraCeapById.get(id);
    const camaraHousingAvailable = camaraCeapById.size > 0;
    const camaraGlosasAvailable = camaraCeapById.size > 0;
    if (camaraHousingAvailable) housingRealCamara += 1;

    const emendasCgu = lookupByNames(
      cguEmendasResult.map,
      'emendas',
      'camara',
      dep.nome,
      bio?.nomeCivil
    );
    if (emendasCgu) emendasRealCamara += 1;

    const rawActiveMonths = camaraActiveMonthsById.get(id)?.size ?? 0;
    const activeMonths = curated ? Math.max(rawActiveMonths, maxPeriodMonths) : rawActiveMonths;
    const activeDays = Math.min(PERIOD_YEARS * 365, Math.round(activeMonths * 30.4375));
    const activeYears = Math.max(activeMonths / 12, 0.25);

    const totalSpend = ceap ? Math.round(ceap.total) : 0;
    const annualizedSpend =
      totalSpend > 0 ? Math.round(totalSpend / activeYears) : 0;
    const refMedian =
      camaraMedianByUf[uf] ?? STATE_CEAP_MEDIAN_ESTIMATE[uf] ?? camaraGlobalMedian;
    const ufCeiling = STATE_CEAP_CEILING[uf] ?? Math.round(refMedian * 1.25);
    const refHighRisk =
      ceap && ceap.total > 0 ? Math.round((ceap.highRisk / ceap.total) * 100) : 0;
    const refDivulgacao =
      ceap && ceap.total > 0 ? Math.round((ceap.divulgacao / ceap.total) * 100) : 0;
    const glosaTotal = ceap ? Math.round(ceap.glosaTotal) : 0;
    const glosaQtd = ceap ? ceap.glosaQtd : 0;
    const auxilioMoradiaReal = ceap ? ceap.auxilioMoradia : false;
    const camaraAuxMoradiaVal = ceap ? Math.round(ceap.auxilioMoradiaValor) : 0;
    const camaraDocPct =
      ceap && ceap.docCount > 0
        ? Math.round((ceap.docValidCount / ceap.docCount) * 1000) / 10
        : ceap
          ? 0
          : 100;
    const { topSupplierPct: camaraTopPct, topSupplierName: camaraTopName } = ceap
      ? getTopSupplierStats(ceap.bySupplier, ceap.total)
      : { topSupplierPct: undefined, topSupplierName: undefined };
    const camaraAeroVal = ceap ? ceap.aeronavesEmbarcacoes : 0;
    const camaraLocVal = ceap ? ceap.locacaoVeiculos : 0;
    const camaraViagensVal = ceap ? ceap.viagens : 0;
    const camaraViagensMedianaUf =
      camaraViagensMedianByUf[uf] ?? camaraGlobalViagensMedian;
    const camaraSegPrivVal = ceap ? ceap.segurancaPrivada : 0;
    const camaraSegConsVal = ceap ? ceap.segurancaConsultoria : 0;
    const categories = ceap ? buildCategories(ceap.byCat, 'camara') : [];
    const eventosTotal = camaraEventosById.get(id) ?? 0;
    const votacoesTotal = camaraVotosById.get(id) ?? 0;
    const abstencoesTotal = camaraAbstById.get(id) ?? 0;
    const proposicoesTotal = camaraPropsById.get(id) ?? 0;

    if (curated) {
      curatedMatchedIds.add(curated.id);
      const withIntegrity = applyIntegrityRecord(
        { ...curated, officialId: id },
        bio?.nomeCivil
      );
      const spendToUse =
        annualizedSpend > 0
          ? annualizedSpend
          : curated.pillarDetails.eficienciaGastos.gastoAnual;
      const medianToUse =
        annualizedSpend > 0
          ? refMedian
          : curated.pillarDetails.eficienciaGastos.medianaEstado;
      const highRiskToUse =
        annualizedSpend > 0
          ? refHighRisk
          : curated.pillarDetails.eficienciaGastos.percentualAltoRisco;
      const divulgacaoToUse =
        annualizedSpend > 0
          ? refDivulgacao
          : curated.pillarDetails.eficienciaGastos.divulgacaoPct ?? 0;

      const scored = computeUnifiedParliamentarianScores({
        casa: 'camara',
        integrityFactor: withIntegrity.integrityFactor,
        situacao,
        institutionalRole,
        activeDays,
        activeMonths,
        periodYears: PERIOD_YEARS,
        periodLabel: PERIOD_YEARS_SHORT,
        orientacoesBancada2025: orientacoesTotal,
        glosaQtd,
        glosaTotal,
        camaraGlosasAvailable,
        auxilioMoradia: auxilioMoradiaReal,
        camaraHousingAvailable,
        camaraGabineteAberto,
        topSupplierPct: camaraTopPct,
        topSupplierName: camaraTopName,
        docComprovacaoPct: camaraDocPct,
        aeronavesEmbarcacoesValor: camaraAeroVal,
        locacaoVeiculosValor: camaraLocVal,
        viagensValor: camaraViagensVal,
        viagensMedianaUf: camaraViagensMedianaUf,
        segurancaPrivadaValor: camaraSegPrivVal,
        segurancaConsultoriaValor: camaraSegConsVal,
        emendasCgu,
        gastoAnual: spendToUse,
        medianaEstado: medianToUse,
        percentualAltoRisco: highRiskToUse,
        divulgacaoPct: divulgacaoToUse,
        curatedPillars: curated.pillars,
        curatedComplete: true,
        curatedDetails: {
          presencaPlenarioPct: curated.pillarDetails.atuacao.presencaPlenarioPct,
          presencaComissoesPct: curated.pillarDetails.atuacao.presencaComissoesPct,
          faltasJustificadasGenericas:
            curated.pillarDetails.atuacao.faltasJustificadasGenericas,
          abstencoes: curated.pillarDetails.atuacao.abstencoes,
          relatorias: curated.pillarDetails.producao.relatorias,
          projetosAprovados: curated.pillarDetails.producao.projetosAprovados,
          requerimentosFiscalizacao:
            curated.pillarDetails.producao.requerimentosFiscalizacao,
          emendasRastreaveisPct:
            curated.pillarDetails.transparencia.emendasRastreaveisPct,
          dadosGabineteAbertos:
            curated.pillarDetails.transparencia.dadosGabineteAbertos,
          auxilioMoradia: curated.pillarDetails.privilegios.auxilioMoradia,
          passaporteDiplomaticoFamiliares:
            curated.pillarDetails.privilegios.passaporteDiplomaticoFamiliares,
          auxilioMudancaReeleicao:
            curated.pillarDetails.privilegios.auxilioMudancaReeleicao,
          aposentadoriaEspecial:
            curated.pillarDetails.privilegios.aposentadoriaEspecial,
        },
      });

      const sexo: GenderType | undefined = bio?.sexo ?? curated.sexo;
      const dataNascimento = bio?.dataNascimento ?? curated.dataNascimento;

      items.push({
        ...withIntegrity,
        officialId: id,
        partido,
        uf,
        sexo,
        dataNascimento,
        idade: calculateAge(dataNascimento),
        avatarUrl: foto,
        email: dep.email,
        dataSource: 'curated-enriched',
        lastSyncedAt: updatedAt,
        institutionalRole,
        excludedFromRanking: scored.excludedFromRanking,
        exclusionReason: scored.exclusionReason,
        situacao,
        activeDays: scored.activeDays,
        activeMonths,
        orientacoesBancada2025: orientacoesTotal,
        isPartialData: scored.isPartialData,
        partialReason: scored.partialReason,
        mandateDaysInPeriod: scored.activeDays,
        partialPillars: scored.partialPillars,
        pillars: scored.pillars,
        pillarStatuses: scored.pillarStatuses,
        pillarEffectiveWeights: scored.pillarEffectiveWeights,
        pillarBreakdowns: scored.pillarBreakdowns,
        baseObjectiveScore: scored.baseObjectiveScore,
        objectiveScore: scored.objectiveScore,
        canHighlight: scored.canHighlight,
        pillarDetails: {
          ...curated.pillarDetails,
          privilegios: {
            ...curated.pillarDetails.privilegios,
            auxilioMoradia: auxilioMoradiaReal,
            auxilioMoradiaValor: camaraAuxMoradiaVal,
            segurancaPrivadaValor: Math.round(camaraSegPrivVal),
            moradiaAuditada: camaraHousingAvailable,
            resumo: auxilioMoradiaReal
              ? `Excesso objetivo auditado na CEAP ${PERIOD_YEARS_SHORT} (fretamento de aeronaves/embarcações e locação de veículos). Auxílio-moradia e segurança privada exibidos em “Outros”.`
              : `Excesso objetivo auditado na CEAP ${PERIOD_YEARS_SHORT} (fretamento de aeronaves/embarcações e locação de veículos). Sem auxílio-moradia registrado.`,
          },
          eficienciaGastos: {
            gastoAnual: spendToUse,
            gastoTotalMandato: totalSpend > 0 ? totalSpend : spendToUse,
            mesesAtivos: activeMonths,
            anosReferencia: [...SYNC_YEARS],
            medianaEstado: scored.proportionalMedian,
            tetoEstado: ufCeiling,
            percentualAltoRisco: highRiskToUse,
            divulgacaoPct: divulgacaoToUse,
            dadoParcial: false,
            categorias:
              totalSpend > 0 && categories.length > 0
                ? categories
                : curated.pillarDetails.eficienciaGastos.categorias,
            resumo:
              totalSpend > 0
                ? `CEAP ${PERIOD_YEARS_SHORT}: média anual de ${fmtMoney(spendToUse)}/ano (total acumulado ${fmtMoney(totalSpend)} em ${activeMonths} meses ativos; ${highRiskToUse}% alto risco; ${divulgacaoToUse}% divulgação) vs. mediana anual de ${uf}.`
                : curated.pillarDetails.eficienciaGastos.resumo,
          },
          transparencia: {
            ...curated.pillarDetails.transparencia,
            emendasRastreaveisPct:
              scored.emendasRastreaveisPct ??
              curated.pillarDetails.transparencia.emendasRastreaveisPct,
            resumo:
              glosaQtd > 0
                ? `${glosaQtd} glosa(s) na CEAP ${PERIOD_YEARS_SHORT} (${scored.glosaPct.toFixed(2).replace('.', ',')}% do gasto) · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
                    camaraTopPct !== undefined
                      ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%`
                      : ''
                  }.`
                : `Sem glosas na CEAP ${PERIOD_YEARS_SHORT} · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
                    camaraTopPct !== undefined
                      ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%`
                      : ''
                  }.`,
            conformidadeAdministrativa: {
              ...curated.pillarDetails.transparencia.conformidadeAdministrativa,
              glosasQtd: glosaQtd,
              glosasValor: glosaTotal,
              glosasPct: scored.glosaPct,
              glosasDisponivel: camaraGlosasAvailable,
              docComprovacaoPct: camaraDocPct,
              topSupplierPct: camaraTopPct,
              topSupplierName: camaraTopName,
              tcuMonitorado: true,
              emendasTotal: emendasCgu?.total,
              emendasPixValor: emendasCgu?.pixValor,
              emendasPixPct: emendasCgu?.pixPct,
              emendasFonte: emendasCgu
                ? 'Portal da Transparência / CGU'
                : undefined,
            },
          },
        },
        officialDetails: {
          ...curated.officialDetails,
          nomeCivil: bio?.nomeCivil ?? curated.officialDetails?.nomeCivil,
          totalEventos2025: eventosTotal,
        },
      });
      continue;
    }

    const integrity = findIntegrityRecord('camara', id, bio?.nomeCivil, dep.nome, uf);
    const integrityFactor = integrity?.factor ?? 1.0;

    const scored = computeUnifiedParliamentarianScores({
      casa: 'camara',
      integrityFactor,
      situacao,
      institutionalRole,
      activeDays,
      activeMonths,
      periodYears: PERIOD_YEARS,
      periodLabel: PERIOD_YEARS_SHORT,
      orientacoesBancada2025: orientacoesTotal,
      eventos2025: eventosTotal,
      votacoes2025: votacoesTotal,
      abstencoes2025: abstencoesTotal,
      proposicoes2025: proposicoesTotal,
      glosaQtd,
      glosaTotal,
      camaraGlosasAvailable,
      auxilioMoradia: auxilioMoradiaReal,
      camaraHousingAvailable,
      camaraGabineteAberto,
      topSupplierPct: camaraTopPct,
      topSupplierName: camaraTopName,
      docComprovacaoPct: camaraDocPct,
      aeronavesEmbarcacoesValor: camaraAeroVal,
      locacaoVeiculosValor: camaraLocVal,
      viagensValor: camaraViagensVal,
      viagensMedianaUf: camaraViagensMedianaUf,
      segurancaPrivadaValor: camaraSegPrivVal,
      segurancaConsultoriaValor: camaraSegConsVal,
      emendasCgu,
      gastoAnual: annualizedSpend,
      medianaEstado: refMedian,
      percentualAltoRisco: refHighRisk,
      divulgacaoPct: refDivulgacao,
    });

    const sexo = bio?.sexo;
    const dataNascimento = bio?.dataNascimento;
    const h = stableHash(`spend-${id}`);
    const spendingIsPartial = scored.partialPillars.includes('eficienciaGastos');

    items.push({
      id: `camara-${id}`,
      officialId: id,
      nome: dep.nome,
      casa: 'camara',
      cargo: sexo === 'F' ? 'Deputada Federal' : 'Deputado Federal',
      partido,
      uf,
      sexo,
      dataNascimento,
      idade: calculateAge(dataNascimento),
      votosEleicao: estimateElectionVotes(uf, 'camara', h),
      votosEstimados: true,
      mandatos: 1,
      comissaoPrincipal: 'Clique no perfil para ver comissões ativas',
      biografiaCurta: `Parlamentar na Câmara dos Deputados (${partido}-${uf}). Indicadores consolidados do mandato ${PERIOD_YEARS_SHORT} (${LEGISLATURA}.ª Legislatura) normalizados por ${activeMonths} mês(es) de exercício efetivo.`,
      avatarUrl: foto,
      email: dep.email,
      dataSource: 'official-live',
      lastSyncedAt: updatedAt,
      integrityFactor,
      integritySummary:
        integrity?.resumo ??
        'Sem registro de condenação colegiada por crime contra a Administração Pública na base pública monitorada.',
      integrityTribunal: integrity?.tribunal,
      integrityProcess: integrity?.processo,
      integritySource: integrity?.fonte,
      ...(findOngoingProceedings('camara', id, bio?.nomeCivil, dep.nome, uf)
        .length > 0
        ? {
            ongoingProceedings: findOngoingProceedings(
              'camara',
              id,
              bio?.nomeCivil,
              dep.nome,
              uf
            ),
          }
        : {}),
      institutionalRole,
      excludedFromRanking: scored.excludedFromRanking,
      exclusionReason: scored.exclusionReason,
      situacao,
      activeDays: scored.activeDays,
      activeMonths,
      orientacoesBancada2025: orientacoesTotal,
      isPartialData: scored.isPartialData,
      partialReason: scored.partialReason,
      mandateDaysInPeriod: scored.activeDays,
      partialPillars: scored.partialPillars,
      pillars: scored.pillars,
      pillarStatuses: scored.pillarStatuses,
      pillarEffectiveWeights: scored.pillarEffectiveWeights,
      pillarBreakdowns: scored.pillarBreakdowns,
      baseObjectiveScore: scored.baseObjectiveScore,
      objectiveScore: scored.objectiveScore,
      canHighlight: scored.canHighlight,
      pillarDetails: {
        atuacao: {
          presencaPlenarioPct: Math.min(
            100,
            Math.round(45 + Math.min(eventosTotal / activeYears, 300) * 0.18)
          ),
          presencaComissoesPct: Math.min(
            100,
            Math.round(40 + Math.min(eventosTotal / activeYears, 300) * 0.19)
          ),
          faltasJustificadasGenericas: 0,
          ausenciasReiteradas: scored.ausenciasReiteradas,
          abstencoes: abstencoesTotal,
          dadoParcial: scored.partialPillars.includes('atuacao'),
          resumo: `${eventosTotal} presenças em eventos e ${votacoesTotal} votos nominais em ${PERIOD_YEARS_SHORT} (${abstencoesTotal} abstenções; ${activeMonths} meses ativos)${
            orientacoesTotal > 0
              ? `; ${orientacoesTotal} orientações de bancada em plenário contabilizadas.`
              : '.'
          }`,
        },
        producao: {
          relatorias: Math.round(proposicoesTotal * 0.08),
          projetosAprovados: Math.min(48, Math.round(proposicoesTotal * 0.04)),
          requerimentosFiscalizacao: proposicoesTotal,
          dadoParcial: scored.partialPillars.includes('producao'),
          resumo: `${proposicoesTotal} proposições e autorias registradas em ${PERIOD_YEARS_SHORT} (média de ${(proposicoesTotal / activeYears).toFixed(1).replace('.', ',')}/ano em ${activeMonths} meses ativos).`,
        },
        eficienciaGastos: {
          gastoAnual: annualizedSpend,
          gastoTotalMandato: totalSpend,
          mesesAtivos: activeMonths,
          anosReferencia: [...SYNC_YEARS],
          medianaEstado: scored.proportionalMedian,
          tetoEstado: Math.max(ufCeiling, Math.round(refMedian * 1.25)),
          percentualAltoRisco: refHighRisk,
          divulgacaoPct: refDivulgacao,
          dadoParcial: spendingIsPartial,
          categorias:
            categories.length > 0
              ? categories
              : [
                  {
                    categoria: spendingIsPartial
                      ? `Sem despesas CEAP em ${PERIOD_YEARS_SHORT} (período parcial/licença)`
                      : `Sem uso de cota CEAP registrado em ${PERIOD_YEARS_SHORT} (R$ 0)`,
                    valor: 0,
                  },
                ],
          resumo: spendingIsPartial
            ? `Dado parcial: ${scored.partialReason} — aplicado teto conservador (4,50).`
            : totalSpend === 0
              ? `Sem uso da cota CEAP registrado em ${PERIOD_YEARS_SHORT} durante mandato pleno (R$ 0).`
              : `CEAP ${PERIOD_YEARS_SHORT}: média anual de ${fmtMoney(annualizedSpend)}/ano (total acumulado ${fmtMoney(totalSpend)} em ${activeMonths} meses ativos; ${refHighRisk}% alto risco; ${refDivulgacao}% divulgação) vs. mediana anual de ${uf}.`,
        },
        transparencia: {
          prestacaoContasEmDia: true,
          emendasRastreaveisPct: scored.emendasRastreaveisPct,
          dadosGabineteAbertos: true,
          dadoParcial: false,
          conformidadeAdministrativa: {
            glosasValor: glosaTotal,
            glosasQtd: glosaQtd,
            glosasPct: scored.glosaPct,
            glosasDisponivel: camaraGlosasAvailable,
            docComprovacaoPct: camaraDocPct,
            topSupplierPct: camaraTopPct,
            topSupplierName: camaraTopName,
            pendenciasTcu: false,
            tcuMonitorado: false,
            emendasTotal: emendasCgu?.total,
            emendasPixValor: emendasCgu?.pixValor,
            emendasPixPct: emendasCgu?.pixPct,
            emendasFonte: emendasCgu
              ? 'Portal da Transparência / CGU'
              : undefined,
            emendasConformidadeResumo: emendasCgu
              ? `Emendas individuais ${PERIOD_YEARS_SHORT}: ${fmtMoney(emendasCgu.total)} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% em Transferência Especial / Emendas Pix). Fonte: Portal da Transparência / CGU.`
              : `Prestação de contas verificada via CEAP ${PERIOD_YEARS_SHORT} (${camaraDocPct.toFixed(1).replace('.', ',')}% com documento fiscal${camaraTopPct !== undefined ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%` : ''}).`,
            dadoParcial: false,
          },
          resumo:
            glosaQtd > 0
              ? `${glosaQtd} glosa(s) na CEAP ${PERIOD_YEARS_SHORT} (${scored.glosaPct.toFixed(2).replace('.', ',')}% do gasto) · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal.`
              : `Sem glosas na CEAP ${PERIOD_YEARS_SHORT} · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal.`,
        },
        privilegios: {
          auxilioMoradia: auxilioMoradiaReal,
          auxilioMoradiaValor: camaraAuxMoradiaVal,
          segurancaPrivadaValor: Math.round(camaraSegPrivVal),
          moradiaAuditada: camaraHousingAvailable,
          passaporteDiplomaticoFamiliares: false,
          auxilioMudancaReeleicao: false,
          aposentadoriaEspecial: false,
          dadoParcial: false,
          resumo: `Excesso objetivo auditado na CEAP ${PERIOD_YEARS_SHORT} (fretamento aéreo/náutico e locação de veículos). Auxílio-moradia e segurança privada exibidos em “Outros”.`,
        },
      },
      officialDetails: {
        nomeCivil: bio?.nomeCivil,
        totalEventos2025: eventosTotal,
        ideologyNote: `Vetor estimado pela linha de base da bancada (${partido}). Abra o perfil para ver comissões, gabinete e proposições detalhadas.`,
      },
      ideology: getPartyBaselineIdeology(partido),
      votes: [],
    });
  }

  // --- SENADO ---
  for (const sen of senadores) {
    const info = sen.IdentificacaoParlamentar;
    if (!info) continue;
    const codigo = Number(info.CodigoParlamentar);
    const nome = info.NomeParlamentar;
    const partido = info.SiglaPartidoParlamentar || 'S/P';
    const uf = info.UfParlamentar || 'DF';
    const foto = toHttpsUrl(info.UrlFotoParlamentar);
    const curated = curatedByKey.get(`senado:${normalizeName(nome)}`);
    const detail = senDetailAggById.get(codigo);
    const ceaps = senCeapsById.get(codigo);

    const senadoHousingData = lookupByNames(
      senadoHousingResult.map,
      'housing',
      'senado',
      nome,
      info.NomeCompletoParlamentar
    );
    if (senadoHousingData) housingRealSenado += 1;
    const emendasCgu = lookupByNames(
      cguEmendasResult.map,
      'emendas',
      'senado',
      nome,
      info.NomeCompletoParlamentar
    );
    if (emendasCgu) emendasRealSenado += 1;
    const senadoAposTipo = senadoAposentadosResult.available
      ? lookupByNames(
          senadoAposentadosResult.map,
          'housing',
          'senado',
          nome,
          info.NomeCompletoParlamentar
        )
      : null;
    const senadoAposentadoriaData = senadoAposentadosResult.available
      ? {
          checked: true,
          aposentadoEspecial: Boolean(senadoAposTipo),
          tipo: senadoAposTipo ?? undefined,
        }
      : null;
    const senadoEsc = senadoEscritoriosResult.available
      ? lookupByNames(
          senadoEscritoriosResult.map,
          'housing',
          'senado',
          nome,
          info.NomeCompletoParlamentar
        )
      : null;
    const senadoEscritorioData = senadoEscritoriosResult.available
      ? {
          checked: true,
          quantidade: senadoEsc?.quantidade ?? 0,
          cidades: senadoEsc?.cidades ?? [],
        }
      : null;

    const institutionalRole: InstitutionalRole = senRoleById.get(codigo) ?? null;
    const rawActiveMonths = senActiveMonthsById.get(codigo)?.size ?? 0;
    const activeMonths = curated ? Math.max(rawActiveMonths, maxPeriodMonths) : rawActiveMonths;
    const activeDays = Math.min(PERIOD_YEARS * 365, Math.round(activeMonths * 30.4375));
    const activeYears = Math.max(activeMonths / 12, 0.25);

    const situacao = senLicensedExecIds.has(codigo)
      ? 'Licenciado'
      : activeMonths === 0 && (detail?.votacoes ?? 0) === 0
        ? 'Licenciado'
        : 'Exercício';
    const orientacoesTotal =
      institutionalRole && orientacoesByRole[institutionalRole]
        ? Math.round(orientacoesByRole[institutionalRole] * 0.4)
        : 0;

    const sexo: GenderType | undefined =
      info.SexoParlamentar?.toLowerCase().startsWith('f')
        ? 'F'
        : info.SexoParlamentar?.toLowerCase().startsWith('m')
          ? 'M'
          : curated?.sexo;
    const dataNascimento = senBirthById.get(codigo) ?? curated?.dataNascimento;
    const totalSpend = ceaps ? Math.round(ceaps.total) : 0;
    const annualizedSpend =
      totalSpend > 0 ? Math.round(totalSpend / activeYears) : 0;
    const ufMedian = senMedianByUf[uf] ?? senGlobalMedian;
    const ufCeiling = Math.round(ufMedian * 1.4);
    const realHighRisk =
      ceaps && ceaps.total > 0 ? Math.round((ceaps.highRisk / ceaps.total) * 100) : 0;
    const realDivulgacao =
      ceaps && ceaps.total > 0 ? Math.round((ceaps.divulgacao / ceaps.total) * 100) : 0;
    const senDocPct =
      ceaps && ceaps.docCount > 0
        ? Math.round((ceaps.docValidCount / ceaps.docCount) * 1000) / 10
        : ceaps
          ? 0
          : 100;
    const { topSupplierPct: senTopPct, topSupplierName: senTopName } = ceaps
      ? getTopSupplierStats(ceaps.bySupplier, ceaps.total)
      : { topSupplierPct: undefined, topSupplierName: undefined };
    const senAeroVal = ceaps ? ceaps.aeronavesEmbarcacoes : 0;
    const senLocVal = ceaps ? ceaps.locacaoVeiculos : 0;
    const senViagensVal = ceaps ? ceaps.viagens : 0;
    const senViagensMedianaUf =
      senViagensMedianByUf[uf] ?? senGlobalViagensMedian;
    const senSegPrivVal = ceaps ? ceaps.segurancaPrivada : 0;
    const senSegConsVal = ceaps ? ceaps.segurancaConsultoria : 0;
    const realCategories = ceaps ? buildCategories(ceaps.byCat, 'senado') : [];

    const missingMandatoryPillars: PillarKey[] = [];
    if (!detail) {
      missingMandatoryPillars.push('atuacao', 'producao');
    } else if (detail.failedCount >= SYNC_YEARS.length) {
      missingMandatoryPillars.push('atuacao', 'producao');
    }

    if (curated) {
      curatedMatchedIds.add(curated.id);
      const withIntegrity = applyIntegrityRecord(
        { ...curated, officialId: codigo },
        info.NomeCompletoParlamentar
      );
      const scored = computeUnifiedParliamentarianScores({
        casa: 'senado',
        integrityFactor: withIntegrity.integrityFactor,
        situacao: 'Exercício',
        institutionalRole,
        activeDays,
        activeMonths,
        periodYears: PERIOD_YEARS,
        periodLabel: PERIOD_YEARS_SHORT,
        orientacoesBancada2025: orientacoesTotal,
        senadoHousingData,
        senadoAposentadoriaData,
        senadoEscritorioData,
        topSupplierPct: senTopPct,
        topSupplierName: senTopName,
        docComprovacaoPct: senDocPct,
        aeronavesEmbarcacoesValor: senAeroVal,
        locacaoVeiculosValor: senLocVal,
        viagensValor: senViagensVal,
        viagensMedianaUf: senViagensMedianaUf,
        segurancaPrivadaValor: senSegPrivVal,
        segurancaConsultoriaValor: senSegConsVal,
        emendasCgu,
        gastoAnual: annualizedSpend,
        medianaEstado: ufMedian,
        percentualAltoRisco: realHighRisk,
        divulgacaoPct: realDivulgacao,
        curatedPillars: curated.pillars,
        curatedComplete: true,
        curatedDetails: {
          presencaPlenarioPct: curated.pillarDetails.atuacao.presencaPlenarioPct,
          presencaComissoesPct: curated.pillarDetails.atuacao.presencaComissoesPct,
          faltasJustificadasGenericas:
            curated.pillarDetails.atuacao.faltasJustificadasGenericas,
          abstencoes: curated.pillarDetails.atuacao.abstencoes,
          relatorias: curated.pillarDetails.producao.relatorias,
          projetosAprovados: curated.pillarDetails.producao.projetosAprovados,
          requerimentosFiscalizacao:
            curated.pillarDetails.producao.requerimentosFiscalizacao,
          emendasRastreaveisPct:
            curated.pillarDetails.transparencia.emendasRastreaveisPct,
          dadosGabineteAbertos:
            curated.pillarDetails.transparencia.dadosGabineteAbertos,
          auxilioMoradia: curated.pillarDetails.privilegios.auxilioMoradia,
          passaporteDiplomaticoFamiliares:
            curated.pillarDetails.privilegios.passaporteDiplomaticoFamiliares,
          auxilioMudancaReeleicao:
            curated.pillarDetails.privilegios.auxilioMudancaReeleicao,
          aposentadoriaEspecial:
            curated.pillarDetails.privilegios.aposentadoriaEspecial,
        },
      });

      items.push({
        ...withIntegrity,
        officialId: codigo,
        partido,
        uf,
        sexo,
        dataNascimento,
        idade: calculateAge(dataNascimento),
        avatarUrl: foto,
        email: info.EmailParlamentar,
        dataSource: 'curated-enriched',
        lastSyncedAt: updatedAt,
        institutionalRole,
        excludedFromRanking: scored.excludedFromRanking,
        exclusionReason: scored.exclusionReason,
        situacao: 'Exercício',
        activeDays: scored.activeDays,
        activeMonths,
        orientacoesBancada2025: orientacoesTotal,
        isPartialData: scored.isPartialData,
        partialReason: scored.partialReason,
        mandateDaysInPeriod: scored.activeDays,
        partialPillars: scored.partialPillars,
        pillars: scored.pillars,
        pillarStatuses: scored.pillarStatuses,
        pillarEffectiveWeights: scored.pillarEffectiveWeights,
        pillarBreakdowns: scored.pillarBreakdowns,
        baseObjectiveScore: scored.baseObjectiveScore,
        objectiveScore: scored.objectiveScore,
        canHighlight: scored.canHighlight,
        pillarDetails: {
          ...curated.pillarDetails,
          eficienciaGastos: {
            gastoAnual: annualizedSpend,
            gastoTotalMandato: totalSpend,
            mesesAtivos: activeMonths,
            anosReferencia: [...SYNC_YEARS],
            medianaEstado: scored.proportionalMedian,
            tetoEstado: ufCeiling,
            percentualAltoRisco: realHighRisk,
            divulgacaoPct: realDivulgacao,
            dadoParcial: false,
            categorias:
              realCategories.length > 0
                ? realCategories
                : curated.pillarDetails.eficienciaGastos.categorias,
            resumo:
              totalSpend === 0
                ? `Sem uso da cota CEAPS em ${PERIOD_YEARS_SHORT} (R$ 0).`
                : `CEAPS ${PERIOD_YEARS_SHORT}: média anual de ${fmtMoney(annualizedSpend)}/ano (total acumulado ${fmtMoney(totalSpend)} em ${activeMonths} meses ativos) vs. mediana anual de ${uf}.`,
          },
          transparencia: {
            ...curated.pillarDetails.transparencia,
            emendasRastreaveisPct:
              scored.emendasRastreaveisPct ??
              curated.pillarDetails.transparencia.emendasRastreaveisPct,
            resumo: `CEAPS ${PERIOD_YEARS_SHORT}: ${senDocPct.toFixed(1).replace('.', ',')}% com identificação fiscal${senTopPct !== undefined ? ` · maior fornecedor: ${senTopPct.toFixed(1).replace('.', ',')}%` : ''}.`,
            conformidadeAdministrativa: {
              ...curated.pillarDetails.transparencia.conformidadeAdministrativa,
              glosasDisponivel: false,
              docComprovacaoPct: senDocPct,
              topSupplierPct: senTopPct,
              topSupplierName: senTopName,
              tcuMonitorado: true,
              emendasTotal: emendasCgu?.total,
              emendasPixValor: emendasCgu?.pixValor,
              emendasPixPct: emendasCgu?.pixPct,
              emendasFonte: emendasCgu
                ? 'Portal da Transparência / CGU'
                : undefined,
            },
          },
          privilegios: {
            ...curated.pillarDetails.privilegios,
            auxilioMoradia:
              senadoHousingData?.auxilioMoradia ??
              curated.pillarDetails.privilegios.auxilioMoradia,
            segurancaPrivadaValor: Math.round(senSegPrivVal),
            imovelFuncional: senadoHousingData?.imovelFuncional,
            moradiaAuditada: Boolean(senadoHousingData),
            aposentadoriaEspecial: Boolean(senadoAposentadoriaData?.aposentadoEspecial),
            resumo: `Excesso objetivo auditado na CEAPS ${PERIOD_YEARS_SHORT} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC). Moradia e segurança exibidas em “Outros”.`,
          },
        },
        officialDetails: {
          ...curated.officialDetails,
          nomeCivil:
            info.NomeCompletoParlamentar ?? curated.officialDetails?.nomeCivil,
          totalEventos2025: detail?.votacoes,
        },
      });
      continue;
    }

    const integrity = findIntegrityRecord(
      'senado',
      codigo,
      info.NomeCompletoParlamentar,
      nome,
      uf
    );
    const integrityFactor = integrity?.factor ?? 1.0;
    const votacoesTotal = detail?.votacoes ?? 0;
    const abstencoesTotal = detail?.abstencoes ?? 0;
    const relatoriasTotal = detail?.relatorias ?? 0;
    const autoriasTotal = detail?.autorias ?? 0;

    const scored = computeUnifiedParliamentarianScores({
      casa: 'senado',
      integrityFactor,
      situacao,
      institutionalRole,
      activeDays,
      activeMonths,
      periodYears: PERIOD_YEARS,
      periodLabel: PERIOD_YEARS_SHORT,
      orientacoesBancada2025: orientacoesTotal,
      missingMandatoryPillars,
      senadoHousingData,
      senadoAposentadoriaData,
      senadoEscritorioData,
      topSupplierPct: senTopPct,
      topSupplierName: senTopName,
      docComprovacaoPct: senDocPct,
      aeronavesEmbarcacoesValor: senAeroVal,
      locacaoVeiculosValor: senLocVal,
      viagensValor: senViagensVal,
      viagensMedianaUf: senViagensMedianaUf,
      segurancaPrivadaValor: senSegPrivVal,
      segurancaConsultoriaValor: senSegConsVal,
      emendasCgu,
      votacoes2025: votacoesTotal,
      abstencoes2025: abstencoesTotal,
      relatorias2025: relatoriasTotal,
      autorias2025: autoriasTotal,
      gastoAnual: annualizedSpend,
      medianaEstado: ufMedian,
      percentualAltoRisco: realHighRisk,
      divulgacaoPct: realDivulgacao,
    });

    const h = stableHash(`sen-${codigo}`);
    const spendingIsPartial = scored.partialPillars.includes('eficienciaGastos');

    items.push({
      id: `senado-${codigo}`,
      officialId: codigo,
      nome,
      casa: 'senado',
      cargo: sexo === 'F' ? 'Senadora' : 'Senador',
      partido,
      uf,
      sexo,
      dataNascimento,
      idade: calculateAge(dataNascimento),
      votosEleicao: estimateElectionVotes(uf, 'senado', h),
      votosEstimados: true,
      mandatos: 1,
      comissaoPrincipal: 'Clique no perfil para ver comissões ativas',
      biografiaCurta: `Senador(a) por ${uf} (${partido}). Indicadores consolidados do mandato ${PERIOD_YEARS_SHORT} (${LEGISLATURA}.ª Legislatura) normalizados por ${activeMonths} mês(es) de exercício efetivo.`,
      avatarUrl: foto,
      email: info.EmailParlamentar,
      dataSource: 'official-live',
      lastSyncedAt: updatedAt,
      integrityFactor,
      integritySummary:
        integrity?.resumo ??
        'Sem registro de condenação colegiada por crime contra a Administração Pública na base pública monitorada.',
      integrityTribunal: integrity?.tribunal,
      integrityProcess: integrity?.processo,
      integritySource: integrity?.fonte,
      ...(findOngoingProceedings(
        'senado',
        codigo,
        info.NomeCompletoParlamentar,
        nome,
        uf
      ).length > 0
        ? {
            ongoingProceedings: findOngoingProceedings(
              'senado',
              codigo,
              info.NomeCompletoParlamentar,
              nome,
              uf
            ),
          }
        : {}),
      institutionalRole,
      excludedFromRanking: scored.excludedFromRanking,
      exclusionReason: scored.exclusionReason,
      situacao,
      activeDays: scored.activeDays,
      activeMonths,
      orientacoesBancada2025: orientacoesTotal,
      isPartialData: scored.isPartialData,
      partialReason: scored.partialReason,
      mandateDaysInPeriod: scored.activeDays,
      partialPillars: scored.partialPillars,
      pillars: scored.pillars,
      pillarStatuses: scored.pillarStatuses,
      pillarEffectiveWeights: scored.pillarEffectiveWeights,
      pillarBreakdowns: scored.pillarBreakdowns,
      baseObjectiveScore: scored.baseObjectiveScore,
      objectiveScore: scored.objectiveScore,
      canHighlight: scored.canHighlight,
      pillarDetails: {
        atuacao: {
          presencaPlenarioPct: Math.min(
            100,
            Math.round(45 + Math.min(votacoesTotal / activeYears, 105) * 0.5)
          ),
          presencaComissoesPct: Math.min(
            100,
            Math.round(40 + Math.min(relatoriasTotal / activeYears, 30) * 1.8)
          ),
          faltasJustificadasGenericas: 0,
          ausenciasReiteradas: scored.ausenciasReiteradas,
          abstencoes: abstencoesTotal,
          dadoParcial: scored.partialPillars.includes('atuacao'),
          resumo: `${votacoesTotal} votações nominais e ${relatoriasTotal} relatorias efetivas em ${PERIOD_YEARS_SHORT} (${abstencoesTotal} abstenções; ${activeMonths} meses ativos).`,
        },
        producao: {
          relatorias: relatoriasTotal,
          projetosAprovados: Math.min(48, Math.round(autoriasTotal * 0.1)),
          requerimentosFiscalizacao: autoriasTotal,
          dadoParcial: scored.partialPillars.includes('producao'),
          resumo: `${relatoriasTotal} relatorias e ${autoriasTotal} autorias registradas em ${PERIOD_YEARS_SHORT} (média de ${(autoriasTotal / activeYears).toFixed(1).replace('.', ',')}/ano).`,
        },
        eficienciaGastos: {
          gastoAnual: annualizedSpend,
          gastoTotalMandato: totalSpend,
          mesesAtivos: activeMonths,
          anosReferencia: [...SYNC_YEARS],
          medianaEstado: scored.proportionalMedian,
          tetoEstado: ufCeiling,
          percentualAltoRisco: realHighRisk,
          divulgacaoPct: realDivulgacao,
          dadoParcial: spendingIsPartial,
          categorias:
            realCategories.length > 0
              ? realCategories
              : [
                  {
                    categoria: spendingIsPartial
                      ? `Sem despesas CEAPS em ${PERIOD_YEARS_SHORT} (período parcial/licença)`
                      : `Sem uso de cota CEAPS registrado em ${PERIOD_YEARS_SHORT} (R$ 0)`,
                    valor: 0,
                  },
                ],
          resumo: spendingIsPartial
            ? `Dado parcial: ${scored.partialReason} — aplicado teto conservador (4,50).`
            : totalSpend === 0
              ? `Sem uso da cota CEAPS registrado em ${PERIOD_YEARS_SHORT} (R$ 0).`
              : `CEAPS ${PERIOD_YEARS_SHORT}: média anual de ${fmtMoney(annualizedSpend)}/ano (total acumulado ${fmtMoney(totalSpend)} em ${activeMonths} meses ativos) vs. mediana anual de ${uf}.`,
        },
        transparencia: {
          prestacaoContasEmDia: true,
          emendasRastreaveisPct: scored.emendasRastreaveisPct,
          dadosGabineteAbertos: true,
          dadoParcial: scored.pillarStatuses.transparencia === 'unavailable',
          conformidadeAdministrativa: {
            glosasValor: 0,
            glosasQtd: 0,
            glosasDisponivel: false,
            docComprovacaoPct: senDocPct,
            topSupplierPct: senTopPct,
            topSupplierName: senTopName,
            pendenciasTcu: false,
            tcuMonitorado: false,
            emendasTotal: emendasCgu?.total,
            emendasPixValor: emendasCgu?.pixValor,
            emendasPixPct: emendasCgu?.pixPct,
            emendasFonte: emendasCgu
              ? 'Portal da Transparência / CGU'
              : undefined,
            emendasConformidadeResumo: emendasCgu
              ? `Emendas individuais ${PERIOD_YEARS_SHORT}: ${fmtMoney(emendasCgu.total)} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% em Transferência Especial / Emendas Pix). Fonte: Portal da Transparência / CGU.`
              : `Prestação de contas verificada via CEAPS ${PERIOD_YEARS_SHORT} (${senDocPct.toFixed(1).replace('.', ',')}% com CPF/CNPJ).`,
            dadoParcial: scored.pillarStatuses.transparencia === 'unavailable',
          },
          resumo: `CEAPS ${PERIOD_YEARS_SHORT}: ${senDocPct.toFixed(1).replace('.', ',')}% com identificação fiscal${senTopPct !== undefined ? ` · maior fornecedor: ${senTopPct.toFixed(1).replace('.', ',')}%` : ''}.`,
        },
        privilegios: {
          auxilioMoradia: senadoHousingData?.auxilioMoradia ?? false,
          segurancaPrivadaValor: Math.round(senSegPrivVal),
          imovelFuncional: senadoHousingData?.imovelFuncional,
          moradiaAuditada: Boolean(senadoHousingData),
          passaporteDiplomaticoFamiliares: false,
          auxilioMudancaReeleicao: false,
          aposentadoriaEspecial: Boolean(senadoAposentadoriaData?.aposentadoEspecial),
          dadoParcial: scored.pillarStatuses.privilegios === 'unavailable',
          resumo: `Excesso objetivo auditado na CEAPS ${PERIOD_YEARS_SHORT} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC). Moradia e segurança exibidas em “Outros”.`,
        },
      },
      officialDetails: {
        nomeCivil: info.NomeCompletoParlamentar,
        totalEventos2025: votacoesTotal,
        ideologyNote: `Vetor estimado pela linha de base da bancada (${partido}). Abra o perfil para ver votações nominais e relatorias recentes.`,
      },
      ideology: getPartyBaselineIdeology(partido),
      votes: [],
    });
  }

  // Log de cruzamento em data/nameAliases.json
  const unmatchedLog: Record<string, unknown> = {
    generatedAt: updatedAt,
    anosReferencia: SYNC_YEARS,
    observacao:
      'Somente casos que continuaram sem match após normalização (nome parlamentar + nome civil + sufixos LDO 2023–2026 + aliases).',
  };
  if (senadoHousingResult.available) {
    unmatchedLog.housing = {
      metodos: matchLog.housing.methods,
      parlamentaresSemMatch: matchLog.housing.unmatched,
      nomesDaFonteSemDono: [...senadoHousingResult.map.keys()].filter(
        (k) => !matchLog.housing.consumed.has(k)
      ),
    };
  }
  if (cguEmendasResult.available) {
    unmatchedLog.emendas = {
      metodos: matchLog.emendas.methods,
      parlamentaresSemMatch: matchLog.emendas.unmatched,
      autoresDaFonteSemDono: [...cguEmendasResult.map.entries()]
        .filter(([k]) => !matchLog.emendas.consumed.has(k))
        .map(([k, v]) => ({ autor: k, totalEmpenhadoPago: v.total }))
        .sort((a, b) => b.totalEmpenhadoPago - a.totalEmpenhadoPago)
        .slice(0, 120),
    };
  }
  try {
    fs.mkdirSync(path.dirname(ALIASES_PATH), { recursive: true });
    fs.writeFileSync(
      ALIASES_PATH,
      JSON.stringify(
        { ...nameAliases.raw, aliases: nameAliases.aliases, unmatched: unmatchedLog },
        null,
        2
      ),
      'utf8'
    );
  } catch (err) {
    console.warn('   [AVISO] Não foi possível salvar data/nameAliases.json:', err);
  }

  // Transição de Legislatura (preserva snapshot-57.json histórico)
  let transitionOverrides: Record<string, MandateTransitionStatus> = {};
  try {
    if (fs.existsSync(TRANSITION_2027_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TRANSITION_2027_PATH, 'utf8')) as {
        statusPorParlamentar?: Record<string, MandateTransitionStatus>;
      };
      transitionOverrides = parsed.statusPorParlamentar ?? {};
    }
  } catch (err) {
    console.warn('   [AVISO] Erro ao ler data/transition2027.json:', err);
  }

  let archivedFrom57: Parliamentarian[] = [];
  if (LEGISLATURA >= 58) {
    let prevSnapshot: SnapshotFile | null = null;
    if (fs.existsSync(SNAPSHOT_57_PATH)) {
      prevSnapshot = JSON.parse(fs.readFileSync(SNAPSHOT_57_PATH, 'utf8')) as SnapshotFile;
    } else if (fs.existsSync(ARCHIVE_57_PATH)) {
      prevSnapshot = JSON.parse(fs.readFileSync(ARCHIVE_57_PATH, 'utf8')) as SnapshotFile;
    }
    if (prevSnapshot) {
      fs.mkdirSync(path.dirname(ARCHIVE_57_PATH), { recursive: true });
      if (!fs.existsSync(ARCHIVE_57_PATH)) {
        fs.writeFileSync(ARCHIVE_57_PATH, JSON.stringify(prevSnapshot), 'utf8');
      }
      const prevKeys = new Set(
        prevSnapshot.items
          .filter((p) => !p.isHistorical && p.officialId)
          .map((p) => `${p.casa}:${p.officialId}`)
      );
      const currentKeys = new Set(
        items.filter((p) => p.officialId).map((p) => `${p.casa}:${p.officialId}`)
      );
      for (const item of items) {
        const key = `${item.casa}:${item.officialId}`;
        item.legislatura = LEGISLATURA;
        item.mandateStatus2027 =
          transitionOverrides[key] ??
          (prevKeys.has(key)
            ? item.casa === 'senado'
              ? 'MANDATO_EM_CURSO'
              : 'REELEITO'
            : 'NOVO_MANDATO');
      }
      archivedFrom57 = prevSnapshot.items
        .filter(
          (p) => p.officialId && !currentKeys.has(`${p.casa}:${p.officialId}`)
        )
        .map((p) => ({
          ...p,
          legislatura: 57,
          mandateStatus2027: 'NAO_CONTINUA' as MandateTransitionStatus,
          isHistorical: true,
          excludedFromRanking: true,
          exclusionReason: 'MANDATO_ENCERRADO' as const,
        }));
    }
  } else {
    for (const item of items) {
      const key = `${item.casa}:${item.officialId}`;
      item.legislatura = LEGISLATURA;
      if (transitionOverrides[key]) item.mandateStatus2027 = transitionOverrides[key];
    }
  }

  const allItems = [...items, ...archivedFrom57];
  const meta: CongressCatalogMeta = {
    camaraCount: activeDeps.length,
    senadoCount: senadores.length,
    curatedCount: curatedMatchedIds.size,
    penalizedCount: allItems.filter((p) => p.integrityFactor < 1.0).length,
    ceapsLoaded: senCeapsById.size > 0,
    liveConnected: true,
    syncedAt: updatedAt,
    spendingYear: SYNC_YEARS[SYNC_YEARS.length - 1],
    yearsIncluded: [...SYNC_YEARS],
    periodLabel: formatPeriodLabel({
      spendingYear: SYNC_YEARS[SYNC_YEARS.length - 1],
      yearsIncluded: [...SYNC_YEARS],
      legislaturaAtual: LEGISLATURA,
    }),
    legislaturaAtual: LEGISLATURA,
    archivedCount: archivedFrom57.length,
  };

  const payload: SnapshotFile = { updatedAt, meta, items: allItems };

  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  fs.writeFileSync(LEG_SNAPSHOT_PATH, JSON.stringify(payload), 'utf8');

  // Regra dos 90 dias: só promove para parliamentarians-snapshot.json quando devido
  const shouldPromote =
    FORCE_PROMOTE || LEGISLATURA === transitionState.activeLegislature;
  if (shouldPromote) {
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(payload), 'utf8');
  } else {
    console.log(
      `\n   [CARÊNCIA 90 DIAS] ${path.basename(LEG_SNAPSHOT_PATH)} atualizado em segundo plano; ${path.basename(OUTPUT_PATH)} mantido na ${transitionState.activeLegislature}.ª Legislatura até ${transitionState.gracePeriodEndPtBr}.`
    );
  }

  // Relatório final
  const eligible = items.filter((p) => !p.excludedFromRanking);
  const excluded = items.filter((p) => p.excludedFromRanking);
  const eligibleScores = eligible.map((p) => p.objectiveScore).sort((a, b) => a - b);
  const mean =
    eligibleScores.reduce((acc, v) => acc + v, 0) /
    Math.max(1, eligibleScores.length);
  const med = eligibleScores[Math.floor(eligibleScores.length / 2)] ?? 0;
  const gte8 = eligibleScores.filter((v) => v >= 8).length;
  const sizeKb = Math.round(fs.statSync(LEG_SNAPSHOT_PATH).size / 1024);
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log('\n================ RELATÓRIO DE SINCRONIZAÇÃO ================');
  console.log(`Snapshot salvo      : ${LEG_SNAPSHOT_PATH} (${sizeKb} KB)`);
  console.log(`Promovido principal : ${shouldPromote ? 'SIM' : 'NÃO (carência 90 dias)'}`);
  console.log(`Período             : ${formatPeriodYearsShort(meta)} (${LEGISLATURA}.ª Legislatura)`);
  console.log(`Duração             : ${elapsed}s | updatedAt: ${updatedAt}`);
  console.log(
    `Processados         : ${items.length} (Câmara: ${meta.camaraCount} | Senado: ${meta.senadoCount})`
  );
  console.log(
    `Elegíveis (Ranking) : ${eligible.length} | Fora: ${excluded.length}`
  );
  console.log(
    `Penalizados (F<1)   : ${meta.penalizedCount}`
  );
  console.log(
    `Auxílio-Moradia     : Câmara=${housingRealCamara} | Senado=${housingRealSenado}`
  );
  console.log(
    `Emendas CGU         : Câmara=${emendasRealCamara} | Senado=${emendasRealSenado} [${cguEmendasResult.source}]`
  );
  console.log(
    `Distribuição (Eleg.): Média ${mean.toFixed(2)} | Mediana ${med.toFixed(2)} | >= 8,00: ${gte8} (${((gte8 / Math.max(1, eligible.length)) * 100).toFixed(1)}%)`
  );
  console.log(
    `Cruzamento housing  : ${JSON.stringify(matchLog.housing.methods)} | sem match: ${matchLog.housing.unmatched.length}`
  );
  console.log(
    `Cruzamento emendas  : ${JSON.stringify(matchLog.emendas.methods)} | sem match: ${matchLog.emendas.unmatched.length}`
  );
  console.log('============================================================\n');
}

main().catch((err) => {
  console.error('Erro na sincronização multi-ano SSOT:', err);
  process.exit(1);
});
