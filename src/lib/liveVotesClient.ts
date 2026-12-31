import type {
  FormalOrientationValue,
  HouseType,
  VotePosition,
} from '@/types/parliament';
import { normalizeOrientation } from '@/lib/voteAlignment';

export type LiveHouseFilter = 'todas' | 'camara' | 'senado';

export interface VoteTally {
  sim: number;
  nao: number;
  abstencao: number;
  obstrucao: number;
  total: number;
}

export interface AgendaItem {
  titulo: string;
  codigo: string;
  ementa: string;
  regime?: string;
  relator?: string;
  situacao?: string;
  uriVotacao?: string;
  votacaoId?: string;
}

export interface AgendaSession {
  id: string;
  casa: HouseType;
  data: string;
  hora?: string;
  titulo: string;
  tipo: string;
  situacao: string;
  local?: string;
  orgao: string;
  pautaConfirmada?: boolean;
  itens: AgendaItem[];
  officialUrl: string;
}

export interface LiveVoteListItem {
  id: string;
  casa: HouseType;
  data: string;
  dataHoraRegistro?: string;
  orgao: string;
  codigo?: string;
  apelido?: string;
  titulo: string;
  descricao: string;
  ementa?: string;
  aprovacao: boolean | null;
  secreta?: boolean;
  tally?: VoteTally;
  officialUrl: string;
}

export interface LiveVoteIndividual {
  parlamentarId?: number;
  nome: string;
  partido: string;
  uf: string;
  votoRaw: string;
  votoNormalizado: VotePosition | 'VOTO_SECRETO' | 'OUTRO';
  fotoUrl?: string;
}

export interface LiveVoteOrientation {
  bancada: string;
  orientacaoRaw: string;
  orientacaoNormalizada: FormalOrientationValue | null;
}

export interface LiveVoteAffectedProposition {
  codigo: string;
  ementa: string;
  url?: string;
}

export interface LiveVoteDetail extends LiveVoteListItem {
  proposicoesAfetadas: LiveVoteAffectedProposition[];
  orientacoesDisponiveis: boolean;
  orientacoes: LiveVoteOrientation[];
  votos: LiveVoteIndividual[];
  tally: VoteTally;
}

export interface HouseFetchStatus {
  ok: boolean;
  error?: string;
}

export interface HouseStatusMap {
  camara: HouseFetchStatus;
  senado: HouseFetchStatus;
}

export interface AgendaWindowResponse {
  fetchedAt: string;
  dataInicio: string;
  dataFim: string;
  sessions: AgendaSession[];
  houseStatus: HouseStatusMap;
}

export interface LiveVotesWindowResponse {
  fetchedAt: string;
  dataInicio: string;
  dataFim: string;
  votes: LiveVoteListItem[];
  houseStatus: HouseStatusMap;
}

export interface HistoryVotesResponse {
  fetchedAt: string;
  ano: number;
  mes: number;
  dataInicio: string;
  dataFim: string;
  isCurrentOrFutureMonth: boolean;
  votes: LiveVoteListItem[];
  houseStatus: HouseStatusMap;
}

const CAMARA_API_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const SENADO_API_BASE = 'https://legis.senado.leg.br/dadosabertos';
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_CONCURRENCY = 4;
const USER_AGENT = 'CongressoEmNumeros/2.0';

/**
 * Nomes populares / editoriais conhecidos de proposições de grande repercussão,
 * exibidos ao lado do código oficial (ex.: "PL 2331/2022 — PL do Streaming").
 */
const KNOWN_BILL_NICKNAMES: Record<string, string> = {
  'PLP 93/2023': 'Novo Arcabouço Fiscal',
  'PEC 45/2019': 'Reforma Tributária',
  'PLP 68/2024': 'Regulamentação da Reforma Tributária',
  'PLP 108/2024': 'Comitê Gestor do IBS (Reforma Tributária)',
  'PL 4173/2023': 'Taxação de Offshores e Fundos Exclusivos',
  'PL 1847/2024': 'Desoneração da Folha Salarial',
  'PEC 45/2023': 'PEC das Drogas',
  'PL 2630/2020': 'PL das Redes Sociais',
  'PL 490/2007': 'Marco Temporal',
  'PL 2159/2021': 'Lei Geral do Licenciamento Ambiental',
  'PL 2253/2022': 'Restrição das Saídas Temporárias',
  'PL 3780/2023': 'Penas para Furtos e Roubos',
  'PL 914/2024': 'Programa Mover / Compras Internacionais',
  'PL 2331/2022': 'PL do Streaming',
  'PL 8889/2017': 'PL do Streaming',
  'PL 2338/2023': 'Marco Legal da Inteligência Artificial',
  'PL 6461/2019': 'Estatuto do Aprendiz',
  'PL 1087/2025': 'Isenção do IR até R$ 5 mil',
  'PEC 66/2023': 'PEC dos Precatórios e Dívidas Municipais',
  'PLP 128/2025': 'Revisão de Benefícios Tributários',
};

