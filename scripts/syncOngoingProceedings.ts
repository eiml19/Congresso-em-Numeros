import fs from 'node:fs';
import path from 'node:path';
import { findOngoingProceedings } from '@/data/ongoingProceedings';
import { lookupInNameMap, normalizeName } from '@/lib/normalizeName';
import {
  HouseType,
  OngoingProceeding,
  Parliamentarian,
} from '@/types/parliament';

const CAMARA_API_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const SENADO_API_BASE = 'https://legis.senado.leg.br/dadosabertos';
const SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  'public/data/parliamentarians-snapshot.json'
);
const SNAPSHOT_57_PATH = path.resolve(
  process.cwd(),
  'public/data/snapshot-57.json'
);
const SNAPSHOT_58_PATH = path.resolve(
  process.cwd(),
  'public/data/snapshot-58.json'
);

const CLOSED_STATUS_REGEX =
  /arquivad|tramita[cç][aã]o finalizada|retirad|prejudicad|rejeitad|devolvid|encerrad|transformad/i;

const HONORIFIC_PREFIX_REGEX =
  /^(?:(?:d[oa]s?|exm[oa]\.?|sr[a]?\.?|senhor(?:a|es|as)?|deputad[oa]s?|senador(?:a|es|as)?|federais|federal)\s+)+/i;

const TRAILING_NOISE_REGEX =
  /\s*(?:protocolizad[oa].*|com\s+(?:base|fundamento).*|nos\s+termos.*|em\s+raz[aã]o.*|por\s+supost[oa].*|por\s+procedimento.*|alega[cç][aã]o.*|imputa[cç][aã]o.*|aditamento.*|\.)\s*$/i;

interface SnapshotFile {
  updatedAt: string;
  meta: {
    legislaturaAtual?: number;
    [key: string]: unknown;
  };
  items: Parliamentarian[];
}

interface CamaraLink {
  rel: string;
  href: string;
}

interface CamaraRepListItem {
  id: number;
  uri: string;
  siglaTipo: string;
  codTipo: number;
  numero: number;
  ano: number;
  ementa: string;
}

interface CamaraRepListResponse {
  dados: CamaraRepListItem[];
  links?: CamaraLink[];
}

interface CamaraRepDetailResponse {
  dados: {
    id: number;
    siglaTipo: string;
    numero: number;
    ano: number;
    ementa?: string;
    dataApresentacao?: string;
    urlInteiroTeor?: string | null;
    statusProposicao?: {
      dataHora?: string;
      siglaOrgao?: string;
      descricaoTramitacao?: string | null;
      descricaoSituacao?: string | null;
      despacho?: string | null;
    };
  };
}

interface SenadoProcessItem {
  id: number;
  codigoMateria?: number;
  identificacao: string;
  dataApresentacao?: string;
  dataSituacaoAtual?: string;
  ementa?: string;
  enteIdentificador?: string;
  situacaoAtual?: string;
  tipoDocumento?: string;
  tramitando?: string;
  urlDocumento?: string;
  autoria?: string;
}

