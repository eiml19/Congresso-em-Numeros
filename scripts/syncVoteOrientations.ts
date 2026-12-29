import fs from 'node:fs';
import path from 'node:path';
import { KEY_BILLS } from '@/data/mockData';
import {
  AlignmentCounts,
  createEmptyAlignmentCounts,
  evaluateVoteAgainstOrientation,
  finalizeAlignmentMetric,
  normalizeBancadaKey,
  normalizeCamaraVotePosition,
  normalizeOrientation,
  normalizePartyToken,
  resolveGovFormalOrientation,
  resolvePartyFormalOrientation,
} from '@/lib/voteAlignment';
import type {
  FormalOrientationValue,
  KeyBillFormalOrientation,
  Parliamentarian,
} from '@/types/parliament';

const YEARS = [2023, 2024, 2025, 2026];
const CURRENT_YEAR = 2026;
const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data', 'cache');
const SNAPSHOT_PATH = path.join(
  ROOT,
  'public',
  'data',
  'parliamentarians-snapshot.json'
);
const SNAPSHOT_57_PATH = path.join(ROOT, 'public', 'data', 'snapshot-57.json');

interface YearOrientationCache {
  year: number;
  syncedAt: string;
  rollCallsWithOrientation: number;
  rollCallsWithoutOrientation: number;
  failed: boolean;
  byDepId: Record<
    string,
    {
      party: AlignmentCounts;
      gov: AlignmentCounts;
    }
  >;
}

interface SnapshotFile {
  updatedAt: string;
  meta: Record<string, unknown>;
  items: Parliamentarian[];
}

interface CamaraOrientationBulkRow {
  idVotacao?: string;
  siglaBancada?: string;
  orientacao?: string;
}

interface CamaraVoteBulkRow {
  idVotacao?: string;
  voto?: string;
  deputado_?: {
    id?: string | number;
    siglaPartido?: string;
  };
}

