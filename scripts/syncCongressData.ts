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
import {
  NameAliasMap,
  lookupInNameMap,
  normalizeName,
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

const YEAR_ARG = process.argv.find((a) => a.startsWith('--year='));
const YEAR = Number(
  YEAR_ARG?.split('=')[1] ?? process.env.SYNC_YEAR ?? 2025
);
const LEGISLATURA = YEAR >= 2027 ? 58 : 57;
const TRANSITION_2027_PATH = path.resolve(
  process.cwd(),
  'data/transition2027.json'
);
const ARCHIVE_57_PATH = path.resolve(
  process.cwd(),
  'public/data/archive/legislatura-57.json'
);
const MAX_CONCURRENCY = 5;
const BATCH_DELAY_MS = 180;
const RETRY_BACKOFF_MS = [1000, 2000, 4000, 8000];
const DEFAULT_TIMEOUT_MS = 20000;

const CAMARA_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const CAMARA_BULK_DEPUTADOS =
  'https://dadosabertos.camara.leg.br/arquivos/deputados/json/deputados.json';
const CAMARA_CEAP_ZIP = `https://www.camara.leg.br/cotas/Ano-${YEAR}.json.zip`;
const CAMARA_EVENTOS_URL = `https://dadosabertos.camara.leg.br/arquivos/eventosPresencaDeputados/json/eventosPresencaDeputados-${YEAR}.json`;
const CAMARA_VOTACOES_URL = `https://dadosabertos.camara.leg.br/arquivos/votacoesVotos/json/votacoesVotos-${YEAR}.json`;
const CAMARA_ORIENTACOES_URL = `https://dadosabertos.camara.leg.br/arquivos/votacoesOrientacoes/json/votacoesOrientacoes-${YEAR}.json`;
const CAMARA_AUTORES_URL = `https://dadosabertos.camara.leg.br/arquivos/proposicoesAutores/json/proposicoesAutores-${YEAR}.json`;

const SENADO_BASE = 'https://legis.senado.leg.br/dadosabertos';
const SENADO_CEAPS_URL = `https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps/${YEAR}`;
const SENADO_HOUSING_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais';
const SENADO_APOSENTADOS_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/aposentados';
const SENADO_APOSENTADOS_IPC_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/aposentados-ipc';
const SENADO_ESCRITORIOS_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/escritorios-apoio';
const CAMARA_FUNCIONARIOS_URL =
  'https://dadosabertos.camara.leg.br/arquivos/funcionarios/json/funcionarios.json';

const CGU_EMENDAS_API_URL =
  'https://api.portaldatransparencia.gov.br/api-de-dados/emendas';
const CGU_EMENDAS_ZIP_URL =
  'https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/emendas-parlamentares/EmendasParlamentares.zip';
const CGU_CACHE_DIR = path.join(os.tmpdir(), 'congresso-em-numeros-cache');
const CGU_CACHE_ZIP_PATH = path.join(CGU_CACHE_DIR, 'EmendasParlamentares.zip');
const CGU_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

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
        `Expand-Archive -Path '${zipPath}' -DestinationPath '${destDir}' -Force`,
      ],
      { stdio: 'pipe' }
    );
  } else {
    execFileSync('unzip', ['-o', zipPath, '-d', destDir], { stdio: 'pipe' });
  }
}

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
        if (!key) continue;
        if (!map.has(key)) {
          map.set(key, (row.tipo ?? 'IPC/PSSC').trim());
        }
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
    if (text.trimStart().startsWith('<')) {
      throw new Error('resposta HTML inesperada');
    }
    const parsed = JSON.parse(text) as {
      data?: Array<{
        parlamentar?: { nome?: string; estado?: string };
        setor?: { endereco?: string; nome?: string };
      }>;
    };
    const rows = Array.isArray(parsed?.data) ? parsed.data : [];
    for (const row of rows) {
      const key = normalizeName(row.parlamentar?.nome ?? '');
      if (!key) continue;
      const cur = map.get(key) ?? { quantidade: 0, cidades: [] };
      cur.quantidade += 1;
      const addr = (row.setor?.endereco ?? '').replace(/\.$/, '').trim();
      if (addr && !cur.cidades.includes(addr)) {
        cur.cidades.push(addr);
      }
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
      detalhe: `HTTP ${httpRes.status} · ${contentType} · ${rows.length} registros (JSON válido)`,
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
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `   [AVISO] API de Auxílio-Moradia do Senado indisponível (${msg}). Itens permanecerão como status='missing'.`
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
    const pixPct = Math.round(Math.min(100, (agg.pixValor / total) * 100) * 10) / 10;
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
  apiKey: string
): Promise<Map<string, CguEmendasAgg>> {
  const rawMap = new Map<
    string,
    { empenhado: number; pago: number; pixValor: number }
  >();
  let page = 1;
  const maxPages = 60;
  while (page <= maxPages) {
    const url = `${CGU_EMENDAS_API_URL}?ano=${YEAR}&pagina=${page}`;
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
          throw new Error(`HTTP ${r.status} em CGU API página ${page}`);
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
      const authorKey = normalizeName(row.nomeAutor ?? '');
      if (!authorKey) continue;
      const empenhado = parsePtBrNumber(row.valorEmpenhado);
      const pago = parsePtBrNumber(row.valorPago);
      const baseVal = empenhado > 0 ? empenhado : pago;
      if (baseVal <= 0) continue;
      const isPix =
        tipoNorm.includes('transferencia especial') ||
        tipoNorm.includes('transferencias especiais');

      const agg = rawMap.get(authorKey) ?? { empenhado: 0, pago: 0, pixValor: 0 };
      agg.empenhado += empenhado;
      agg.pago += pago;
      if (isPix) agg.pixValor += baseVal;
      rawMap.set(authorKey, agg);
    }

    if (rows.length < 15) break;
    page += 1;
    await sleep(120);
  }
  return finalizeEmendasMap(rawMap);
}

async function fetchCguEmendasMap(): Promise<{
  available: boolean;
  source: 'api' | 'csv' | 'none';
  map: Map<string, CguEmendasAgg>;
}> {
  const apiKey = process.env.TRANSPARENCIA_API_KEY?.trim();
  if (apiKey) {
    try {
      console.log('   Consultando Emendas 2025 via API Portal da Transparência (TRANSPARENCIA_API_KEY)...');
      const map = await fetchCguEmendasFromApi(apiKey);
      if (map.size > 0) {
        return { available: true, source: 'api', map };
      }
      console.warn('   [AVISO] API Portal da Transparência retornou vazio; tentando download em lote (CSV)...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `   [AVISO] API Portal da Transparência falhou (${msg}); tentando download em lote (CSV)...`
      );
    }
  }

  // Download em lote (CSV consolidado do Portal da Transparência / CGU)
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
      console.log('   Reutilizando cache temporário local de EmendasParlamentares.zip (< 6h)...');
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
        throw new Error(
          `download CGU não é um ZIP válido (content-type=${zipContentType})`
        );
      }
      fs.writeFileSync(CGU_CACHE_ZIP_PATH, buf);
    }

    extractZip(CGU_CACHE_ZIP_PATH, tmpExtractDir);
    const csvName = fs
      .readdirSync(tmpExtractDir)
      .find((f) => f.toLowerCase() === 'emendasparlamentares.csv');
    if (!csvName) {
      throw new Error('EmendasParlamentares.csv não encontrado dentro do zip CGU');
    }

    const csvText = fs.readFileSync(path.join(tmpExtractDir, csvName), 'latin1');
    const lines = csvText.split(/\r?\n/);
    if (!(lines[0] ?? '').includes('Ano da Emenda')) {
      throw new Error('CSV de emendas com cabeçalho inesperado (possível página de erro)');
    }
    const rawMap = new Map<
      string,
      { empenhado: number; pago: number; pixValor: number }
    >();
    const yearStr = String(YEAR);

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line) {
        const ym = line.match(/^"[^"]*";"(\d{4})"/);
        if (ym) bumpYear('Emendas CGU (CSV, multi-ano)', ym[1]);
      }
      if (!line || !line.includes(`"${yearStr}"`)) continue;
      const cols = splitSemicolonCsvLine(line);
      if (cols[1] !== yearStr) continue;

      const tipoNorm = (cols[2] ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!tipoNorm.includes('emenda individual')) continue;

      const authorKey = normalizeName(cols[4] ?? '');
      if (!authorKey || authorKey === 'sem informacao') continue;

      const empenhado = parsePtBrNumber(cols[23]);
      const pago = parsePtBrNumber(cols[25]);
      const baseVal = empenhado > 0 ? empenhado : pago;
      if (baseVal <= 0) continue;

      const isPix =
        tipoNorm.includes('transferencia especial') ||
        tipoNorm.includes('transferencias especiais');

      const agg = rawMap.get(authorKey) ?? { empenhado: 0, pago: 0, pixValor: 0 };
      agg.empenhado += empenhado;
      agg.pago += pago;
      if (isPix) agg.pixValor += baseVal;
      rawMap.set(authorKey, agg);
    }

    const map = finalizeEmendasMap(rawMap);
    return { available: map.size > 0, source: 'csv', map };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `   [AVISO] Download/leitura de Emendas do Portal da Transparência indisponível (${msg}). Itens permanecerão como status='missing'.`
    );
    return { available: false, source: 'none', map: new Map() };
  } finally {
    fs.rmSync(tmpExtractDir, { recursive: true, force: true });
  }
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