function normalizeBillCodeKey(codigo?: string | null): string {
  return String(codigo ?? '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPropositionIdFromVoteId(voteId: string): number | null {
  const match = String(voteId ?? '').match(/^(\d{4,10})-/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Gera um nome curto e legível para a matéria a partir do apelido conhecido
 * ou de uma simplificação limpa da ementa oficial.
 */
export function buildBillShortSubject(
  codigo?: string | null,
  ementa?: string | null
): string | undefined {
  const key = normalizeBillCodeKey(codigo);
  if (key && KNOWN_BILL_NICKNAMES[key]) {
    return KNOWN_BILL_NICKNAMES[key];
  }
  const raw = String(ementa ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return undefined;

  let cleaned = raw
    .replace(/\s*e dá outras providências\.?$/i, '')
    .replace(/\s*; e dá outras providências\.?$/i, '')
    .replace(/^Institui (?:o|a|os|as)\s+/i, '')
    .replace(/^Dispõe sobre (?:o|a|os|as)?\s*/i, '')
    .replace(/^Estabelece (?:o|a|os|as)?\s*/i, '')
    .replace(/^Cria (?:o|a|os|as)\s+/i, '')
    .replace(/^Autoriza (?:o|a)\s+/i, 'Autoriza ')
    .replace(
      /^Altera (?:a|o|as|os)\s+[^,;]+?(?:,\s*de\s+\d+[^,;]+)?,?\s+para\s+/i,
      ''
    )
    .replace(/\.$/, '')
    .trim();

  if (!cleaned) cleaned = raw;
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  if (cleaned.length > 78) {
    const cut = cleaned.slice(0, 78);
    const lastSpace = cut.lastIndexOf(' ');
    cleaned = `${(lastSpace > 45 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`;
  }
  return cleaned;
}

export function formatVoteHeadline(
  codigo?: string | null,
  apelido?: string | null,
  fallbackId?: string
): string {
  const c = codigo?.trim();
  const a = apelido?.trim();
  if (c && a) return `${c} — ${a}`;
  if (c) return c;
  if (a) return a;
  return fallbackId ? `Votação ${fallbackId}` : 'Votação Plenária';
}

function extractBillCodeFromDescription(descricao?: string | null): string | undefined {
  const text = String(descricao ?? '');
  if (!text) return undefined;
  const patterns: Array<[RegExp, string]> = [
    [/Projeto de Lei Complementar\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'PLP'],
    [/Projeto de Lei\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'PL'],
    [/Proposta de Emenda [àa] Constitui[çc][ãa]o\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'PEC'],
    [/Medida Provis[óo]ria\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'MPV'],
    [/Projeto de Decreto Legislativo\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'PDL'],
    [/Projeto de Resolu[çc][ãa]o\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'PRC'],
    [/Representa[çc][ãa]o\s+n[º°.]?\s*([\d.]+),?\s*de\s*(\d{4})/i, 'REP'],
    [/\b(PLP|PEC|MPV|PDL|PRC|PL|REQ)\s+(\d{1,5})\/(\d{4})\b/i, '$1'],
  ];
  for (const [regex, prefix] of patterns) {
    const m = text.match(regex);
    if (m) {
      if (prefix === '$1') {
        return `${m[1].toUpperCase()} ${m[2]}/${m[3]}`;
      }
      const num = m[1].replace(/\./g, '');
      return `${prefix} ${num}/${m[2]}`;
    }
  }
  return undefined;
}

function asArray<T>(val: T | T[] | null | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function stripAccentsUpper(raw?: string | null): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseHouseFilter(
  value: string | null | undefined
): LiveHouseFilter | null {
  if (value === null || value === undefined || value.trim() === '') {
    return 'todas';
  }
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'todas' ||
    normalized === 'camara' ||
    normalized === 'senado'
  ) {
    return normalized;
  }
  return null;
}

export function parseDaysParam(
  value: string | null | undefined,
  defaultDays = 7
): number | null {
  if (value === null || value === undefined || value.trim() === '') {
    return defaultDays;
  }
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  if (!Number.isInteger(n) || n < 1 || n > 14) return null;
  return n;
}

export function parseYearMonth(
  anoRaw: string | null | undefined,
  mesRaw: string | null | undefined,
  now = new Date()
): { ano: number; mes: number } | null {
  const today = getTodayBrtIso(now);
  const [defaultYear, defaultMonth] = today.split('-').map(Number);

  let ano = defaultYear;
  let mes = defaultMonth;

  if (anoRaw !== null && anoRaw !== undefined && anoRaw.trim() !== '') {
    if (!/^\d{4}$/.test(anoRaw.trim())) return null;
    ano = Number(anoRaw.trim());
  }
  if (mesRaw !== null && mesRaw !== undefined && mesRaw.trim() !== '') {
    if (!/^\d{1,2}$/.test(mesRaw.trim())) return null;
    mes = Number(mesRaw.trim());
  }

  if (!Number.isInteger(ano) || ano < 2023 || ano > 2030) return null;
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) return null;
  return { ano, mes };
}

export function isValidVoteId(casa: HouseType, id: string): boolean {
  const trimmed = String(id ?? '').trim();
  if (!trimmed) return false;
  if (casa === 'camara') {
    return /^[A-Za-z0-9_-]{2,40}$/.test(trimmed);
  }
  // Senado: formato "{YYYY-MM-DD}_{codigoSessaoVotacao}" (preferido) ou só dígitos com fallback
  if (/^\d{4}-\d{2}-\d{2}_\d{1,12}$/.test(trimmed)) {
    const [datePart] = trimmed.split('_');
    return isValidIsoDate(datePart);
  }
  return /^\d{1,12}$/.test(trimmed);
}

export function getTodayBrtIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function isoDateToCompact(isoDate: string): string {
  return isoDate.replaceAll('-', '');
}

export function getMonthDateRange(
  ano: number,
  mes: number,
  now = new Date()
): { dataInicio: string; dataFim: string; isCurrentOrFutureMonth: boolean } {
  const padM = String(mes).padStart(2, '0');
  const lastDay = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dataInicio = `${ano}-${padM}-01`;
  const dataFim = `${ano}-${padM}-${String(lastDay).padStart(2, '0')}`;
  const today = getTodayBrtIso(now);
  const currentYm = today.slice(0, 7);
  const targetYm = `${ano}-${padM}`;
  return {
    dataInicio,
    dataFim,
    isCurrentOrFutureMonth: targetYm >= currentYm,
  };
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} em ${url}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Timeout de ${timeoutMs}ms excedido`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, Math.max(1, items.length)) },
    () => next()
  );
  await Promise.all(workers);
  return results;
}

function extractCamaraVoteIdFromUri(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  const match = uri.match(/\/votacoes\/([A-Za-z0-9_-]+)/);
  return match?.[1];
}

export function extractTallyFromCamaraDescription(
  descricao?: string | null
): VoteTally | undefined {
  const text = String(descricao ?? '');
  if (!text) return undefined;
  const simMatch = text.match(/Sim:\s*(\d+)/i);
  const naoMatch = text.match(/N[ãa]o:\s*(\d+)/i);
  const abstMatch = text.match(/Absten[çc][ãa]o:\s*(\d+)/i);
  const obsMatch = text.match(/Obstru[çc][ãa]o:\s*(\d+)/i);
  const totalMatch = text.match(/Total:\s*(\d+)/i);

  if (!simMatch && !naoMatch && !abstMatch && !obsMatch) {
    return undefined;
  }
  const sim = simMatch ? Number(simMatch[1]) : 0;
  const nao = naoMatch ? Number(naoMatch[1]) : 0;
  const abstencao = abstMatch ? Number(abstMatch[1]) : 0;
  const obstrucao = obsMatch ? Number(obsMatch[1]) : 0;
  const total = totalMatch
    ? Number(totalMatch[1])
    : sim + nao + abstencao + obstrucao;

  return { sim, nao, abstencao, obstrucao, total };
}

export function normalizeCamaraVotePosition(
  raw?: string | null
): VotePosition | 'OUTRO' {
  const s = stripAccentsUpper(raw);
  if (s === 'SIM') return 'SIM';
  if (s === 'NAO') return 'NAO';
  if (s.startsWith('OBSTRU')) return 'OBSTRUCAO';
  if (s.includes('ABSTENC')) return 'ABSTENCAO';
  if (s.includes('ARTIGO 17')) return 'AUSENTE';
  return 'OUTRO';
}

export function normalizeSenadoVotePosition(
  raw?: string | null
): VotePosition | 'VOTO_SECRETO' | 'OUTRO' {
  const s = stripAccentsUpper(raw);
  if (s === 'SIM') return 'SIM';
  if (s === 'NAO') return 'NAO';
  if (s.startsWith('OBSTRU')) return 'OBSTRUCAO';
  if (s.includes('ABSTENC')) return 'ABSTENCAO';
  if (s === 'VOTOU') return 'VOTO_SECRETO';
  if (
    s === 'P-NRV' ||
    s === 'NCOM' ||
    s === 'AP' ||
    s === 'LS' ||
    s === 'LP' ||
    s === 'MIS' ||
    s.startsWith('PRESIDENTE')
  ) {
    return 'AUSENTE';
  }
  return 'OUTRO';
}

// Raw API interfaces (minimal fields needed)
interface RawCamaraEvento {
  id: number;
  dataHoraInicio?: string;
  dataHoraFim?: string;
  situacao?: string;
  descricaoTipo?: string;
  descricao?: string;
  localCamara?: { nome?: string | null };
  orgaos?: Array<{ sigla?: string; nome?: string }>;
}

interface RawCamaraPautaItem {
  ordem?: number;
  topico?: string;
  regime?: string;
  titulo?: string;
  proposicao_?: {
    siglaTipo?: string;
    numero?: number | string;
    ano?: number | string;
    ementa?: string;
  } | null;
  proposicaoRelacionada_?: {
    siglaTipo?: string;
    numero?: number | string;
    ano?: number | string;
    ementa?: string;
  } | null;
  relator?: { nome?: string; siglaPartido?: string; siglaUf?: string } | null;
  uriVotacao?: string | null;
  situacaoItem?: string | null;
}

interface RawCamaraVotacaoRow {
  id: string;
  data?: string;
  dataHoraRegistro?: string;
  siglaOrgao?: string;
  proposicaoObjeto?: string | null;
  descricao?: string;
  aprovacao?: number | null;
}

interface RawCamaraVotacaoDetail extends RawCamaraVotacaoRow {
  ultimaApresentacaoProposicao?: {
    descricao?: string;
    proposicao_?: { siglaTipo?: string; numero?: number; ano?: number; ementa?: string };
  } | null;
  proposicoesAfetadas?: Array<{
    id?: number;
    siglaTipo?: string;
    numero?: number | string;
    ano?: number | string;
    ementa?: string;
    uri?: string;
  }>;
}

interface RawCamaraVotoRow {
  tipoVoto?: string;
  deputado_?: {
    id?: number;
    nome?: string;
    siglaPartido?: string;
    siglaUf?: string;
    urlFoto?: string;
  };
}

interface RawCamaraOrientacaoRow {
  orientacaoVoto?: string;
  siglaPartidoBloco?: string;
}

interface RawSenadoMateria {
  CodigoMateria?: string;
  DescricaoIdentificacaoMateria?: string;
  Identificacao?: string;
  Ementa?: string;
  Apreciacao?: string;
  ApreciacaoPapeleta?: string;
  Relator?: { NomeParlamentar?: string; IdentificacaoParlamentar?: { NomeParlamentar?: string } };
}

interface RawSenadoSessao {
  CodigoSessao?: string;
  Data?: string;
  Hora?: string;
  Horario?: string;
  NumeroSessao?: string;
  TipoSessao?: string;
  LocalSessao?: string;
  SituacaoSessao?: string;
  PautaConfirmada?: string;
  Casa?: string;
  Materias?: { Materia?: RawSenadoMateria | RawSenadoMateria[] } | null;
}

interface RawSenadoAgendaPayload {
  AgendaPlenario?: {
    Sessoes?: {
      Sessao?: RawSenadoSessao | RawSenadoSessao[];
    } | null;
  } | null;
}

export interface RawSenadoVotoRow {
  codigoParlamentar?: number;
  nomeParlamentar?: string;
  siglaPartidoParlamentar?: string;
  siglaUFParlamentar?: string;
  siglaVotoParlamentar?: string;
}

export interface RawSenadoVotacaoRow {
  codigoSessaoVotacao?: number;
  codigoMateria?: number;
  codigoSessao?: number;
  dataSessao?: string;
  identificacao?: string;
  descricaoVotacao?: string;
  ementa?: string;
  resultadoVotacao?: string;
  votacaoSecreta?: string;
  totalVotosSim?: number;
  totalVotosNao?: number;
  totalVotosAbstencao?: number;
  informeLegislativo?: {
    siglaColegiado?: string;
    nomeColegiado?: string;
  } | null;
  votos?: RawSenadoVotoRow[];
}

export function normalizeCamaraAgenda(
  events: RawCamaraEvento[],
  pautasByEventId: Map<number, RawCamaraPautaItem[]>
): AgendaSession[] {
  return events.map((ev) => {
    const rawItems = pautasByEventId.get(ev.id) ?? [];
    const itens: AgendaItem[] = rawItems.map((it) => {
      const prop = it.proposicaoRelacionada_ ?? it.proposicao_;
      const codigo =
        it.titulo?.trim() ||
        (prop?.siglaTipo && prop?.numero && prop?.ano
          ? `${prop.siglaTipo} ${prop.numero}/${prop.ano}`
          : 'Item de pauta');
      const ementa =
        it.proposicaoRelacionada_?.ementa?.trim() ||
        it.proposicao_?.ementa?.trim() ||
        it.topico?.trim() ||
        '';
      const relator = it.relator?.nome
        ? `${it.relator.nome}${it.relator.siglaPartido ? ` (${it.relator.siglaPartido}${it.relator.siglaUf ? `-${it.relator.siglaUf}` : ''})` : ''}`
        : undefined;
      const apelido = buildBillShortSubject(codigo, ementa);
      return {
        titulo: formatVoteHeadline(codigo, apelido),
        codigo,
        ementa,
        regime: it.regime || undefined,
        relator,
        situacao: it.situacaoItem?.trim() || undefined,
        uriVotacao: it.uriVotacao || undefined,
        votacaoId: extractCamaraVoteIdFromUri(it.uriVotacao),
      };
    });

    const data = (ev.dataHoraInicio ?? '').slice(0, 10);
    const hora = (ev.dataHoraInicio ?? '').slice(11, 16) || undefined;
    const tipo = ev.descricaoTipo?.trim() || 'Sessão Plenária';
    const desc = ev.descricao?.replace(/\s+/g, ' ').trim() || '';

    return {
      id: `camara-ev-${ev.id}`,
      casa: 'camara',
      data,
      hora,
      titulo: desc ? `${tipo} — ${desc.slice(0, 90)}` : tipo,
      tipo,
      situacao: ev.situacao?.trim() || 'Agendada',
      local: ev.localCamara?.nome?.trim() || 'Plenário da Câmara dos Deputados',
      orgao: ev.orgaos?.[0]?.sigla || 'PLEN',
      pautaConfirmada: itens.length > 0,
      itens,
      officialUrl: `https://www.camara.leg.br/evento-legislativo/${ev.id}`,
    };
  });
}