async function fetchJsonWithRetry<T>(
  url: string,
  retries = 4,
  timeoutMs = 30000
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CongressoEmNumeros/2.0',
        },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} on ${url}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      const delay = 1000 * Math.pow(2, i);
      console.warn(
        `  [retry ${i + 1}/${retries}] Falha em ${url}: ${err instanceof Error ? err.message : err}. Aguardando ${delay}ms...`
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

function mergeCounts(target: AlignmentCounts, add: AlignmentCounts) {
  target.alignedVotes += add.alignedVotes;
  target.divergentVotes += add.divergentVotes;
  target.abstencoes += add.abstencoes;
  target.obstrucoes += add.obstrucoes;
  target.ausencias += add.ausencias;
}

async function processCamaraYear(
  year: number,
  forceFull: boolean
): Promise<YearOrientationCache> {
  const cachePath = path.join(CACHE_DIR, `camara-orientations-${year}.json`);
  const isClosedYear = year < CURRENT_YEAR;

  if (isClosedYear && !forceFull && fs.existsSync(cachePath)) {
    const cached = JSON.parse(
      fs.readFileSync(cachePath, 'utf8')
    ) as YearOrientationCache;
    console.log(
      `[Câmara ${year}] Cache reutilizado: ${cached.rollCallsWithOrientation} votações com orientação, ${cached.rollCallsWithoutOrientation} sem.`
    );
    return cached;
  }

  console.log(`[Câmara ${year}] Baixando orientações e votos nominais em lote...`);
  const oriUrl = `https://dadosabertos.camara.leg.br/arquivos/votacoesOrientacoes/json/votacoesOrientacoes-${year}.json`;
  const votosUrl = `https://dadosabertos.camara.leg.br/arquivos/votacoesVotos/json/votacoesVotos-${year}.json`;

  const [oriRes, votosRes] = await Promise.all([
    fetchJsonWithRetry<{ dados?: CamaraOrientationBulkRow[] }>(oriUrl),
    fetchJsonWithRetry<{ dados?: CamaraVoteBulkRow[] }>(votosUrl),
  ]);

  const oriRows = oriRes.dados ?? [];
  const voteRows = votosRes.dados ?? [];

  // Mapa: idVotacao -> Map<bancadaNormalizada, orientacao>
  const orientationsByRollCall = new Map<
    string,
    Map<string, FormalOrientationValue>
  >();
  for (const row of oriRows) {
    const vid = String(row.idVotacao ?? '').trim();
    if (!vid) continue;
    const ori = normalizeOrientation(row.orientacao);
    if (!ori) continue;
    const bancadaKey = normalizeBancadaKey(row.siglaBancada);
    if (!bancadaKey) continue;
    let map = orientationsByRollCall.get(vid);
    if (!map) {
      map = new Map();
      orientationsByRollCall.set(vid, map);
    }
    map.set(bancadaKey, ori);
  }

  const seenRollCalls = new Set<string>();
  const rollCallsWithOri = new Set<string>();
  const rollCallsWithoutOri = new Set<string>();
  const byDepId: YearOrientationCache['byDepId'] = {};

  for (const row of voteRows) {
    const vid = String(row.idVotacao ?? '').trim();
    const depId = String(row.deputado_?.id ?? '').trim();
    if (!vid || !depId) continue;

    if (!seenRollCalls.has(vid)) {
      seenRollCalls.add(vid);
      if (orientationsByRollCall.has(vid)) rollCallsWithOri.add(vid);
      else rollCallsWithoutOri.add(vid);
    }

    const oriMap = orientationsByRollCall.get(vid);
    if (!oriMap) continue;

    const vote = normalizeCamaraVotePosition(row.voto);
    if (!vote) continue;

    let entry = byDepId[depId];
    if (!entry) {
      entry = {
        party: createEmptyAlignmentCounts(),
        gov: createEmptyAlignmentCounts(),
      };
      byDepId[depId] = entry;
    }

    // 1) Fidelidade partidária / federação oficial
    const partyAtVote = String(row.deputado_?.siglaPartido ?? '');
    const partyOri = resolvePartyFormalOrientation(partyAtVote, oriMap);
    const partyOutcome = evaluateVoteAgainstOrientation(vote, partyOri);
    if (partyOutcome !== 'excluded') {
      if (vote === 'OBSTRUCAO') entry.party.obstrucoes++;
      if (partyOutcome === 'aligned') entry.party.alignedVotes++;
      else if (partyOutcome === 'divergent') entry.party.divergentVotes++;
      else if (partyOutcome === 'abstencao') entry.party.abstencoes++;
      else if (partyOutcome === 'ausente') entry.party.ausencias++;
    }

    // 2) Alinhamento ao Governo
    const govOri = resolveGovFormalOrientation(oriMap);
    const govOutcome = evaluateVoteAgainstOrientation(vote, govOri);
    if (govOutcome !== 'excluded') {
      if (vote === 'OBSTRUCAO') entry.gov.obstrucoes++;
      if (govOutcome === 'aligned') entry.gov.alignedVotes++;
      else if (govOutcome === 'divergent') entry.gov.divergentVotes++;
      else if (govOutcome === 'abstencao') entry.gov.abstencoes++;
      else if (govOutcome === 'ausente') entry.gov.ausencias++;
    }
  }

  const result: YearOrientationCache = {
    year,
    syncedAt: new Date().toISOString(),
    rollCallsWithOrientation: rollCallsWithOri.size,
    rollCallsWithoutOrientation: rollCallsWithoutOri.size,
    failed: false,
    byDepId,
  };

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(result), 'utf8');

  console.log(
    `[Câmara ${year}] Coletado: ${result.rollCallsWithOrientation} votações com orientação formal, ${result.rollCallsWithoutOrientation} sem orientação (${Object.keys(byDepId).length} deputados).`
  );

  return result;
}