async function fetchJsonWithRetry<T>(url: string, retries = 4): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CongressoEmNumeros/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (
        (res.status === 429 ||
          res.status === 500 ||
          res.status === 502 ||
          res.status === 503) &&
        i < retries - 1
      ) {
        const delay = 1000 * 2 ** i;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} on ${url}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (i < retries - 1) {
        const delay = 1000 * 2 ** i;
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

function buildNameLookup(
  items: Parliamentarian[],
  casa: HouseType
): Map<string, Parliamentarian[]> {
  const map = new Map<string, Parliamentarian[]>();
  const add = (key: string, p: Parliamentarian) => {
    if (!key) return;
    const existing = map.get(key) ?? [];
    if (!existing.some((x) => x.id === p.id)) {
      existing.push(p);
      map.set(key, existing);
    }
  };
  for (const p of items) {
    if (p.casa !== casa) continue;
    add(normalizeName(p.nome), p);
    add(normalizeName(p.officialDetails?.nomeCivil), p);
  }
  return map;
}

function matchParliamentarian(
  rawName: string,
  lookup: Map<string, Parliamentarian[]>
): Parliamentarian | null {
  const cleaned = rawName
    .replace(HONORIFIC_PREFIX_REGEX, '')
    .replace(TRAILING_NOISE_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();
  const norm = normalizeName(cleaned);
  if (!norm || norm.length < 4) return null;

  // Ignora trechos que claramente não são nomes de parlamentares
  if (
    /^(?:partido|congresso|mesa|camara|senado|quebra|decoro|alegacao|em|de|do|da)$/i.test(
      norm
    )
  ) {
    return null;
  }

  const hit = lookupInNameMap(lookup, [cleaned]);
  if (!hit) return null;
  // Prefere parlamentar ativo (57.ª Leg.) se houver homônimo em transição
  if (hit.value.length === 1) return hit.value[0];
  const active = hit.value.filter((p) => !p.id.startsWith('tse2026-'));
  return active.length === 1 ? active[0] : null;
}

function parseCamaraTargets(ementa: string): string[] {
  const match = ementa.match(
    /em\s+(?:desfavor|face)\s+d[oa]s?\s+([\s\S]+?)(?:,\s*protocolizad|\s+protocolizad|,\s*por\s+supost|\s+por\s+supost|,\s*por\s+procedimento|\s+por\s+procedimento|,\s*em\s+raz[aã]o|\s+em\s+raz[aã]o|\.\s*Alega|\.\s*Imputa|\.\s*$|$)/i
  );
  if (!match) return [];

  let segment = match[1]
    .replace(/\s+/g, ' ')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();

  // Normaliza marcadores de lista em múltiplas sentenças ("... e das Senhoras Deputadas ...")
  segment = segment.replace(
    /\s+e\s+d[oa]s?\s+(?:senhor(?:a|es|as)?\s+)?(?:deputad[oa]s?\s+)/gi,
    ', '
  );
  segment = segment.replace(HONORIFIC_PREFIX_REGEX, '').trim();

  const commaParts = segment
    .split(/,\s*|\s*;\s*/)
    .flatMap((part) => part.split(/\s+e\s+/i))
    .map((part) =>
      part
        .replace(HONORIFIC_PREFIX_REGEX, '')
        .replace(TRAILING_NOISE_REGEX, '')
        .trim()
    )
    .filter((part) => part.length >= 4);

  return Array.from(new Set(commaParts));
}

function parseSenadoTargets(ementa: string): string[] {
  const match = ementa.match(
    /em\s+(?:face|desfavor)\s+d[oa]s?\s+senador(?:a|es|as)?\s+([\s\S]+?)(?:,\s*com\s+(?:base|fundamento)|\s+com\s+(?:base|fundamento)|,\s*nos\s+termos|\s+nos\s+termos|,\s*por\s+|\s+por\s+|\.|$)/i
  );
  if (!match) return [];

  const segment = match[1].replace(/\s+/g, ' ').trim();
  const parts = segment
    .split(/,\s*|\s+e\s+/i)
    .map((part) =>
      part
        .replace(HONORIFIC_PREFIX_REGEX, '')
        .replace(TRAILING_NOISE_REGEX, '')
        .trim()
    )
    .filter((part) => part.length >= 4);

  return Array.from(new Set(parts));
}

function formatPtBrDate(isoDate?: string): string | null {
  if (!isoDate) return null;
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function normalizeCaseKey(caseNumber: string): string {
  return normalizeName(caseNumber).replace(/\s+/g, '');
}

function isJudicialProceeding(proc: OngoingProceeding): boolean {
  const body = proc.courtOrBody.toLowerCase();
  return !body.includes('conselho de ética') && !body.includes('conselho de etica');
}

function sortProceedings(list: OngoingProceeding[]): OngoingProceeding[] {
  return [...list].sort((a, b) => {
    const aJud = isJudicialProceeding(a);
    const bJud = isJudicialProceeding(b);
    if (aJud !== bJud) return aJud ? -1 : 1;

    // Extrai ano/número para ordenar mais recentes primeiro (ex.: REP 10/2026 > REP 2/2026)
    const parseNum = (s: string) => {
      const m = s.match(/(\d+)\s*\/\s*(\d{4})/);
      if (!m) return { year: 0, num: 0 };
      return { year: Number(m[2]), num: Number(m[1]) };
    };
    const pa = parseNum(a.caseNumber);
    const pb = parseNum(b.caseNumber);
    if (pa.year !== pb.year) return pb.year - pa.year;
    if (pa.num !== pb.num) return pb.num - pa.num;
    return a.caseNumber.localeCompare(b.caseNumber, 'pt-BR');
  });
}

async function fetchCamaraEthics(
  lookup: Map<string, Parliamentarian[]>,
  verifiedAt: string
): Promise<{
  byId: Map<string, OngoingProceeding[]>;
  stats: {
    totalListed: number;
    openCount: number;
    closedSkipped: number;
    matchedLinks: number;
    unmatchedEmentas: string[];
  };
}> {
  const allItems: CamaraRepListItem[] = [];
  let nextUrl: string | null =
    `${CAMARA_API_BASE}/proposicoes?siglaTipo=REP&dataApresentacaoInicio=2023-02-01&itens=100&ordem=DESC&ordenarPor=id`;

  while (nextUrl) {
    const page: CamaraRepListResponse =
      await fetchJsonWithRetry<CamaraRepListResponse>(nextUrl);
    allItems.push(...(page.dados ?? []));
    const nextLink: CamaraLink | undefined = (page.links ?? []).find(
      (l) => l.rel === 'next'
    );
    nextUrl = nextLink?.href ?? null;
  }

  const byId = new Map<string, OngoingProceeding[]>();
  const unmatchedEmentas: string[] = [];
  let openCount = 0;
  let closedSkipped = 0;
  let matchedLinks = 0;

  const details = await mapWithConcurrency(allItems, 5, async (item) => {
    const res = await fetchJsonWithRetry<CamaraRepDetailResponse>(
      `${CAMARA_API_BASE}/proposicoes/${item.id}`
    );
    return { item, detail: res.dados };
  });

  for (const { item, detail } of details) {
    const situacaoRaw = (detail.statusProposicao?.descricaoSituacao ?? '').trim();
    const tramitacaoRaw = (
      detail.statusProposicao?.descricaoTramitacao ?? ''
    ).trim();
    const despachoRaw = (detail.statusProposicao?.despacho ?? '').trim();

    if (situacaoRaw && CLOSED_STATUS_REGEX.test(situacaoRaw)) {
      closedSkipped += 1;
      continue;
    }
    if (!situacaoRaw && CLOSED_STATUS_REGEX.test(tramitacaoRaw)) {
      closedSkipped += 1;
      continue;
    }

    openCount += 1;
    const ementa = (detail.ementa || item.ementa || '').replace(/\s+/g, ' ').trim();
    const targets = parseCamaraTargets(ementa);
    const caseNumber = `REP ${detail.numero}/${detail.ano}`;
    const dataApres = formatPtBrDate(detail.dataApresentacao);

    let statusText = situacaoRaw
      ? `Em trâmite no Conselho de Ética — ${situacaoRaw} (sem condenação)`
      : tramitacaoRaw
        ? `Em trâmite — ${tramitacaoRaw} (sem condenação)`
        : 'Em trâmite no Conselho de Ética (sem condenação)';

    if (!situacaoRaw && despachoRaw && /REC\s+n\.?\s*\d+\/\d{4}/i.test(despachoRaw)) {
      const recMatch = despachoRaw.match(/REC\s+n\.?\s*(\d+\/\d{4})/i);
      if (recMatch) {
        statusText = `Em trâmite (recurso REC ${recMatch[1]} pendente, sem condenação)`;
      }
    }

    const titleBase =
      targets.length > 1
        ? `Representação coletiva por quebra de decoro parlamentar (${targets.length} deputados citados)`
        : 'Representação por quebra de decoro parlamentar';

    const proc: OngoingProceeding = {
      title: dataApres ? `${titleBase} — protocolada em ${dataApres}` : titleBase,
      courtOrBody: 'Conselho de Ética e Decoro Parlamentar da Câmara (COETICA)',
      caseNumber,
      status: statusText,
      sourceUrl: `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${detail.id}`,
      verifiedAt,
    };

    const matchedInRep: Parliamentarian[] = [];
    const unmatchedTargets: string[] = [];
    for (const target of targets) {
      const p = matchParliamentarian(target, lookup);
      if (p) {
        if (!matchedInRep.some((x) => x.id === p.id)) {
          matchedInRep.push(p);
        }
      } else {
        unmatchedTargets.push(target);
      }
    }

    if (matchedInRep.length === 0) {
      unmatchedEmentas.push(`${caseNumber} [${situacaoRaw || tramitacaoRaw || 'vazio'}]: ${ementa}`);
    } else {
      for (const p of matchedInRep) {
        const list = byId.get(p.id) ?? [];
        list.push(proc);
        byId.set(p.id, list);
        matchedLinks += 1;
      }
      if (unmatchedTargets.length > 0) {
        unmatchedEmentas.push(
          `${caseNumber} (alvos não encontrados no snapshot: ${unmatchedTargets.join(', ')})`
        );
      }
    }
  }

  return {
    byId,
    stats: {
      totalListed: allItems.length,
      openCount,
      closedSkipped,
      matchedLinks,
      unmatchedEmentas,
    },
  };
}

async function fetchSenadoEthics(
  lookup: Map<string, Parliamentarian[]>,
  verifiedAt: string
): Promise<{
  byId: Map<string, OngoingProceeding[]>;
  stats: {
    totalListed: number;
    openCount: number;
    closedSkipped: number;
    matchedLinks: number;
    unmatchedEmentas: string[];
  };
}> {
  const [denList, repList] = await Promise.all([
    fetchJsonWithRetry<SenadoProcessItem[]>(
      `${SENADO_API_BASE}/processo?tramitando=S&sigla=DEN`
    ),
    fetchJsonWithRetry<SenadoProcessItem[]>(
      `${SENADO_API_BASE}/processo?tramitando=S&sigla=REP`
    ),
  ]);

  const combined = [
    ...(Array.isArray(denList) ? denList : []),
    ...(Array.isArray(repList) ? repList : []),
  ];

  const byId = new Map<string, OngoingProceeding[]>();
  const unmatchedEmentas: string[] = [];
  let openCount = 0;
  let closedSkipped = 0;
  let matchedLinks = 0;

  for (const item of combined) {
    // Exclui explicitamente PCE (petições preliminares não admitidas)
    if (/^PCE\b/i.test(item.identificacao)) {
      closedSkipped += 1;
      continue;
    }
    if (String(item.tramitando ?? '').toLowerCase() !== 'sim') {
      closedSkipped += 1;
      continue;
    }
    const ementa = (item.ementa ?? '').replace(/\s+/g, ' ').trim();
    const isEthics =
      item.enteIdentificador === 'CEDP' ||
      /decoro|disciplinar|etica|ética/i.test(ementa);
    if (!isEthics) {
      closedSkipped += 1;
      continue;
    }

    openCount += 1;
    const targets = parseSenadoTargets(ementa);
    const dataApres = formatPtBrDate(item.dataApresentacao);
    const tipoLabel = item.identificacao.startsWith('DEN')
      ? 'Denúncia disciplinar no Conselho de Ética do Senado'
      : 'Representação disciplinar no Conselho de Ética do Senado';

    const proc: OngoingProceeding = {
      title: dataApres ? `${tipoLabel} — protocolada em ${dataApres}` : tipoLabel,
      courtOrBody: 'Conselho de Ética e Decoro Parlamentar do Senado (CEDP)',
      caseNumber: item.identificacao,
      status: item.situacaoAtual
        ? `Em trâmite no Conselho de Ética — ${item.situacaoAtual} (sem condenação)`
        : 'Em trâmite no Conselho de Ética (sem condenação)',
      sourceUrl: item.codigoMateria
        ? `https://www25.senado.leg.br/web/atividade/materias/-/materia/${item.codigoMateria}`
        : item.urlDocumento || 'https://www.senado.leg.br/',
      verifiedAt,
    };

    const matchedInItem: Parliamentarian[] = [];
    for (const target of targets) {
      const p = matchParliamentarian(target, lookup);
      if (p && !matchedInItem.some((x) => x.id === p.id)) {
        matchedInItem.push(p);
      }
    }

    if (matchedInItem.length === 0) {
      unmatchedEmentas.push(`${item.identificacao}: ${ementa}`);
    } else {
      for (const p of matchedInItem) {
        const list = byId.get(p.id) ?? [];
        list.push(proc);
        byId.set(p.id, list);
        matchedLinks += 1;
      }
    }
  }

  return {
    byId,
    stats: {
      totalListed: combined.length,
      openCount,
      closedSkipped,
      matchedLinks,
      unmatchedEmentas,
    },
  };
}

function mergeProceedings(
  existing: OngoingProceeding[] | undefined,
  judicial: OngoingProceeding[],
  camaraEthics: OngoingProceeding[] | null,
  senadoEthics: OngoingProceeding[] | null,
  casa: HouseType
): OngoingProceeding[] {
  const result: OngoingProceeding[] = [];
  const seen = new Set<string>();

  const pushUnique = (proc: OngoingProceeding) => {
    const key = normalizeCaseKey(proc.caseNumber);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(proc);
  };

  for (const j of judicial) pushUnique(j);

  const ethicsList = casa === 'camara' ? camaraEthics : senadoEthics;
  if (ethicsList !== null) {
    for (const e of ethicsList) pushUnique(e);
  } else {
    // Se a API da Casa falhou temporariamente, preserva os registros anteriores do Conselho de Ética
    for (const prev of existing ?? []) {
      if (!isJudicialProceeding(prev)) pushUnique(prev);
    }
  }

  return sortProceedings(result);
}

async function main() {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(`Snapshot não encontrado em ${SNAPSHOT_PATH}`);
  }

  const rawText = fs.readFileSync(SNAPSHOT_PATH, 'utf8');
  const snapshot = JSON.parse(rawText) as SnapshotFile;
  const verifiedAt = new Date().toISOString().slice(0, 10);

  const camaraLookup = buildNameLookup(snapshot.items, 'camara');
  const senadoLookup = buildNameLookup(snapshot.items, 'senado');

  let camaraOk = true;
  let camaraById = new Map<string, OngoingProceeding[]>();
  let camaraStats = {
    totalListed: 0,
    openCount: 0,
    closedSkipped: 0,
    matchedLinks: 0,
    unmatchedEmentas: [] as string[],
  };

  try {
    console.log('Consultando Câmara COETICA (REP desde 2023-02-01)...');
    const res = await fetchCamaraEthics(camaraLookup, verifiedAt);
    camaraById = res.byId;
    camaraStats = res.stats;
  } catch (err) {
    camaraOk = false;
    console.warn('⚠️ Falha ao consultar Câmara COETICA (preservando dados anteriores):', err);
  }

  let senadoOk = true;
  let senadoById = new Map<string, OngoingProceeding[]>();
  let senadoStats = {
    totalListed: 0,
    openCount: 0,
    closedSkipped: 0,
    matchedLinks: 0,
    unmatchedEmentas: [] as string[],
  };

  try {
    console.log('Consultando Senado CEDP (DEN e REP em tramitação)...');
    const res = await fetchSenadoEthics(senadoLookup, verifiedAt);
    senadoById = res.byId;
    senadoStats = res.stats;
  } catch (err) {
    senadoOk = false;
    console.warn('⚠️ Falha ao consultar Senado CEDP (preservando dados anteriores):', err);
  }

  let affectedParliamentarians = 0;
  let totalProceedings = 0;
  let totalJudicial = 0;
  let totalEthics = 0;

  const updatedItems = snapshot.items.map((p) => {
    const judicial = findOngoingProceedings(
      p.casa,
      p.officialId,
      p.officialDetails?.nomeCivil,
      p.nome,
      p.uf
    );
    const merged = mergeProceedings(
      p.ongoingProceedings,
      judicial,
      camaraOk ? (camaraById.get(p.id) ?? []) : null,
      senadoOk ? (senadoById.get(p.id) ?? []) : null,
      p.casa
    );

    if (merged.length > 0) {
      affectedParliamentarians += 1;
      totalProceedings += merged.length;
      for (const proc of merged) {
        if (isJudicialProceeding(proc)) totalJudicial += 1;
        else totalEthics += 1;
      }
      return { ...p, ongoingProceedings: merged };
    }

    if (p.ongoingProceedings && p.ongoingProceedings.length > 0) {
      const rest = { ...p };
      delete rest.ongoingProceedings;
      return rest;
    }

    return p;
  });

  // Mantém estritamente inalterados updatedAt, objectiveScore, baseObjectiveScore, pillars e integrityFactor
  const output: SnapshotFile = {
    ...snapshot,
    items: updatedItems,
  };
  const serialized = JSON.stringify(output, null, 2);
  fs.writeFileSync(SNAPSHOT_PATH, serialized, 'utf8');

  const activeLeg = snapshot.meta?.legislaturaAtual ?? 57;
  if (activeLeg === 57 && fs.existsSync(SNAPSHOT_57_PATH)) {
    fs.writeFileSync(SNAPSHOT_57_PATH, serialized, 'utf8');
  } else if (activeLeg === 58 && fs.existsSync(SNAPSHOT_58_PATH)) {
    fs.writeFileSync(SNAPSHOT_58_PATH, serialized, 'utf8');
  }

  console.log('\n=== Resumo da Sincronização de Processos em Andamento ===');
  console.log(`Data de verificação: ${verifiedAt}`);
  console.log(
    `Câmara COETICA (REP): ${camaraStats.totalListed} listadas | ${camaraStats.openCount} abertas | ${camaraStats.closedSkipped} arquivadas/finalizadas ignoradas | ${camaraStats.matchedLinks} vínculos ativos`
  );
  console.log(
    `Senado CEDP (DEN/REP): ${senadoStats.totalListed} listadas | ${senadoStats.openCount} abertas | ${senadoStats.closedSkipped} ignoradas | ${senadoStats.matchedLinks} vínculos ativos`
  );
  console.log(
    `Total no snapshot: ${totalProceedings} registros (${totalJudicial} judiciais + ${totalEthics} Conselho de Ética) em ${affectedParliamentarians} parlamentares`
  );
  console.log('Nota Objetiva e F_integridade preservados intactos (impacto = 0,00).');

  if (camaraStats.unmatchedEmentas.length > 0) {
    console.log('\nNão casadas — Câmara (esperado para ex-parlamentares):');
    for (const line of camaraStats.unmatchedEmentas) {
      console.log(`  - ${line}`);
    }
  }
  if (senadoStats.unmatchedEmentas.length > 0) {
    console.log('\nNão casadas — Senado:');
    for (const line of senadoStats.unmatchedEmentas) {
      console.log(`  - ${line}`);
    }
  }

  console.log('\nParlamentares com processos em andamento:');
  for (const p of updatedItems) {
    if (!p.ongoingProceedings?.length) continue;
    const cases = p.ongoingProceedings.map((x) => x.caseNumber).join(', ');
    console.log(
      `  • ${p.nome} (${p.partido}-${p.uf}, ${p.casa}): ${p.ongoingProceedings.length} [${cases}]`
    );
  }
}

main().catch((err) => {
  console.error('Erro em syncOngoingProceedings:', err);
  process.exit(1);
});