export function normalizeSenadoAgendaDay(
  payload: RawSenadoAgendaPayload | null | undefined,
  isoDate: string
): AgendaSession[] {
  const sessoes = asArray(payload?.AgendaPlenario?.Sessoes?.Sessao);
  return sessoes.map((s, idx) => {
    const rawMats = asArray(s.Materias?.Materia);
    const itens: AgendaItem[] = rawMats.map((m) => {
      const codigo =
        m.DescricaoIdentificacaoMateria?.trim() ||
        m.Identificacao?.replace(/\s+/g, ' ').trim() ||
        'Matéria';
      const relator =
        m.Relator?.NomeParlamentar ||
        m.Relator?.IdentificacaoParlamentar?.NomeParlamentar ||
        undefined;
      const ementa = m.Ementa?.trim() || '';
      const apelido = buildBillShortSubject(codigo, ementa);
      return {
        titulo: formatVoteHeadline(codigo, apelido),
        codigo,
        ementa,
        relator,
        situacao:
          m.Apreciacao && m.Apreciacao !== '-'
            ? m.Apreciacao.trim()
            : undefined,
      };
    });

    const tipo = s.TipoSessao?.trim() || 'Sessão do Senado';
    const numero = s.NumeroSessao?.trim();
    const codigoSessao = s.CodigoSessao?.trim() || `${isoDate}-${idx}`;

    return {
      id: `senado-sess-${codigoSessao}`,
      casa: 'senado',
      data: s.Data?.trim() || isoDate,
      hora: s.Hora?.trim() || s.Horario?.trim() || undefined,
      titulo: numero ? `${numero} · ${tipo}` : tipo,
      tipo,
      situacao: s.SituacaoSessao?.trim() || 'Agendada',
      local: s.LocalSessao?.trim() || 'Plenário do Senado Federal',
      orgao: s.Casa === 'CN' ? 'CN' : 'PLEN',
      pautaConfirmada: s.PautaConfirmada?.toUpperCase() === 'SIM',
      itens,
      officialUrl: s.CodigoSessao
        ? `https://www25.senado.leg.br/web/atividade/sessao-plenaria/-/pauta/${s.CodigoSessao}`
        : `https://www25.senado.leg.br/web/atividade/sessao-plenaria/-/pauta/${isoDateToCompact(isoDate)}`,
    };
  });
}