async function fetchKeyBillFormalOrientations(): Promise<{
  map: Record<string, KeyBillFormalOrientation>;
  failures: string[];
}> {
  const map: Record<string, KeyBillFormalOrientation> = {};
  const failures: string[] = [];

  console.log(
    `[Projetos-Chave] Buscando orientações formais oficiais na Câmara (${KEY_BILLS.filter((b) => b.camaraVotacaoId).length} votações)...`
  );

  for (const bill of KEY_BILLS) {
    if (!bill.camaraVotacaoId) {
      map[bill.id] = {
        govOrientation: null,
        partyOrientations: {},
        senadoAvailable: false,
      };
      continue;
    }

    try {
      const url = `https://dadosabertos.camara.leg.br/api/v2/votacoes/${encodeURIComponent(bill.camaraVotacaoId)}/orientacoes`;
      const res = await fetchJsonWithRetry<{
        dados?: Array<{
          siglaPartidoBloco?: string;
          orientacaoVoto?: string;
        }>;
      }>(url, 3, 20000);

      let govOrientation: FormalOrientationValue | null = null;
      const partyOrientations: Record<string, FormalOrientationValue> = {};

      for (const row of res.dados ?? []) {
        const rawBancada = String(row.siglaPartidoBloco ?? '').trim();
        const ori = normalizeOrientation(row.orientacaoVoto);
        if (!rawBancada || !ori) continue;

        const key = normalizeBancadaKey(rawBancada);
        if (key === 'GOVERNO') {
          govOrientation = ori;
          continue;
        }
        if (
          key === 'OPOSICAO' ||
          key === 'MAIORIA' ||
          key === 'MINORIA' ||
          !key
        ) {
          continue;
        }

        const displayLabel = key.startsWith('FDR ')
          ? rawBancada
          : normalizePartyToken(rawBancada);
        partyOrientations[displayLabel] = ori;
      }

      map[bill.id] = {
        camaraVotacaoId: bill.camaraVotacaoId,
        govOrientation,
        partyOrientations,
        senadoAvailable: false,
      };

      console.log(
        `  - ${bill.codigo}: Gov=${govOrientation ?? 'Sem orientação'} | ${Object.keys(partyOrientations).length} bancada(s)`
      );
      await new Promise((r) => setTimeout(r, 150));
    } catch (err) {
      failures.push(
        `${bill.codigo} (${bill.camaraVotacaoId}): ${err instanceof Error ? err.message : String(err)}`
      );
      map[bill.id] = {
        camaraVotacaoId: bill.camaraVotacaoId,
        govOrientation: null,
        partyOrientations: {},
        senadoAvailable: false,
      };
    }
  }

  return { map, failures };
}