// ---------- Aliases manuais, log de cruzamento e verificação de fontes ----------

const ALIASES_PATH = path.resolve(process.cwd(), 'data/nameAliases.json');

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

const OUTPUT_PATH = path.resolve(
  process.cwd(),
  'public/data/parliamentarians-snapshot.json'
);

const HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'CongressoEmNumeros-SSOT-Sync/3.1',
};

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

interface SnapshotFile {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

interface ActivitySpan {
  minMs: number;
  maxMs: number;
}

function recordDate(
  map: Map<number, ActivitySpan>,
  id: number,
  dateStr?: string | null
) {
  if (!dateStr) return;
  const ms = Date.parse(String(dateStr));
  if (!Number.isFinite(ms)) return;
  const y = new Date(ms).getUTCFullYear();
  if (y !== YEAR) return;
  const cur = map.get(id);
  if (!cur) {
    map.set(id, { minMs: ms, maxMs: ms });
  } else {
    if (ms < cur.minMs) cur.minMs = ms;
    if (ms > cur.maxMs) cur.maxMs = ms;
  }
}

function computeSpanDays(span?: ActivitySpan): number {
  if (!span) return 0;
  return Math.max(1, Math.round((span.maxMs - span.minMs) / 86400000) + 1);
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
      if (attempt === maxAttempts - 1) {
        throw err;
      }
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

async function downloadAndUnzipCamaraCeap(): Promise<Record<string, unknown>[]> {
  console.log('1/7 Baixando CEAP 2025 em lote da Câmara (zip anual)...');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ceap-ssot-'));
  const zipPath = path.join(tmpDir, `Ano-${YEAR}.json.zip`);
  try {
    const res = await fetchWithRetry(CAMARA_CEAP_ZIP, {
      timeoutMs: 90000,
      maxAttempts: 4,
      label: `CEAP-${YEAR}.zip`,
    });
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(zipPath, buf);

    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -Path '${zipPath}' -DestinationPath '${tmpDir}' -Force`,
        ],
        { stdio: 'pipe' }
      );
    } else {
      execFileSync('unzip', ['-o', zipPath, '-d', tmpDir], { stdio: 'pipe' });
    }

    const jsonFile = fs
      .readdirSync(tmpDir)
      .find((f) => f.toLowerCase().endsWith('.json'));
    if (!jsonFile) throw new Error('JSON não encontrado dentro do zip CEAP');

    const rawText = fs.readFileSync(path.join(tmpDir, jsonFile), 'utf8');
    const parsed = JSON.parse(rawText) as
      | Record<string, unknown>[]
      | { dados?: Record<string, unknown>[] };
    return Array.isArray(parsed) ? parsed : parsed.dados ?? [];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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

function getTopSupplierStats(
  bySupplier: Record<string, { val: number; name: string }>,
  total: number
): { topSupplierPct: number | undefined; topSupplierName: string | undefined } {
  if (total <= 0) {
    return { topSupplierPct: undefined, topSupplierName: undefined };
  }
  let topVal = 0;
  let topName: string | undefined;
  for (const entry of Object.values(bySupplier)) {
    if (entry.val > topVal) {
      topVal = entry.val;
      topName = entry.name;
    }
  }
  if (topVal <= 0) {
    return { topSupplierPct: undefined, topSupplierName: undefined };
  }
  return {
    topSupplierPct: Math.round((topVal / total) * 1000) / 10,
    topSupplierName: topName,
  };
}

interface SenatorFetchResult {
  cod: number;
  dataNascimento?: string;
  votacoes2025: number;
  abstencoes2025: number;
  relatorias2025: number;
  autorias2025: number;
  isSenatePresident: boolean;
  failedEndpoints: string[];
  voteDates: string[];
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

function applyIntegrityRecord(raw: ParliamentarianRaw): ParliamentarianRaw {
  const record = findIntegrityRecord(raw.casa, raw.officialId);
  if (!record) return raw;
  return {
    ...raw,
    integrityFactor: record.factor,
    integritySummary: record.resumo,
    integrityTribunal: record.tribunal,
    integrityProcess: record.processo,
    integritySource: record.fonte,
  };
}

async function fetchSenatorBundle(
  cod: number,
  checkMesa: boolean
): Promise<SenatorFetchResult> {
  const [det, vot, rel, aut, com] = await Promise.allSettled([
    fetchJsonWithRetry<{
      DetalheParlamentar?: {
        Parlamentar?: {
          DadosBasicosParlamentar?: { DataNascimento?: string };
        };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}.json`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/detalhe`
    ),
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
      `${SENADO_BASE}/senador/${cod}/votacoes.json?ano=${YEAR}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/votacoes`
    ),
    fetchJsonWithRetry<{
      MateriasRelatoriaParlamentar?: {
        Parlamentar?: { Relatorias?: { Relatoria?: unknown } };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}/relatorias.json?ano=${YEAR}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/relatorias`
    ),
    fetchJsonWithRetry<{
      MateriasAutoriaParlamentar?: {
        Parlamentar?: { Autorias?: { Autoria?: unknown } };
      };
    }>(
      `${SENADO_BASE}/senador/${cod}/autorias.json?ano=${YEAR}`,
      DEFAULT_TIMEOUT_MS,
      `senado/${cod}/autorias`
    ),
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

  const failedEndpoints: string[] = [];
  let dataNascimento: string | undefined;
  if (det.status === 'fulfilled') {
    dataNascimento =
      det.value.DetalheParlamentar?.Parlamentar?.DadosBasicosParlamentar
        ?.DataNascimento;
  } else {
    failedEndpoints.push('detalhe');
  }

  let votacoes2025 = 0;
  let abstencoes2025 = 0;
  const voteDates: string[] = [];
  if (vot.status === 'fulfilled') {
    const rawV = vot.value.VotacaoParlamentar?.Parlamentar?.Votacoes?.Votacao;
    const arr = Array.isArray(rawV) ? rawV : rawV ? [rawV] : [];
    votacoes2025 = arr.length;
    for (const v of arr) {
      if (String(v.SiglaDescricaoVoto ?? '').toUpperCase().includes('ABST')) {
        abstencoes2025 += 1;
      }
      if (v.SessaoPlenaria?.DataSessao) {
        voteDates.push(v.SessaoPlenaria.DataSessao);
      }
    }
  } else {
    failedEndpoints.push('votacoes');
  }

  let relatorias2025 = 0;
  if (rel.status === 'fulfilled') {
    const rawR =
      rel.value.MateriasRelatoriaParlamentar?.Parlamentar?.Relatorias?.Relatoria;
    relatorias2025 = Array.isArray(rawR) ? rawR.length : rawR ? 1 : 0;
  } else {
    failedEndpoints.push('relatorias');
  }

  let autorias2025 = 0;
  if (aut.status === 'fulfilled') {
    const rawA =
      aut.value.MateriasAutoriaParlamentar?.Parlamentar?.Autorias?.Autoria;
    autorias2025 = Array.isArray(rawA) ? rawA.length : rawA ? 1 : 0;
  } else {
    failedEndpoints.push('autorias');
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

  return {
    cod,
    dataNascimento,
    votacoes2025,
    abstencoes2025,
    relatorias2025,
    autorias2025,
    isSenatePresident,
    failedEndpoints,
    voteDates,
  };
}

async function main() {
  const startedAt = Date.now();
  const updatedAt = new Date().toISOString();
  console.log(
    '=== Congresso em Números — Sync SSOT (Institucional + Proporcional) ==='
  );

  // 1. Câmara: lista ativa + bio em lote + Mesa Diretora + CEAP 2025 zip
  const [camaraListRes, camaraBulkRes, camaraMesaRes, ceapRows] =
    await Promise.all([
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
      downloadAndUnzipCamaraCeap(),
    ]);

  const activeDeps = camaraListRes.dados ?? [];
  const activeDepIds = new Set(activeDeps.map((d) => Number(d.id)));
  const depUfMap = new Map(activeDeps.map((d) => [Number(d.id), d.siglaUf]));
  const depIdByName = new Map(
    activeDeps.map((d) => [normalizeName(d.nome), Number(d.id)])
  );

  // Detecta Presidente da Câmara pela Mesa Diretora oficial (órgão 4)
  const camaraPresidentEntry = (camaraMesaRes.dados ?? []).find(
    (m) => !m.dataFim && /^presidente$/i.test(String(m.titulo ?? '').trim())
  );
  const camaraPresidentId = camaraPresidentEntry?.id ?? null;
  if (camaraPresidentEntry) {
    console.log(
      `   Mesa Câmara: Presidente detectado -> ${camaraPresidentEntry.nome} (id=${camaraPresidentId})`
    );
  }

  const camaraSpanById = new Map<number, ActivitySpan>();
  const camaraBioById = new Map<
    number,
    { sexo?: GenderType; dataNascimento?: string; nomeCivil?: string }
  >();
  for (const item of camaraBulkRes.dados ?? []) {
    const m = item.uri?.match(/\/deputados\/(\d+)$/);
    if (!m) continue;
    const depId = Number(m[1]);
    const sexo: GenderType | undefined =
      item.siglaSexo === 'F' ? 'F' : item.siglaSexo === 'M' ? 'M' : undefined;
    camaraBioById.set(depId, {
      sexo,
      dataNascimento: item.dataNascimento,
      nomeCivil: item.nomeCivil,
    });
  }

  console.log(
    `   Câmara: ${activeDeps.length} deputados ativos | ${ceapRows.length} notas CEAP ${YEAR}`
  );

  const camaraCeapById = new Map<
    number,
    {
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
  >();

  for (const row of ceapRows) {
    bumpYear('CEAP Câmara', row.ano ?? row.numAno ?? row.dataEmissao);
    let depId = Number(row.ideCadastro ?? row.idDeputado ?? 0);
    if (!activeDepIds.has(depId)) {
      depId =
        depIdByName.get(normalizeName(String(row.nomeParlamentar ?? ''))) ?? 0;
    }
    if (!depId || !activeDepIds.has(depId)) continue;

    recordDate(
      camaraSpanById,
      depId,
      String(row.dataEmissao ?? row.datEmissao ?? '')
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

    const agg = camaraCeapById.get(depId) ?? {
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
    if (normTipo.includes('SEGURANCA')) {
      agg.segurancaPrivada += val;
    }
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
    if (rawCnpj.length > 0 || rawDoc.length > 0) {
      agg.docValidCount += 1;
    }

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

    camaraCeapById.set(depId, agg);
  }

  const camaraTotalsByUf = new Map<string, number[]>();
  const camaraViagensByUf = new Map<string, number[]>();
  const allCamaraTotals: number[] = [];
  const allCamaraViagens: number[] = [];
  for (const [depId, agg] of camaraCeapById.entries()) {
    const uf = depUfMap.get(depId) ?? 'SP';
    allCamaraTotals.push(agg.total);
    allCamaraViagens.push(agg.viagens);
    const list = camaraTotalsByUf.get(uf) ?? [];
    list.push(agg.total);
    camaraTotalsByUf.set(uf, list);
    const vList = camaraViagensByUf.get(uf) ?? [];
    vList.push(agg.viagens);
    camaraViagensByUf.set(uf, vList);
  }
  const camaraGlobalMedian = computeMedian(allCamaraTotals) || 400000;
  const camaraGlobalViagensMedian = computeMedian(allCamaraViagens) || 60000;
  const camaraMedianByUf: Record<string, number> = {};
  const camaraViagensMedianByUf: Record<string, number> = {};
  for (const [uf, vals] of camaraTotalsByUf.entries()) {
    camaraMedianByUf[uf] = computeMedian(vals);
  }
  for (const [uf, vals] of camaraViagensByUf.entries()) {
    camaraViagensMedianByUf[uf] = computeMedian(vals);
  }

  // 2. Câmara bulk: eventosPresencaDeputados-2025.json
  console.log('2/7 Baixando presenças em eventos 2025 da Câmara (bulk)...');
  const eventosRes = await fetchJsonWithRetry<{
    dados?: { idDeputado?: number; dataHoraInicio?: string }[];
  }>(CAMARA_EVENTOS_URL, 60000, 'camara/bulk/eventosPresencaDeputados-2025');
  const camaraEventosById = new Map<number, number>();
  for (const ev of eventosRes.dados ?? []) {
    bumpYear('Eventos/Presenças Câmara', ev.dataHoraInicio);
    const depId = Number(ev.idDeputado ?? 0);
    if (!depId || !activeDepIds.has(depId)) continue;
    camaraEventosById.set(depId, (camaraEventosById.get(depId) ?? 0) + 1);
    recordDate(camaraSpanById, depId, ev.dataHoraInicio);
  }

  // 3. Câmara bulk: votacoesVotos-2025.json + votacoesOrientacoes-2025.json
  console.log(
    '3/7 Baixando votações nominais e orientações de bancada 2025 da Câmara (bulk)...'
  );
  const [votacoesRes, orientacoesRes] = await Promise.all([
    fetchJsonWithRetry<{
      dados?: {
        dataHoraVoto?: string;
        voto?: string;
        deputado_?: { id?: string | number };
      }[];
    }>(CAMARA_VOTACOES_URL, 90000, 'camara/bulk/votacoesVotos-2025'),
    fetchJsonWithRetry<{
      dados?: { siglaBancada?: string }[];
    }>(CAMARA_ORIENTACOES_URL, 60000, 'camara/bulk/votacoesOrientacoes-2025'),
  ]);

  const camaraVotosById = new Map<number, number>();
  const camaraAbstById = new Map<number, number>();
  for (const v of votacoesRes.dados ?? []) {
    bumpYear('Votações nominais Câmara', v.dataHoraVoto);
    const depId = Number(v.deputado_?.id ?? 0);
    if (!depId || !activeDepIds.has(depId)) continue;
    camaraVotosById.set(depId, (camaraVotosById.get(depId) ?? 0) + 1);
    if (String(v.voto ?? '').toLowerCase().includes('absten')) {
      camaraAbstById.set(depId, (camaraAbstById.get(depId) ?? 0) + 1);
    }
    recordDate(camaraSpanById, depId, v.dataHoraVoto);
  }

  const orientacoesByRole: Record<string, number> = {
    LIDER_GOVERNO: 0,
    LIDER_OPOSICAO: 0,
    LIDER_MAIORIA: 0,
    LIDER_MINORIA: 0,
  };
  for (const o of orientacoesRes.dados ?? []) {
    const norm = String(o.siglaBancada ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (norm === 'governo') orientacoesByRole.LIDER_GOVERNO += 1;
    else if (norm === 'oposicao') orientacoesByRole.LIDER_OPOSICAO += 1;
    else if (norm === 'maioria') orientacoesByRole.LIDER_MAIORIA += 1;
    else if (norm === 'minoria') orientacoesByRole.LIDER_MINORIA += 1;
  }

  // 4. Câmara bulk: proposicoesAutores-2025.json
  console.log('4/7 Baixando proposições/autorias 2025 da Câmara (bulk)...');
  const autoresRes = await fetchJsonWithRetry<{
    dados?: { idDeputadoAutor?: number }[];
  }>(CAMARA_AUTORES_URL, 90000, 'camara/bulk/proposicoesAutores-2025');
  const camaraPropsById = new Map<number, number>();
  for (const a of autoresRes.dados ?? []) {
    const depId = Number(a.idDeputadoAutor ?? 0);
    if (!depId || !activeDepIds.has(depId)) continue;
    camaraPropsById.set(depId, (camaraPropsById.get(depId) ?? 0) + 1);
  }

  // 5. Senado: lista ativa + lideranças oficiais + afastados + CEAPS 2025
  console.log(
    '5/7 Baixando Senado (81 senadores, lideranças oficiais, afastados e CEAPS 2025)...'
  );
  const [senadoListRes, senadoLidRes, senadoAfastRes, senadoCeapsRows] =
    await Promise.all([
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
      }>(
        `${SENADO_BASE}/senador/lista/afastados.json`,
        30000,
        'senado/lista/afastados'
      ),
      fetchJsonWithRetry<CeapsRow[]>(
        SENADO_CEAPS_URL,
        60000,
        `senado/ceaps/${YEAR}`
      ),
    ]);

  // Mapeia lideranças oficiais (Governo, Oposição, Maioria, Minoria) para Câmara e Senado
  const senRoleById = new Map<number, InstitutionalRole>();
  const camRoleById = new Map<number, InstitutionalRole>();
  if (camaraPresidentId) {
    camRoleById.set(camaraPresidentId, 'PRESIDENTE_CAMARA');
  }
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
      if (depId && !camRoleById.has(depId)) {
        camRoleById.set(depId, role);
      }
    }
  }

  // Mapeia senadores licenciados para o Executivo (se constarem em afastados)
  const senLicensedExecIds = new Set<number>();
  const afastados =
    senadoAfastRes.AfastamentoAtual?.Parlamentares?.Parlamentar ?? [];
  for (const af of afastados) {
    const cod = Number(af.IdentificacaoParlamentar?.CodigoParlamentar);
    if (!Number.isFinite(cod)) continue;
    const rawEx = af.Mandato?.Exercicios?.Exercicio;
    const exArr = Array.isArray(rawEx) ? rawEx : rawEx ? [rawEx] : [];
    const isExec = exArr.some((ex) =>
      /ministro|secret[aá]rio|executivo|cargo/i.test(
        String(ex.DescricaoCausaAfastamento ?? '')
      )
    );
    if (isExec) senLicensedExecIds.add(cod);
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
      String(s.IdentificacaoParlamentar?.MembroMesa ?? '').toLowerCase() ===
      'sim'
    ) {
      senMesaSet.add(cod);
    }
  }

  const senSpanById = new Map<number, ActivitySpan>();
  const senCeapsById = new Map<
    number,
    {
      total: number;
      highRisk: number;
      divulgacao: number;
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
  >();

  for (const row of Array.isArray(senadoCeapsRows) ? senadoCeapsRows : []) {
    bumpYear('CEAPS Senado', row.ano ?? row.data);
    const cod = Number(row.codSenador);
    const val = Number(row.valorReembolsado ?? 0);
    if (!Number.isFinite(cod) || !Number.isFinite(val) || val <= 0) continue;

    if (row.data) {
      recordDate(senSpanById, cod, row.data);
    } else if (row.mes && row.mes >= 1 && row.mes <= 12) {
      const mm = String(row.mes).padStart(2, '0');
      recordDate(senSpanById, cod, `${YEAR}-${mm}-15`);
    }

    const tipo = row.tipoDespesa ?? 'Outras despesas';
    const normTipo = tipo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    const agg = senCeapsById.get(cod) ?? {
      total: 0,
      highRisk: 0,
      divulgacao: 0,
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
    agg.total += val;
    agg.byCat[tipo] = (agg.byCat[tipo] ?? 0) + val;
    if (isHighRiskExpenseType(tipo, 'senado')) agg.highRisk += val;
    if (normTipo.includes('DIVULGACAO')) agg.divulgacao += val;
    if (normTipo.includes('AERONAVE') || normTipo.includes('EMBARCACA')) {
      agg.aeronavesEmbarcacoes += val;
    }
    if (normTipo.includes('LOCOMOCAO')) {
      agg.locacaoVeiculos += val;
    }
    if (normTipo.includes('PASSAGENS')) {
      agg.viagens += val;
    }
    if (normTipo.includes('SEGURANCA')) {
      agg.segurancaPrivada += val;
    }
    if (normTipo.includes('SEGURANCA') || normTipo.includes('CONSULTORIA')) {
      agg.segurancaConsultoria += val;
    }

    const rawCnpj = String(row.cpfCnpj ?? '').trim();
    const rawDoc = String(row.documento ?? '').trim();
    agg.docCount += 1;
    if (rawCnpj.length > 0 || rawDoc.length > 0) {
      agg.docValidCount += 1;
    }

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

    senCeapsById.set(cod, agg);
  }

  const senTotalsByUf = new Map<string, number[]>();
  const senViagensByUf = new Map<string, number[]>();
  const allSenTotals: number[] = [];
  const allSenViagens: number[] = [];
  for (const [cod, agg] of senCeapsById.entries()) {
    const uf = senUfMap.get(cod) ?? 'DF';
    allSenTotals.push(agg.total);
    allSenViagens.push(agg.viagens);
    const list = senTotalsByUf.get(uf) ?? [];
    list.push(agg.total);
    senTotalsByUf.set(uf, list);
    const vList = senViagensByUf.get(uf) ?? [];
    vList.push(agg.viagens);
    senViagensByUf.set(uf, vList);
  }
  const senGlobalMedian = computeMedian(allSenTotals) || 400000;
  const senGlobalViagensMedian = computeMedian(allSenViagens) || 60000;
  const senMedianByUf: Record<string, number> = {};
  const senViagensMedianByUf: Record<string, number> = {};
  for (const [uf, vals] of senTotalsByUf.entries()) {
    const rawUf = computeMedian(vals);
    senMedianByUf[uf] = Math.round(0.65 * senGlobalMedian + 0.35 * rawUf);
  }
  for (const [uf, vals] of senViagensByUf.entries()) {
    const rawUf = computeMedian(vals);
    senViagensMedianByUf[uf] = Math.round(
      0.65 * senGlobalViagensMedian + 0.35 * rawUf
    );
  }

  // 6. Senado: 1ª passada + 2ª passada automática para IDs com falha
  console.log(
    `6/7 Buscando dados legislativos dos ${senIds.length} senadores (concorrência máx. ${MAX_CONCURRENCY})...`
  );
  const firstPass = await runWithConcurrency(
    senIds,
    MAX_CONCURRENCY,
    BATCH_DELAY_MS,
    (cod) => fetchSenatorBundle(cod, senMesaSet.has(cod))
  );
  const senDetailById = new Map<number, SenatorFetchResult>(
    firstPass.map((r) => [r.cod, r])
  );

  const failedFirstPassIds = firstPass
    .filter((r) => r.failedEndpoints.length > 0)
    .map((r) => r.cod);

  if (failedFirstPassIds.length > 0) {
    console.log(
      `   2ª passada para ${failedFirstPassIds.length} senador(es) com falha parcial: [${failedFirstPassIds.join(', ')}]`
    );
    const secondPass = await runWithConcurrency(
      failedFirstPassIds,
      2,
      400,
      (cod) => fetchSenatorBundle(cod, senMesaSet.has(cod))
    );
    for (const r of secondPass) {
      const prev = senDetailById.get(r.cod);
      senDetailById.set(r.cod, {
        cod: r.cod,
        dataNascimento: r.dataNascimento ?? prev?.dataNascimento,
        votacoes2025: r.failedEndpoints.includes('votacoes')
          ? prev?.votacoes2025 ?? 0
          : r.votacoes2025,
        abstencoes2025: r.failedEndpoints.includes('votacoes')
          ? prev?.abstencoes2025 ?? 0
          : r.abstencoes2025,
        relatorias2025: r.failedEndpoints.includes('relatorias')
          ? prev?.relatorias2025 ?? 0
          : r.relatorias2025,
        autorias2025: r.failedEndpoints.includes('autorias')
          ? prev?.autorias2025 ?? 0
          : r.autorias2025,
        isSenatePresident: r.isSenatePresident || Boolean(prev?.isSenatePresident),
        failedEndpoints: r.failedEndpoints,
        voteDates: r.voteDates.length > 0 ? r.voteDates : prev?.voteDates ?? [],
      });
    }
  }

  for (const det of senDetailById.values()) {
    for (const dt of det.voteDates) {
      recordDate(senSpanById, det.cod, dt);
    }
    if (det.isSenatePresident) {
      senRoleById.set(det.cod, 'PRESIDENTE_SENADO');
    }
  }

  // 7. Verifica situação/licença oficial na Câmara apenas para os deputados com < 90 dias ativos em 2025
  const shortCamDepIds = activeDeps
    .map((d) => Number(d.id))
    .filter((id) => computeSpanDays(camaraSpanById.get(id)) < 90);

  console.log(
    `7/9 Auditando histórico de licenças para ${shortCamDepIds.length} deputado(s) com < 90 dias em ${YEAR}...`
  );
  const camSituacaoById = new Map<number, string>();
  await runWithConcurrency(
    shortCamDepIds,
    MAX_CONCURRENCY,
    BATCH_DELAY_MS,
    async (depId) => {
      try {
        const hist = await fetchJsonWithRetry<{
          dados?: {
            dataHora?: string;
            situacao?: string;
            descricaoStatus?: string;
          }[];
        }>(
          `${CAMARA_BASE}/deputados/${depId}/historico`,
          15000,
          `camara/${depId}/historico`
        );
        const entries = hist.dados ?? [];
        const hadExecLicenseInYear = entries.some((e) => {
          const desc = String(e.descricaoStatus ?? '');
          const sit = String(e.situacao ?? '');
          const dt = String(e.dataHora ?? '');
          return (
            (dt.startsWith(String(YEAR)) || dt.startsWith(String(YEAR - 1))) &&
            (/afastamento.*cargo|ministro|secret[aá]rio|licen[çc]a/i.test(desc) ||
              (sit && sit !== 'Exercício'))
          );
        });
        if (hadExecLicenseInYear) {
          camSituacaoById.set(depId, 'Licenciado');
        }
      } catch {
        // Mantém fallback por activeDays < 90
      }
    }
  );

  // 8. Senado Auxílio-Moradia e Imóvel Funcional (API Administrativa)
  console.log(
    '8/9 Buscando Auxílio-Moradia e Imóveis Funcionais do Senado (API Administrativa)...'
  );
  const senadoHousingResult = await fetchSenadoHousingMap();
  console.log(
    senadoHousingResult.available
      ? `   Auxílio-Moradia/Imóvel Funcional: ${senadoHousingResult.map.size} registros carregados.`
      : '   Auxílio-Moradia/Imóvel Funcional: indisponível nesta execução.'
  );

  // 9. Portal da Transparência / CGU — Emendas Parlamentares 2025
  console.log(
    `9/10 Integrando Emendas Parlamentares ${YEAR} (Portal da Transparência / CGU)...`
  );
  const cguEmendasResult = await fetchCguEmendasMap();
  console.log(
    cguEmendasResult.available
      ? `   Emendas CGU (${cguEmendasResult.source.toUpperCase()}): ${cguEmendasResult.map.size} autores individuais agregados em ${YEAR}.`
      : '   Emendas CGU: indisponíveis nesta execução.'
  );

  // 10. Novas APIs oficiais abertas: Senado Aposentadoria/IPC, Senado Escritórios de Apoio e Câmara Funcionários
  console.log(
    '10/10 Integrando APIs adicionais (Senado Aposentados/IPC, Escritórios de Apoio e Câmara Gabinetes)...'
  );
  const [
    senadoAposentadosResult,
    senadoEscritoriosResult,
    camaraGabineteAberto,
  ] = await Promise.all([
    fetchSenadoAposentadosMap(),
    fetchSenadoEscritoriosMap(),
    checkCamaraFuncionariosOpenData(),
  ]);
  console.log(
    `   Senado Aposentados/IPC: ${senadoAposentadosResult.available ? `${senadoAposentadosResult.map.size} registros` : 'indisponível'} | Escritórios de Apoio: ${senadoEscritoriosResult.available ? `${senadoEscritoriosResult.map.size} senadores` : 'indisponível'} | Câmara Gabinetes: ${camaraGabineteAberto ? 'ativo' : 'indisponível'}`
  );

  // Contadores de cobertura real para o relatório final
  let housingRealCamara = 0;
  let housingRealSenado = 0;
  let emendasRealCamara = 0;
  let emendasRealSenado = 0;

  // Index curated records
  const curatedByKey = new Map<string, ParliamentarianRaw>();
  const curatedMatchedIds = new Set<string>();
  for (const raw of MOCK_PARLIAMENTARIANS) {
    if (raw.isIllustrative) continue;
    curatedByKey.set(`${raw.casa}:${normalizeName(raw.nome)}`, raw);
  }

  const items: Parliamentarian[] = [];

  // Process all 513 Câmara deputies
  for (const dep of activeDeps) {
    const id = Number(dep.id);
    const uf = dep.siglaUf || 'SP';
    const partido = dep.siglaPartido || 'S/P';
    const foto = toHttpsUrl(dep.urlFoto);
    const bio = camaraBioById.get(id);
    const curated = curatedByKey.get(`camara:${normalizeName(dep.nome)}`);
    const institutionalRole: InstitutionalRole = camRoleById.get(id) ?? null;
    const situacao = camSituacaoById.get(id) ?? 'Exercício';
    const orientacoesBancada2025 =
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

    const realSpend = ceap ? Math.round(ceap.total) : 0;
    const refMedian =
      camaraMedianByUf[uf] ??
      STATE_CEAP_MEDIAN_ESTIMATE[uf] ??
      camaraGlobalMedian;
    const ufCeiling = STATE_CEAP_CEILING[uf] ?? Math.round(refMedian * 1.25);
    const refHighRisk =
      ceap && ceap.total > 0
        ? Math.round((ceap.highRisk / ceap.total) * 100)
        : 0;
    const refDivulgacao =
      ceap && ceap.total > 0
        ? Math.round((ceap.divulgacao / ceap.total) * 100)
        : 0;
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
    const { topSupplierPct: camaraTopPct, topSupplierName: camaraTopName } =
      ceap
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
    const eventos2025 = camaraEventosById.get(id) ?? 0;
    const votacoes2025 = camaraVotosById.get(id) ?? 0;
    const abstencoes2025 = camaraAbstById.get(id) ?? 0;
    const proposicoes2025 = camaraPropsById.get(id) ?? 0;
    const activeDays = computeSpanDays(camaraSpanById.get(id));

    if (curated) {
      curatedMatchedIds.add(curated.id);
      const withIntegrity = applyIntegrityRecord({
        ...curated,
        officialId: id,
      });
      const spendToUse =
        realSpend > 0
          ? realSpend
          : curated.pillarDetails.eficienciaGastos.gastoAnual;
      const medianToUse =
        realSpend > 0
          ? refMedian
          : curated.pillarDetails.eficienciaGastos.medianaEstado;
      const highRiskToUse =
        realSpend > 0
          ? refHighRisk
          : curated.pillarDetails.eficienciaGastos.percentualAltoRisco;
      const divulgacaoToUse =
        realSpend > 0
          ? refDivulgacao
          : curated.pillarDetails.eficienciaGastos.divulgacaoPct ?? 0;

      const effectiveCuratedDays = Math.max(activeDays, 365);
      const scored = computeUnifiedParliamentarianScores({
        casa: 'camara',
        integrityFactor: withIntegrity.integrityFactor,
        situacao,
        institutionalRole,
        activeDays: effectiveCuratedDays,
        orientacoesBancada2025,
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
        orientacoesBancada2025,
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
              ? `Excesso objetivo auditado na CEAP ${YEAR} (fretamento de aeronaves/embarcações e locação de veículos). Auxílio-moradia e segurança privada exibidos apenas por transparência.`
              : `Excesso objetivo auditado na CEAP ${YEAR} (fretamento de aeronaves/embarcações e locação de veículos). Sem auxílio-moradia; segurança privada exibida apenas por transparência.`,
          },
          eficienciaGastos: {
            gastoAnual: spendToUse,
            medianaEstado: scored.proportionalMedian,
            tetoEstado: ufCeiling,
            percentualAltoRisco: highRiskToUse,
            divulgacaoPct: divulgacaoToUse,
            dadoParcial: false,
            categorias:
              realSpend > 0 && categories.length > 0
                ? categories
                : curated.pillarDetails.eficienciaGastos.categorias,
            resumo:
              realSpend > 0
                ? `Despesas reais CEAP ${YEAR} sincronizadas em lote da Câmara (${highRiskToUse}% alto risco; ${divulgacaoToUse}% divulgação), comparadas à mediana real de ${uf}.`
                : curated.pillarDetails.eficienciaGastos.resumo,
          },
          transparencia: {
            ...curated.pillarDetails.transparencia,
            emendasRastreaveisPct:
              scored.emendasRastreaveisPct ??
              curated.pillarDetails.transparencia.emendasRastreaveisPct,
            resumo:
              glosaQtd > 0
                ? `${glosaQtd} glosa(s) na CEAP ${YEAR} (${scored.glosaPct.toFixed(2).replace('.', ',')}% do gasto) · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
                    camaraTopPct !== undefined
                      ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%`
                      : ''
                  }.`
                : `Sem glosas na CEAP ${YEAR} · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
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
          totalEventos2025: eventos2025,
        },
      });
      continue;
    }

    const integrity = findIntegrityRecord('camara', id);
    const integrityFactor = integrity?.factor ?? 1.0;

    const scored = computeUnifiedParliamentarianScores({
      casa: 'camara',
      integrityFactor,
      situacao,
      institutionalRole,
      activeDays,
      orientacoesBancada2025,
      eventos2025,
      votacoes2025,
      abstencoes2025,
      proposicoes2025,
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
      gastoAnual: realSpend,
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
      biografiaCurta: `Parlamentar na Câmara dos Deputados (${partido}-${uf}). Indicadores de atuação, votações nominais, produção, glosas e despesas CEAP ${YEAR} pré-processados em lote da API oficial.`,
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
      institutionalRole,
      excludedFromRanking: scored.excludedFromRanking,
      exclusionReason: scored.exclusionReason,
      situacao,
      activeDays: scored.activeDays,
      orientacoesBancada2025,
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
            Math.round(45 + Math.min(eventos2025, 300) * 0.18)
          ),
          presencaComissoesPct: Math.min(
            100,
            Math.round(40 + Math.min(eventos2025, 300) * 0.19)
          ),
          faltasJustificadasGenericas: 0,
          ausenciasReiteradas: scored.ausenciasReiteradas,
          abstencoes: abstencoes2025,
          dadoParcial: scored.partialPillars.includes('atuacao'),
          resumo: `${eventos2025} presenças em eventos e ${votacoes2025} votos nominais em ${YEAR} (${abstencoes2025} abstenções)${
            orientacoesBancada2025 > 0
              ? `; ${orientacoesBancada2025} orientações de bancada em plenário contabilizadas como atividade de liderança`
              : ''
          }${
            scored.ausenciasReiteradas > 0
              ? `; penalidade aplicada por baixa participação (${scored.ausenciasReiteradas} faixa(s) abaixo do piso anual).`
              : '.'
          }`,
        },
        producao: {
          relatorias: Math.round(proposicoes2025 * 0.08),
          projetosAprovados: Math.min(12, Math.round(proposicoes2025 * 0.04)),
          requerimentosFiscalizacao: proposicoes2025,
          dadoParcial: scored.partialPillars.includes('producao'),
          resumo: `${proposicoes2025} proposições e autorias registradas em ${YEAR}${
            scored.activeDays >= 90 && scored.activeDays <= 300
              ? ` (normalizadas proporcionalmente a ${scored.activeDays} dias de exercício).`
              : ' (curva de retornos decrescentes).'
          }`,
        },
        eficienciaGastos: {
          gastoAnual: realSpend,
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
                      ? `Sem despesas CEAP registradas em ${YEAR} (período parcial/licença)`
                      : `Sem uso de cota CEAP registrado em ${YEAR} (R$ 0)`,
                    valor: 0,
                  },
                ],
          resumo: spendingIsPartial
            ? `Dado parcial: ${scored.partialReason} — aplicado teto conservador (4,50).`
            : realSpend === 0
              ? `Sem uso da cota CEAP registrado em ${YEAR} durante mandato pleno (R$ 0).`
              : `Despesas reais CEAP ${YEAR}: ${
                  realSpend <= scored.proportionalMedian ? 'abaixo ou igual' : 'acima'
                } da mediana ${
                  scored.activeDays >= 90 && scored.activeDays <= 300
                    ? `proporcional (${scored.activeDays} dias) `
                    : ''
                }de ${uf} (${refHighRisk}% alto risco; ${refDivulgacao}% divulgação parlamentar).`,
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
              ? `Emendas individuais ${YEAR}: R$ ${emendasCgu.total.toLocaleString('pt-BR')} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% em Transferência Especial / Emendas Pix). Fonte: Portal da Transparência / CGU.`
              : `Prestação de contas verificada via CEAP ${YEAR} (${camaraDocPct.toFixed(1).replace('.', ',')}% com documento fiscal${camaraTopPct !== undefined ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%` : ''}).`,
            dadoParcial: false,
          },
          resumo:
            glosaQtd > 0
              ? `${glosaQtd} glosa(s) na CEAP ${YEAR} (${scored.glosaPct.toFixed(2).replace('.', ',')}% do gasto) · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
                  camaraTopPct !== undefined
                    ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%`
                    : ''
                }.`
              : `Sem glosas na CEAP ${YEAR} · ${camaraDocPct.toFixed(1).replace('.', ',')}% com doc. fiscal${
                  camaraTopPct !== undefined
                    ? ` · maior fornecedor: ${camaraTopPct.toFixed(1).replace('.', ',')}%`
                    : ''
                }.`,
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
          resumo: auxilioMoradiaReal
            ? `Excesso objetivo auditado na CEAP ${YEAR} (fretamento de aeronaves/embarcações e locação de veículos). Auxílio-moradia e segurança privada exibidos apenas por transparência.`
            : `Excesso objetivo auditado na CEAP ${YEAR} (fretamento de aeronaves/embarcações e locação de veículos). Sem auxílio-moradia; segurança privada exibida apenas por transparência.`,
        },
      },
      officialDetails: {
        nomeCivil: bio?.nomeCivil,
        totalEventos2025: eventos2025,
        ideologyNote: `Vetor estimado pela linha de base da bancada (${partido}). Abra o perfil para ver comissões, gabinete e proposições detalhadas.`,
      },
      ideology: getPartyBaselineIdeology(partido),
      votes: [],
    });
  }

  // Process all 81 Senado senators
  for (const sen of senadores) {
    const info = sen.IdentificacaoParlamentar;
    if (!info) continue;
    const codigo = Number(info.CodigoParlamentar);
    const nome = info.NomeParlamentar;
    const partido = info.SiglaPartidoParlamentar || 'S/P';
    const uf = info.UfParlamentar || 'DF';
    const foto = toHttpsUrl(info.UrlFotoParlamentar);
    const curated = curatedByKey.get(`senado:${normalizeName(nome)}`);
    const detail = senDetailById.get(codigo);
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
    const activeDays = computeSpanDays(senSpanById.get(codigo));
    const situacao = senLicensedExecIds.has(codigo)
      ? 'Licenciado'
      : activeDays === 0 && (detail?.votacoes2025 ?? 0) === 0
        ? 'Licenciado'
        : 'Exercício';
    const orientacoesBancada2025 =
      institutionalRole && orientacoesByRole[institutionalRole]
        ? Math.round(orientacoesByRole[institutionalRole] * 0.4)
        : 0;

    const sexo: GenderType | undefined =
      info.SexoParlamentar?.toLowerCase().startsWith('f')
        ? 'F'
        : info.SexoParlamentar?.toLowerCase().startsWith('m')
          ? 'M'
          : curated?.sexo;
    const dataNascimento = detail?.dataNascimento ?? curated?.dataNascimento;
    const realSpend = ceaps ? Math.round(ceaps.total) : 0;
    const ufMedian = senMedianByUf[uf] ?? senGlobalMedian;
    const ufCeiling = Math.round(ufMedian * 1.4);
    const realHighRisk =
      ceaps && ceaps.total > 0
        ? Math.round((ceaps.highRisk / ceaps.total) * 100)
        : 0;
    const realDivulgacao =
      ceaps && ceaps.total > 0
        ? Math.round((ceaps.divulgacao / ceaps.total) * 100)
        : 0;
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
    } else {
      if (detail.failedEndpoints.includes('votacoes')) {
        missingMandatoryPillars.push('atuacao');
      }
      if (
        detail.failedEndpoints.includes('relatorias') &&
        detail.failedEndpoints.includes('autorias')
      ) {
        missingMandatoryPillars.push('producao');
      }
    }

    if (curated) {
      curatedMatchedIds.add(curated.id);
      const withIntegrity = applyIntegrityRecord({
        ...curated,
        officialId: codigo,
      });

      const effectiveCuratedDays = Math.max(activeDays, 365);
      const scored = computeUnifiedParliamentarianScores({
        casa: 'senado',
        integrityFactor: withIntegrity.integrityFactor,
        situacao: 'Exercício',
        institutionalRole,
        activeDays: effectiveCuratedDays,
        orientacoesBancada2025,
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
        gastoAnual: realSpend,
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
        orientacoesBancada2025,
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
            gastoAnual: realSpend,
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
              realSpend === 0
                ? `Sem uso da cota CEAPS registrado em ${YEAR} durante mandato pleno (R$ 0).`
                : `Dados reais CEAPS ${YEAR}: ${
                    realSpend <= scored.proportionalMedian
                      ? 'abaixo ou igual'
                      : 'acima'
                  } da mediana estabilizada de ${uf} (${realHighRisk}% alto risco; ${realDivulgacao}% divulgação).`,
          },
          transparencia: {
            ...curated.pillarDetails.transparencia,
            emendasRastreaveisPct:
              scored.emendasRastreaveisPct ??
              curated.pillarDetails.transparencia.emendasRastreaveisPct,
            resumo: `CEAPS ${YEAR}: ${senDocPct.toFixed(1).replace('.', ',')}% com identificação fiscal${
              senTopPct !== undefined
                ? ` · maior fornecedor: ${senTopPct.toFixed(1).replace('.', ',')}%`
                : ''
            }.${
              emendasCgu
                ? ` Emendas ${YEAR}: R$ ${emendasCgu.total.toLocaleString('pt-BR')} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% Pix).`
                : ''
            }`,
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
            aposentadoriaEspecial: Boolean(
              senadoAposentadoriaData?.aposentadoEspecial
            ),
            resumo: senadoHousingData
              ? `Excesso objetivo auditado na CEAPS ${YEAR} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC). Moradia (${
                  senadoHousingData.auxilioMoradia
                    ? 'auxílio-moradia'
                    : senadoHousingData.imovelFuncional
                      ? 'imóvel funcional'
                      : 'sem benefício'
                }) exibida apenas por transparência.`
              : `Excesso objetivo auditado via APIs abertas da CEAPS ${YEAR} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC).`,
          },
        },
        officialDetails: {
          ...curated.officialDetails,
          nomeCivil:
            info.NomeCompletoParlamentar ?? curated.officialDetails?.nomeCivil,
          totalEventos2025: detail?.votacoes2025,
        },
      });
      continue;
    }

    const integrity = findIntegrityRecord('senado', codigo);
    const integrityFactor = integrity?.factor ?? 1.0;
    const votacoes2025 = detail?.votacoes2025 ?? 0;
    const abstencoes2025 = detail?.abstencoes2025 ?? 0;
    const relatorias2025 = detail?.relatorias2025 ?? 0;
    const autorias2025 = detail?.autorias2025 ?? 0;

    const scored = computeUnifiedParliamentarianScores({
      casa: 'senado',
      integrityFactor,
      situacao,
      institutionalRole,
      activeDays,
      orientacoesBancada2025,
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
      votacoes2025,
      abstencoes2025,
      relatorias2025,
      autorias2025,
      gastoAnual: realSpend,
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
      biografiaCurta: `Senador(a) pelo estado de ${uf} (${partido}). Indicadores de votações, relatorias, autorias e CEAPS ${YEAR} pré-processados diretamente do Senado Federal.`,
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
      institutionalRole,
      excludedFromRanking: scored.excludedFromRanking,
      exclusionReason: scored.exclusionReason,
      situacao,
      activeDays: scored.activeDays,
      orientacoesBancada2025,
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
            Math.round(45 + Math.min(votacoes2025, 105) * 0.5)
          ),
          presencaComissoesPct: Math.min(
            100,
            Math.round(40 + Math.min(relatorias2025, 30) * 1.8)
          ),
          faltasJustificadasGenericas: 0,
          ausenciasReiteradas: scored.ausenciasReiteradas,
          abstencoes: abstencoes2025,
          dadoParcial: scored.partialPillars.includes('atuacao'),
          resumo: `${votacoes2025} votações nominais e ${relatorias2025} relatorias efetivas em ${YEAR} (${abstencoes2025} abstenções)${
            orientacoesBancada2025 > 0
              ? '; orientações de bancada em plenário contabilizadas como atividade de liderança.'
              : '.'
          }`,
        },
        producao: {
          relatorias: relatorias2025,
          projetosAprovados: Math.min(12, Math.round(autorias2025 * 0.1)),
          requerimentosFiscalizacao: autorias2025,
          dadoParcial: scored.partialPillars.includes('producao'),
          resumo: `${relatorias2025} relatorias e ${autorias2025} autorias registradas em ${YEAR}${
            scored.activeDays >= 90 && scored.activeDays <= 300
              ? ` (normalizadas proporcionalmente a ${scored.activeDays} dias de exercício).`
              : ' (curva de retornos decrescentes).'
          }`,
        },
        eficienciaGastos: {
          gastoAnual: realSpend,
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
                      ? `Sem despesas CEAPS registradas em ${YEAR} (período parcial/licença)`
                      : `Sem uso de cota CEAPS registrado em ${YEAR} (R$ 0)`,
                    valor: 0,
                  },
                ],
          resumo: spendingIsPartial
            ? `Dado parcial: ${scored.partialReason} — aplicado teto conservador (4,50).`
            : realSpend === 0
              ? `Sem uso da cota CEAPS registrado em ${YEAR} durante mandato pleno (R$ 0).`
              : `Dados reais CEAPS ${YEAR}: ${
                  realSpend <= scored.proportionalMedian
                    ? 'abaixo ou igual'
                    : 'acima'
                } da mediana estabilizada de ${uf} (${realHighRisk}% alto risco; ${realDivulgacao}% divulgação).`,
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
              ? `Emendas individuais ${YEAR}: R$ ${emendasCgu.total.toLocaleString('pt-BR')} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% em Transferência Especial / Emendas Pix). Fonte: Portal da Transparência / CGU.`
              : `Prestação de contas verificada via CEAPS ${YEAR} (${senDocPct.toFixed(1).replace('.', ',')}% com CPF/CNPJ${senTopPct !== undefined ? ` · maior fornecedor: ${senTopPct.toFixed(1).replace('.', ',')}%` : ''}).`,
            dadoParcial: scored.pillarStatuses.transparencia === 'unavailable',
          },
          resumo: `CEAPS ${YEAR}: ${senDocPct.toFixed(1).replace('.', ',')}% com identificação fiscal${
            senTopPct !== undefined
              ? ` · maior fornecedor: ${senTopPct.toFixed(1).replace('.', ',')}%`
              : ''
          }.${
            emendasCgu
              ? ` Emendas ${YEAR}: R$ ${emendasCgu.total.toLocaleString('pt-BR')} (${emendasCgu.pixPct.toFixed(1).replace('.', ',')}% Pix).`
              : ''
          }`,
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
          resumo: senadoHousingData
            ? `Excesso objetivo auditado na CEAPS ${YEAR} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC). Moradia (${
                senadoHousingData.auxilioMoradia
                  ? 'auxílio-moradia'
                  : senadoHousingData.imovelFuncional
                    ? 'imóvel funcional'
                    : 'sem benefício'
              }) exibida apenas por transparência.`
            : `Excesso objetivo auditado via APIs abertas da CEAPS ${YEAR} (fretamento aéreo/náutico, locação de veículos e aposentadoria IPC).`,
        },
      },
      officialDetails: {
        nomeCivil: info.NomeCompletoParlamentar,
        totalEventos2025: votacoes2025,
        ideologyNote: `Vetor estimado pela linha de base da bancada (${partido}). Abra o perfil para ver votações nominais e relatorias recentes.`,
      },
      ideology: getPartyBaselineIdeology(partido),
      votes: [],
    });
  }

  // ---- Log de cruzamento (somente casos sem match) e verificação das fontes ----
  const unmatchedLog: Record<string, unknown> = {
    generatedAt: updatedAt,
    observacao:
      'Somente casos que continuaram sem match após normalização (nome parlamentar + nome civil + aliases). Revise e, se for a mesma pessoa, adicione em "aliases".',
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
        .sort((a, b) => b.totalEmpenhadoPago - a.totalEmpenhadoPago),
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

  console.log('\n---------- VERIFICAÇÃO DAS FONTES EXTERNAS ----------');
  for (const chk of sourceChecks) {
    console.log(`  [${chk.ok ? 'OK' : 'FALHA'}] ${chk.fonte}: ${chk.detalhe}`);
  }
  console.log(
    `  [${cguEmendasResult.available ? 'OK' : 'FALHA'}] CGU Emendas (${cguEmendasResult.source}): ${cguEmendasResult.available ? 'ZIP/CSV válidos' : 'indisponível'}`
  );
  for (const [label, years] of Object.entries(yearStats)) {
    const total = Object.values(years).reduce((a, b) => a + b, 0);
    const inYear = years[String(YEAR)] ?? 0;
    const multi = label.includes('multi-ano');
    const aligned = multi ? inYear > 0 : inYear / Math.max(1, total) >= 0.99;
    const top = Object.entries(years)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([y, n]) => `${y}:${n}`)
      .join(' ');
    console.log(
      `  [${aligned ? 'OK' : 'ALERTA'}] Ano ${YEAR} — ${label}: ${((inYear / Math.max(1, total)) * 100).toFixed(1)}% das linhas em ${YEAR} (${top})${multi ? ' — arquivo multi-ano, filtrado para ' + YEAR : ''}`
    );
  }
  console.log(
    `  [OK] Ano ${YEAR} — Proposições/Autorias Câmara: proposicoesAutores-${YEAR}.json (ano definido pelo nome do arquivo)`
  );
  console.log(
    `  Cruzamento housing: ${JSON.stringify(matchLog.housing.methods)} | sem match: ${matchLog.housing.unmatched.length}`
  );
  console.log(
    `  Cruzamento emendas: ${JSON.stringify(matchLog.emendas.methods)} | sem match: ${matchLog.emendas.unmatched.length}`
  );
  console.log('------------------------------------------------\n');

  // ---- Transição de Legislatura 2027 (57ª -> 58ª): reeleitos, novos mandatos e encerrados ----
  let transitionOverrides: Record<string, MandateTransitionStatus> = {};
  try {
    if (fs.existsSync(TRANSITION_2027_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(TRANSITION_2027_PATH, 'utf8')
      ) as {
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
    if (fs.existsSync(ARCHIVE_57_PATH)) {
      prevSnapshot = JSON.parse(
        fs.readFileSync(ARCHIVE_57_PATH, 'utf8')
      ) as SnapshotFile;
    } else if (fs.existsSync(OUTPUT_PATH)) {
      const current = JSON.parse(
        fs.readFileSync(OUTPUT_PATH, 'utf8')
      ) as SnapshotFile;
      if ((current.meta?.legislaturaAtual ?? 57) === 57) {
        fs.mkdirSync(path.dirname(ARCHIVE_57_PATH), { recursive: true });
        fs.writeFileSync(ARCHIVE_57_PATH, JSON.stringify(current), 'utf8');
        prevSnapshot = current;
      }
    }

    if (prevSnapshot) {
      const prevKeys = new Set(
        prevSnapshot.items
          .filter((p) => !p.isHistorical && p.officialId)
          .map((p) => `${p.casa}:${p.officialId}`)
      );
      const currentKeys = new Set(
        items
          .filter((p) => p.officialId)
          .map((p) => `${p.casa}:${p.officialId}`)
      );

      for (const item of items) {
        const key = `${item.casa}:${item.officialId}`;
        item.legislatura = LEGISLATURA;
        if (transitionOverrides[key]) {
          item.mandateStatus2027 = transitionOverrides[key];
        } else if (prevKeys.has(key)) {
          item.mandateStatus2027 =
            item.casa === 'senado' ? 'MANDATO_EM_CURSO' : 'REELEITO';
        } else {
          item.mandateStatus2027 = 'NOVO_MANDATO';
        }
      }

      archivedFrom57 = prevSnapshot.items
        .filter((p) => p.officialId && !currentKeys.has(`${p.casa}:${p.officialId}`))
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
      if (transitionOverrides[key]) {
        item.mandateStatus2027 = transitionOverrides[key];
      }
    }
  }

  const allItems = [...items, ...archivedFrom57];

  const meta: CongressCatalogMeta = {
    camaraCount: activeDeps.length,
    senadoCount: senadores.length,
    curatedCount: curatedMatchedIds.size,
    penalizedCount: allItems.filter((p) => p.integrityFactor < 1.0).length,
    ceapsLoaded: Array.isArray(senadoCeapsRows) && senadoCeapsRows.length > 0,
    liveConnected: true,
    syncedAt: updatedAt,
    spendingYear: YEAR,
    legislaturaAtual: LEGISLATURA,
    archivedCount: archivedFrom57.length,
  };

  const payload: SnapshotFile = {
    updatedAt,
    meta,
    items: allItems,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(payload), 'utf8');

  // Relatório final detalhado no terminal
  const total = items.length;
  const eligible = items.filter((p) => !p.excludedFromRanking);
  const excluded = items.filter((p) => p.excludedFromRanking);
  const byReason = {
    CARGO_INSTITUCIONAL: excluded.filter(
      (p) => p.exclusionReason === 'CARGO_INSTITUCIONAL'
    ),
    LICENCIADO_EXECUTIVO: excluded.filter(
      (p) => p.exclusionReason === 'LICENCIADO_EXECUTIVO'
    ),
    PERIODO_INSUFICIENTE: excluded.filter(
      (p) => p.exclusionReason === 'PERIODO_INSUFICIENTE'
    ),
  };
  const leaders = items.filter(
    (p) =>
      p.institutionalRole &&
      p.institutionalRole !== 'PRESIDENTE_CAMARA' &&
      p.institutionalRole !== 'PRESIDENTE_SENADO'
  );
  const proportionalEligible = eligible.filter(
    (p) => (p.activeDays ?? 365) >= 90 && (p.activeDays ?? 365) <= 300
  );

  const eligibleScores = eligible
    .map((p) => p.objectiveScore)
    .sort((a, b) => a - b);
  const mean =
    eligibleScores.reduce((acc, v) => acc + v, 0) /
    Math.max(1, eligibleScores.length);
  const med = eligibleScores[Math.floor(eligibleScores.length / 2)] ?? 0;
  const gte8 = eligibleScores.filter((v) => v >= 8).length;

  const sizeKb = Math.round(fs.statSync(OUTPUT_PATH).size / 1024);
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log('\n================ RELATÓRIO DE SINCRONIZAÇÃO ================');
  console.log(`Arquivo salvo       : ${OUTPUT_PATH} (${sizeKb} KB)`);
  console.log(`Duração             : ${elapsed}s | updatedAt: ${updatedAt}`);
  console.log(
    `Processados         : ${total} parlamentares (Câmara: ${meta.camaraCount} | Senado: ${meta.senadoCount})`
  );
  console.log(
    `Elegíveis (Ranking) : ${eligible.length} (${((eligible.length / total) * 100).toFixed(1)}%) — sendo ${proportionalEligible.length} com cálculo proporcional (90–300 dias)`
  );
  console.log(
    `Fora do Ranking     : ${excluded.length} (${((excluded.length / total) * 100).toFixed(1)}%)`
  );
  console.log(
    `  • Cargo Institucional   : ${byReason.CARGO_INSTITUCIONAL.length}`
  );
  console.log(
    `  • Licenciado (Executivo): ${byReason.LICENCIADO_EXECUTIVO.length}`
  );
  console.log(
    `  • Período < 90 dias     : ${byReason.PERIODO_INSUFICIENTE.length}`
  );
  const withUnavailablePillar = items.filter((p) =>
    Object.values(p.pillarStatuses ?? {}).includes('unavailable')
  ).length;
  const withMissingBreakdown = items.filter((p) =>
    Object.values(p.pillarBreakdowns ?? {}).some((list) =>
      list.some((item) => item.status === 'missing')
    )
  ).length;

  console.log(
    `Líderes no Ranking  : ${leaders.length} (${leaders.map((l) => `${l.nome}: ${getInstitutionalRoleLabel(l.institutionalRole)}`).join(' | ')})`
  );
  console.log(
    `Dados Auxílio-Morad.: ${housingRealCamara + housingRealSenado} parlamentares (Câmara CEAP: ${housingRealCamara} | Senado API Adm.: ${housingRealSenado})`
  );
  console.log(
    `Dados Emendas (CGU) : ${emendasRealCamara + emendasRealSenado} parlamentares (Câmara: ${emendasRealCamara} | Senado: ${emendasRealSenado}) [fonte: ${cguEmendasResult.source}]`
  );
  console.log(
    `Peso redistribuído  : ${withUnavailablePillar} parlamentar(es) com ao menos 1 pilar 'unavailable'`
  );
  console.log(
    `Itens 'missing'     : ${withMissingBreakdown} parlamentar(es) com algum item sem API na Memória de Cálculo`
  );
  console.log(
    `Distribuição (Eleg.): Média ${mean.toFixed(2)} | Mediana ${med.toFixed(2)} | >= 8,00: ${gte8} (${((gte8 / Math.max(1, eligible.length)) * 100).toFixed(1)}%)`
  );

  if (byReason.CARGO_INSTITUCIONAL.length > 0) {
    console.log('\nCargos Institucionais (fora do ranking comparativo):');
    for (const p of byReason.CARGO_INSTITUCIONAL) {
      console.log(
        `  - [${p.casa.toUpperCase()}] ${p.nome} (${p.partido}-${p.uf}) -> ${getInstitutionalRoleLabel(p.institutionalRole)}`
      );
    }
  }
  console.log('============================================================\n');
}

main().catch((err) => {
  console.error('Erro na sincronização SSOT:', err);
  process.exit(1);
});