export function normalizeCamaraVoteListItem(
  row: RawCamaraVotacaoRow,
  propInfo?: { codigo: string; ementa: string }
): LiveVoteListItem {
  const descricao = row.descricao?.trim() || 'Votação registrada no Plenário.';
  const codigo =
    propInfo?.codigo ||
    row.proposicaoObjeto?.trim() ||
    extractBillCodeFromDescription(descricao);
  const ementa = propInfo?.ementa?.trim() || undefined;
  const apelido = buildBillShortSubject(codigo, ementa);
  const aprovacao =
    row.aprovacao === 1 ? true : row.aprovacao === 0 ? false : null;

  return {
    id: row.id,
    casa: 'camara',
    data: (row.data || row.dataHoraRegistro || '').slice(0, 10),
    dataHoraRegistro: row.dataHoraRegistro || undefined,
    orgao: row.siglaOrgao || 'PLEN',
    codigo,
    apelido,
    titulo: formatVoteHeadline(codigo, apelido, row.id),
    descricao,
    ementa,
    aprovacao,
    tally: extractTallyFromCamaraDescription(descricao),
    officialUrl: `https://dadosabertos.camara.leg.br/api/v2/votacoes/${encodeURIComponent(row.id)}`,
  };
}

export function normalizeSenadoVoteListItem(
  row: RawSenadoVotacaoRow
): LiveVoteListItem {
  const data = String(row.dataSessao ?? '').slice(0, 10);
  const code = String(row.codigoSessaoVotacao ?? '');
  const id = data && code ? `${data}_${code}` : code;
  const codigo = row.identificacao?.trim() || undefined;
  const ementa = row.ementa?.trim() || undefined;
  const apelido = buildBillShortSubject(codigo, ementa);
  const aprovacao =
    row.resultadoVotacao === 'A'
      ? true
      : row.resultadoVotacao === 'R'
        ? false
        : null;
  const secreta = row.votacaoSecreta === 'S';
  const sim = Number(row.totalVotosSim ?? 0);
  const nao = Number(row.totalVotosNao ?? 0);
  const abstencao = Number(row.totalVotosAbstencao ?? 0);
  const hasTally = sim > 0 || nao > 0 || abstencao > 0;

  return {
    id,
    casa: 'senado',
    data,
    orgao: row.informeLegislativo?.siglaColegiado || 'PLEN',
    codigo,
    apelido,
    titulo: formatVoteHeadline(codigo, apelido, code),
    descricao:
      row.descricaoVotacao?.trim() ||
      ementa ||
      'Votação registrada no Plenário do Senado Federal.',
    ementa,
    aprovacao,
    secreta,
    tally: hasTally
      ? { sim, nao, abstencao, obstrucao: 0, total: sim + nao + abstencao }
      : undefined,
    officialUrl: row.codigoMateria
      ? `https://www25.senado.leg.br/web/atividade/materias/-/materia/${row.codigoMateria}`
      : `https://legis.senado.leg.br/dadosabertos/votacao?dataInicio=${data}&dataFim=${data}`,
  };
}