async function main() {
  const forceFull = process.argv.includes('--force-full');
  console.log(
    `=== Sincronização de Orientações Formais (57.ª Legislatura 2023–2026) ${forceFull ? '[FORCE FULL]' : '[CACHE INCREMENTAL]'} ===`
  );

  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(`Snapshot não encontrado: ${SNAPSHOT_PATH}`);
  }

  const sizeBefore = fs.statSync(SNAPSHOT_PATH).size;
  const snapshot = JSON.parse(
    fs.readFileSync(SNAPSHOT_PATH, 'utf8')
  ) as SnapshotFile;

  const yearResults: YearOrientationCache[] = [];
  const failedYears: number[] = [];

  for (const year of YEARS) {
    try {
      const yr = await processCamaraYear(year, forceFull);
      yearResults.push(yr);
    } catch (err) {
      failedYears.push(year);
      console.error(
        `[ERRO] Falha ao processar Câmara ${year}: ${err instanceof Error ? err.message : err}`
      );
      const fallbackPath = path.join(CACHE_DIR, `camara-orientations-${year}.json`);
      if (fs.existsSync(fallbackPath)) {
        console.warn(`[AVISO] Preservando cache anterior de Câmara ${year}.`);
        yearResults.push(
          JSON.parse(fs.readFileSync(fallbackPath, 'utf8')) as YearOrientationCache
        );
      }
    }
  }

  if (yearResults.length === 0) {
    console.error(
      '[ERRO] Nenhum ano da Câmara pôde ser processado — abortando sem sobrescrever o snapshot válido.'
    );
    process.exit(1);
  }

  const { map: keyBillOrientations, failures: keyBillFailures } =
    await fetchKeyBillFormalOrientations();

  // Consolida contadores por deputado ao longo de 2023–2026
  const totalByDep = new Map<
    string,
    { party: AlignmentCounts; gov: AlignmentCounts }
  >();
  let totalRollCallsWith = 0;
  let totalRollCallsWithout = 0;
  const yearsIncluded: number[] = [];

  for (const yr of yearResults) {
    yearsIncluded.push(yr.year);
    totalRollCallsWith += yr.rollCallsWithOrientation;
    totalRollCallsWithout += yr.rollCallsWithoutOrientation;
    for (const [depId, data] of Object.entries(yr.byDepId)) {
      let agg = totalByDep.get(depId);
      if (!agg) {
        agg = {
          party: createEmptyAlignmentCounts(),
          gov: createEmptyAlignmentCounts(),
        };
        totalByDep.set(depId, agg);
      }
      mergeCounts(agg.party, data.party);
      mergeCounts(agg.gov, data.gov);
    }
  }
  yearsIncluded.sort((a, b) => a - b);

  let camWithParty = 0;
  let camWithGov = 0;
  let senMarkedUnavailable = 0;

  for (const item of snapshot.items) {
    if (item.id.startsWith('tse2026-')) {
      delete item.voteAlignment;
      continue;
    }

    if (item.casa === 'senado') {
      item.voteAlignment = {
        partyAlignment: null,
        govAlignment: null,
        yearsIncluded: [],
        source:
          'Indisponível na API de Dados Abertos do Senado Federal (sem endpoint estruturado de orientações formais)',
        availableInHouse: false,
      };
      senMarkedUnavailable++;
      continue;
    }

    const depId = String(item.officialId ?? '');
    const agg = totalByDep.get(depId);
    const partyMetric = agg
      ? finalizeAlignmentMetric(agg.party)
      : finalizeAlignmentMetric(createEmptyAlignmentCounts());
    const govMetric = agg
      ? finalizeAlignmentMetric(agg.gov)
      : finalizeAlignmentMetric(createEmptyAlignmentCounts());

    if (partyMetric.totalEvaluatedVotes >= 5) camWithParty++;
    if (govMetric.totalEvaluatedVotes >= 5) camWithGov++;

    item.voteAlignment = {
      partyAlignment: partyMetric,
      govAlignment: govMetric,
      yearsIncluded,
      source: 'Dados Abertos da Câmara dos Deputados (orientações formais de liderança)',
      availableInHouse: true,
    };
  }

  snapshot.meta = {
    ...snapshot.meta,
    keyBillOrientations,
    orientationsCoverage: {
      camaraRollCallsWithOrientation: totalRollCallsWith,
      camaraRollCallsWithoutOrientation: totalRollCallsWithout,
      camaraDeputiesWithPartyAlignment: camWithParty,
      camaraDeputiesWithGovAlignment: camWithGov,
      senadoAvailable: false,
    },
  };

  // Escrita atômica via arquivo temporário para impedir snapshot corrompido
  const tmpPath = `${SNAPSHOT_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
  fs.renameSync(tmpPath, SNAPSHOT_PATH);

  if (Number(snapshot.meta.legislaturaAtual ?? 57) === 57) {
    const tmp57 = `${SNAPSHOT_57_PATH}.tmp`;
    fs.writeFileSync(tmp57, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmp57, SNAPSHOT_57_PATH);
  }

  const sizeAfter = fs.statSync(SNAPSHOT_PATH).size;
  const diffKb = ((sizeAfter - sizeBefore) / 1024).toFixed(1);

  console.log('\n================ AUDITORIA DE ORIENTAÇÕES ================');
  console.log(`Anos consolidados: ${yearsIncluded.join(', ')}`);
  console.log(
    `Votações da Câmara com orientação formal: ${totalRollCallsWith}`
  );
  console.log(
    `Votações da Câmara sem orientação formal: ${totalRollCallsWithout}`
  );
  console.log(
    `Deputados com fidelidade partidária (>= 5 votações): ${camWithParty}/513`
  );
  console.log(
    `Deputados com alinhamento ao Governo (>= 5 votações): ${camWithGov}/513`
  );
  console.log(
    `Senadores marcados como indisponíveis (API sem orientações formais): ${senMarkedUnavailable}/81`
  );
  console.log(
    `Falhas de coleta (anos): ${failedYears.length === 0 ? 'nenhuma' : failedYears.join(', ')}`
  );
  console.log(
    `Falhas de coleta (Projetos-Chave): ${keyBillFailures.length === 0 ? 'nenhuma' : keyBillFailures.join(' | ')}`
  );
  console.log(
    `Tamanho do snapshot: ${sizeBefore.toLocaleString('pt-BR')} → ${sizeAfter.toLocaleString('pt-BR')} bytes (${Number(diffKb) >= 0 ? '+' : ''}${diffKb} KiB)`
  );
  console.log('==========================================================\n');
}

main().catch((err) => {
  console.error('Erro fatal em syncVoteOrientations:', err);
  process.exit(1);
});