export function normalizeCamaraVoteDetail(
  detail: RawCamaraVotacaoDetail,
  rawVotos: RawCamaraVotoRow[],
  rawOrientacoes: RawCamaraOrientacaoRow[]
): LiveVoteDetail {
  const base = normalizeCamaraVoteListItem(detail);
  const votos: LiveVoteIndividual[] = rawVotos.map((v) => {
    const dep = v.deputado_;
    const votoRaw = v.tipoVoto?.trim() || '—';
    return {
      parlamentarId: dep?.id,
      nome: dep?.nome?.trim() || 'Deputado(a)',
      partido: dep?.siglaPartido?.trim() || '—',
      uf: dep?.siglaUf?.trim() || '—',
      votoRaw,
      votoNormalizado: normalizeCamaraVotePosition(votoRaw),
      fotoUrl: dep?.urlFoto || undefined,
    };
  });

  votos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  let sim = 0;
  let nao = 0;
  let abstencao = 0;
  let obstrucao = 0;
  for (const v of votos) {
    if (v.votoNormalizado === 'SIM') sim++;
    else if (v.votoNormalizado === 'NAO') nao++;
    else if (v.votoNormalizado === 'ABSTENCAO') abstencao++;
    else if (v.votoNormalizado === 'OBSTRUCAO') obstrucao++;
  }

  const computedTally: VoteTally =
    votos.length > 0
      ? { sim, nao, abstencao, obstrucao, total: sim + nao + abstencao + obstrucao }
      : (base.tally ?? { sim: 0, nao: 0, abstencao: 0, obstrucao: 0, total: 0 });

  const orientacoes: LiveVoteOrientation[] = rawOrientacoes
    .map((o) => {
      const bancada = o.siglaPartidoBloco?.trim() || '';
      const orientacaoRaw = o.orientacaoVoto?.trim() || '';
      return {
        bancada,
        orientacaoRaw: orientacaoRaw || 'Sem registro',
        orientacaoNormalizada: normalizeOrientation(orientacaoRaw),
      };
    })
    .filter((o) => o.bancada.length > 0);

  const proposicoesAfetadas: LiveVoteAffectedProposition[] = (
    detail.proposicoesAfetadas ?? []
  ).map((p) => {
    const codigo =
      p.siglaTipo && p.numero && p.ano
        ? `${p.siglaTipo} ${p.numero}/${p.ano}`
        : `Prop. ${p.id ?? ''}`;
    return {
      codigo,
      ementa: p.ementa?.trim() || '',
      url: p.id
        ? `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${p.id}`
        : undefined,
    };
  });

  const firstProp = proposicoesAfetadas[0];
  const resolvedCodigo = base.codigo || firstProp?.codigo;
  const resolvedEmenta = firstProp?.ementa || base.ementa;
  const resolvedApelido = buildBillShortSubject(resolvedCodigo, resolvedEmenta);

  return {
    ...base,
    codigo: resolvedCodigo,
    apelido: resolvedApelido,
    titulo: formatVoteHeadline(resolvedCodigo, resolvedApelido, detail.id),
    ementa: resolvedEmenta,
    proposicoesAfetadas,
    orientacoesDisponiveis: true,
    orientacoes,
    votos,
    tally: computedTally,
  };
}

export function normalizeSenadoVoteDetail(
  row: RawSenadoVotacaoRow
): LiveVoteDetail {
  const base = normalizeSenadoVoteListItem(row);
  const rawVotos = row.votos ?? [];
  const votos: LiveVoteIndividual[] = rawVotos.map((v) => {
    const votoRaw = v.siglaVotoParlamentar?.trim() || '—';
    return {
      parlamentarId: v.codigoParlamentar,
      nome: v.nomeParlamentar?.trim() || 'Senador(a)',
      partido: v.siglaPartidoParlamentar?.trim() || '—',
      uf: v.siglaUFParlamentar?.trim() || '—',
      votoRaw,
      votoNormalizado: normalizeSenadoVotePosition(votoRaw),
      fotoUrl: v.codigoParlamentar
        ? `https://www.senado.leg.br/senadores/img/fotos-oficiais/senador${v.codigoParlamentar}.jpg`
        : undefined,
    };
  });

  votos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  let sim = Number(row.totalVotosSim ?? 0);
  let nao = Number(row.totalVotosNao ?? 0);
  let abstencao = Number(row.totalVotosAbstencao ?? 0);
  let obstrucao = 0;

  if (sim === 0 && nao === 0 && abstencao === 0 && votos.length > 0) {
    for (const v of votos) {
      if (v.votoNormalizado === 'SIM') sim++;
      else if (v.votoNormalizado === 'NAO') nao++;
      else if (v.votoNormalizado === 'ABSTENCAO') abstencao++;
      else if (v.votoNormalizado === 'OBSTRUCAO') obstrucao++;
    }
  }

  return {
    ...base,
    proposicoesAfetadas: base.codigo
      ? [
          {
            codigo: base.codigo,
            ementa: base.ementa ?? '',
            url: row.codigoMateria
              ? `https://www25.senado.leg.br/web/atividade/materias/-/materia/${row.codigoMateria}`
              : undefined,
          },
        ]
      : [],
    orientacoesDisponiveis: false,
    orientacoes: [],
    votos,
    tally: {
      sim,
      nao,
      abstencao,
      obstrucao,
      total: sim + nao + abstencao + obstrucao,
    },
  };
}

async function fetchCamaraAgendaInternal(
  dataInicio: string,
  dataFim: string
): Promise<AgendaSession[]> {
  const url = `${CAMARA_API_BASE}/eventos?dataInicio=${dataInicio}&dataFim=${dataFim}&codTipoOrgao=26&itens=30&ordem=ASC&ordenarPor=dataHoraInicio`;
  const payload = await fetchJsonWithTimeout<{ dados?: RawCamaraEvento[] }>(url);
  const events = payload.dados ?? [];

  // Busca pauta apenas para sessões deliberativas (até 8 para respeitar timeout serverless)
  const targetEvents = events
    .filter((ev) => !/Solene/i.test(ev.descricaoTipo ?? ''))
    .slice(0, 8);

  const pautasByEventId = new Map<number, RawCamaraPautaItem[]>();
  await runWithConcurrency(targetEvents, MAX_CONCURRENCY, async (ev) => {
    try {
      const pautaRes = await fetchJsonWithTimeout<{
        dados?: RawCamaraPautaItem[];
      }>(`${CAMARA_API_BASE}/eventos/${ev.id}/pauta`, 6000);
      pautasByEventId.set(ev.id, pautaRes.dados ?? []);
    } catch {
      pautasByEventId.set(ev.id, []);
    }
  });

  return normalizeCamaraAgenda(events, pautasByEventId);
}

async function fetchSenadoAgendaInternal(
  dataInicio: string,
  daysCount: number
): Promise<AgendaSession[]> {
  const dates = Array.from({ length: Math.min(daysCount, 8) }, (_, i) =>
    addDaysIso(dataInicio, i)
  );
  const perDay = await runWithConcurrency(
    dates,
    MAX_CONCURRENCY,
    async (iso) => {
      const compact = isoDateToCompact(iso);
      const url = `${SENADO_API_BASE}/plenario/agenda/dia/${compact}.json`;
      const payload = await fetchJsonWithTimeout<RawSenadoAgendaPayload>(url);
      return normalizeSenadoAgendaDay(payload, iso);
    }
  );
  return perDay.flat();
}

export async function fetchAgendaWindow(options: {
  casa?: LiveHouseFilter;
  dias?: number;
  now?: Date;
}): Promise<AgendaWindowResponse> {
  const casa = options.casa ?? 'todas';
  const dias = Math.max(1, Math.min(14, options.dias ?? 7));
  const dataInicio = getTodayBrtIso(options.now);
  const dataFim = addDaysIso(dataInicio, dias - 1);

  const houseStatus: HouseStatusMap = {
    camara: { ok: true },
    senado: { ok: true },
  };
  const sessions: AgendaSession[] = [];

  const tasks: Array<Promise<void>> = [];

  if (casa === 'todas' || casa === 'camara') {
    tasks.push(
      fetchCamaraAgendaInternal(dataInicio, dataFim)
        .then((list) => {
          sessions.push(...list);
        })
        .catch((err) => {
          houseStatus.camara = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar agenda da Câmara',
          };
        })
    );
  }

  if (casa === 'todas' || casa === 'senado') {
    tasks.push(
      fetchSenadoAgendaInternal(dataInicio, dias)
        .then((list) => {
          sessions.push(...list);
        })
        .catch((err) => {
          houseStatus.senado = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar agenda do Senado',
          };
        })
    );
  }

  await Promise.allSettled(tasks);

  sessions.sort((a, b) => {
    const ka = `${a.data}T${a.hora ?? '99:99'}`;
    const kb = `${b.data}T${b.hora ?? '99:99'}`;
    return ka.localeCompare(kb);
  });

  return {
    fetchedAt: new Date().toISOString(),
    dataInicio,
    dataFim,
    sessions,
    houseStatus,
  };
}

async function fetchCamaraPropositionsBatch(
  propIds: number[]
): Promise<Map<number, { codigo: string; ementa: string }>> {
  const map = new Map<number, { codigo: string; ementa: string }>();
  if (propIds.length === 0) return map;

  const CHUNK_SIZE = 40;
  const chunks: number[][] = [];
  for (let i = 0; i < propIds.length; i += CHUNK_SIZE) {
    chunks.push(propIds.slice(i, i + CHUNK_SIZE));
  }

  await runWithConcurrency(chunks, 2, async (chunk) => {
    try {
      const qs = chunk.map((id) => `id=${id}`).join('&');
      const url = `${CAMARA_API_BASE}/proposicoes?${qs}&itens=100`;
      const payload = await fetchJsonWithTimeout<{
        dados?: Array<{
          id?: number;
          siglaTipo?: string;
          numero?: number | string;
          ano?: number | string;
          ementa?: string;
        }>;
      }>(url, 6000);
      for (const p of payload.dados ?? []) {
        if (!p.id) continue;
        const codigo =
          p.siglaTipo && p.numero && p.ano
            ? `${p.siglaTipo} ${p.numero}/${p.ano}`
            : '';
        if (codigo) {
          map.set(p.id, { codigo, ementa: p.ementa?.trim() || '' });
        }
      }
    } catch {
      // Fallback silencioso: mantém dados já disponíveis da votação
    }
  });

  return map;
}

async function fetchCamaraVotesRange(
  dataInicio: string,
  dataFim: string,
  maxPages = 1
): Promise<LiveVoteListItem[]> {
  const rawRows: RawCamaraVotacaoRow[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = `${CAMARA_API_BASE}/votacoes?dataInicio=${dataInicio}&dataFim=${dataFim}&idOrgao=180&ordem=DESC&ordenarPor=dataHoraRegistro&itens=100&pagina=${page}`;
    const payload = await fetchJsonWithTimeout<{
      dados?: RawCamaraVotacaoRow[];
      links?: Array<{ rel?: string }>;
    }>(url);
    const rows = payload.dados ?? [];
    rawRows.push(...rows);
    const hasNext = Boolean(payload.links?.some((l) => l.rel === 'next'));
    if (!hasNext || rows.length < 100) break;
  }

  const uniquePropIds = Array.from(
    new Set(
      rawRows
        .map((r) => extractPropositionIdFromVoteId(r.id))
        .filter((id): id is number => id !== null)
    )
  ).slice(0, 80);

  const propMap = await fetchCamaraPropositionsBatch(uniquePropIds);

  return rawRows.map((r) => {
    const propId = extractPropositionIdFromVoteId(r.id);
    const propInfo = propId !== null ? propMap.get(propId) : undefined;
    return normalizeCamaraVoteListItem(r, propInfo);
  });
}

async function fetchSenadoVotesRange(
  dataInicio: string,
  dataFim: string
): Promise<LiveVoteListItem[]> {
  const url = `${SENADO_API_BASE}/votacao?dataInicio=${dataInicio}&dataFim=${dataFim}`;
  const payload = await fetchJsonWithTimeout<RawSenadoVotacaoRow[]>(url);
  if (!Array.isArray(payload)) return [];
  return payload.map(normalizeSenadoVoteListItem);
}

function sortVotesDesc(votes: LiveVoteListItem[]): LiveVoteListItem[] {
  return [...votes].sort((a, b) => {
    const da = a.dataHoraRegistro || a.data;
    const db = b.dataHoraRegistro || b.data;
    return db.localeCompare(da);
  });
}

export async function fetchLiveVotesWindow(options: {
  casa?: LiveHouseFilter;
  dias?: number;
  now?: Date;
}): Promise<LiveVotesWindowResponse> {
  const casa = options.casa ?? 'todas';
  const dias = Math.max(1, Math.min(14, options.dias ?? 7));
  const dataFim = getTodayBrtIso(options.now);
  const dataInicio = addDaysIso(dataFim, -(dias - 1));

  const houseStatus: HouseStatusMap = {
    camara: { ok: true },
    senado: { ok: true },
  };
  const votes: LiveVoteListItem[] = [];
  const tasks: Array<Promise<void>> = [];

  if (casa === 'todas' || casa === 'camara') {
    tasks.push(
      fetchCamaraVotesRange(dataInicio, dataFim, 1)
        .then((list) => {
          votes.push(...list);
        })
        .catch((err) => {
          houseStatus.camara = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar votações da Câmara',
          };
        })
    );
  }

  if (casa === 'todas' || casa === 'senado') {
    tasks.push(
      fetchSenadoVotesRange(dataInicio, dataFim)
        .then((list) => {
          votes.push(...list);
        })
        .catch((err) => {
          houseStatus.senado = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar votações do Senado',
          };
        })
    );
  }

  await Promise.allSettled(tasks);

  return {
    fetchedAt: new Date().toISOString(),
    dataInicio,
    dataFim,
    votes: sortVotesDesc(votes),
    houseStatus,
  };
}

export async function fetchHistoryVotes(options: {
  casa?: LiveHouseFilter;
  ano: number;
  mes: number;
  now?: Date;
}): Promise<HistoryVotesResponse> {
  const casa = options.casa ?? 'todas';
  const { dataInicio, dataFim, isCurrentOrFutureMonth } = getMonthDateRange(
    options.ano,
    options.mes,
    options.now
  );

  const houseStatus: HouseStatusMap = {
    camara: { ok: true },
    senado: { ok: true },
  };
  const votes: LiveVoteListItem[] = [];
  const tasks: Array<Promise<void>> = [];

  if (casa === 'todas' || casa === 'camara') {
    tasks.push(
      fetchCamaraVotesRange(dataInicio, dataFim, 2)
        .then((list) => {
          votes.push(...list);
        })
        .catch((err) => {
          houseStatus.camara = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar histórico da Câmara',
          };
        })
    );
  }

  if (casa === 'todas' || casa === 'senado') {
    tasks.push(
      fetchSenadoVotesRange(dataInicio, dataFim)
        .then((list) => {
          votes.push(...list);
        })
        .catch((err) => {
          houseStatus.senado = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Erro ao consultar histórico do Senado',
          };
        })
    );
  }

  await Promise.allSettled(tasks);

  return {
    fetchedAt: new Date().toISOString(),
    ano: options.ano,
    mes: options.mes,
    dataInicio,
    dataFim,
    isCurrentOrFutureMonth,
    votes: sortVotesDesc(votes),
    houseStatus,
  };
}

export async function fetchVoteDetail(
  casa: HouseType,
  id: string
): Promise<LiveVoteDetail | null> {
  if (casa === 'camara') {
    const encoded = encodeURIComponent(id);
    const [detailRes, votosRes, orientRes] = await Promise.allSettled([
      fetchJsonWithTimeout<{ dados?: RawCamaraVotacaoDetail }>(
        `${CAMARA_API_BASE}/votacoes/${encoded}`
      ),
      fetchJsonWithTimeout<{ dados?: RawCamaraVotoRow[] }>(
        `${CAMARA_API_BASE}/votacoes/${encoded}/votos`
      ),
      fetchJsonWithTimeout<{ dados?: RawCamaraOrientacaoRow[] }>(
        `${CAMARA_API_BASE}/votacoes/${encoded}/orientacoes`
      ),
    ]);

    if (detailRes.status !== 'fulfilled' || !detailRes.value.dados) {
      if (detailRes.status === 'rejected') {
        const msg =
          detailRes.reason instanceof Error ? detailRes.reason.message : '';
        if (msg.includes('HTTP 404')) return null;
        throw detailRes.reason;
      }
      return null;
    }

    const rawVotos =
      votosRes.status === 'fulfilled' ? (votosRes.value.dados ?? []) : [];
    const rawOrientacoes =
      orientRes.status === 'fulfilled' ? (orientRes.value.dados ?? []) : [];

    return normalizeCamaraVoteDetail(
      detailRes.value.dados,
      rawVotos,
      rawOrientacoes
    );
  }

  // Senado: formato "{YYYY-MM-DD}_{codigoSessaoVotacao}"
  if (id.includes('_')) {
    const [dataSessao, code] = id.split('_');
    const list = await fetchJsonWithTimeout<RawSenadoVotacaoRow[]>(
      `${SENADO_API_BASE}/votacao?dataInicio=${dataSessao}&dataFim=${dataSessao}`
    );
    if (!Array.isArray(list)) return null;
    const match = list.find(
      (r) => String(r.codigoSessaoVotacao ?? '') === code
    );
    return match ? normalizeSenadoVoteDetail(match) : null;
  }

  // Fallback se vier apenas o código numérico
  const list = await fetchJsonWithTimeout<RawSenadoVotacaoRow[]>(
    `${SENADO_API_BASE}/votacao?codigoSessaoVotacao=${encodeURIComponent(id)}`
  );
  if (!Array.isArray(list)) return null;
  const match = list.find((r) => String(r.codigoSessaoVotacao ?? '') === id);
  return match ? normalizeSenadoVoteDetail(match) : null;
}
