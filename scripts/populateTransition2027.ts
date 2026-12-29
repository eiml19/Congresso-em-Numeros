import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { findIntegrityRecord } from '@/data/integrityRecords';
import { findOngoingProceedings } from '@/data/ongoingProceedings';
import { getPartyBaselineIdeology } from '@/data/mockData';
import { calculateAge } from '@/lib/scoring';
import {
  GenderType,
  HouseType,
  MandateTransitionStatus,
  Parliamentarian,
  PillarBreakdownItem,
} from '@/types/parliament';

const TSE_ZIP_URL =
  'https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip';
const TSE_DIVULGA_ELEICAO_2026_ID = '20322002026';
const SENADO_ATUAL_URL =
  'https://legis.senado.leg.br/dadosabertos/senador/lista/atual';

const CACHE_DIR = path.join(os.tmpdir(), 'congresso-em-numeros-cache');
const TSE_ZIP_PATH = path.join(CACHE_DIR, 'consulta_cand_2026.zip');
const TSE_EXTRACT_DIR = path.join(CACHE_DIR, 'consulta_cand_2026_extract');
const TSE_BRASIL_CSV = path.join(
  TSE_EXTRACT_DIR,
  'consulta_cand_2026_BRASIL.csv'
);
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  'public/data/parliamentarians-snapshot.json'
);
const TRANSITION_PATH = path.resolve(process.cwd(), 'data/transition2027.json');

interface SnapshotFile {
  updatedAt: string;
  meta: Record<string, unknown>;
  items: Parliamentarian[];
}

interface TseRow {
  sqCandidato: string;
  turno: number;
  cargo: number;
  dsCargo: string;
  uf: string;
  nomeCivil: string;
  nomeCivilNorm: string;
  firstToken: string;
  nomeUrna: string;
  nomeUrnaNorm: string;
  nomeSocial: string;
  nomeSocialNorm: string;
  dob: string;
  genero: GenderType;
  grauInstrucao: string;
  partido: string;
  sitTurno: number;
  dsSitTurno: string;
}

interface TransitionFile {
  legislaturaOrigem: number;
  legislaturaDestino: number;
  possePrevista: string;
  fonte: string;
  atualizadoEm: string;
  observacao: string;
  resumo: {
    total: number;
    camara: Record<string, number>;
    senado: Record<string, number>;
    novosEleitos2027: {
      total: number;
      camara: number;
      senado: number;
    };
  };
  statusPorParlamentar: Record<string, Exclude<MandateTransitionStatus, null>>;
  detalhesPorParlamentar: Record<string, string>;
}

const ELECTED_SIT_CODES = new Set([1, 2, 3]);
const INCOMPATIBLE_SENATE_CARGOS = new Set([1, 2, 3, 4, 7, 8]);

function norm(raw?: string | null): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstToken(normalized: string): string {
  return normalized.split(' ')[0] ?? '';
}

function dobToIso(raw?: string | null): string {
  const m = String(raw ?? '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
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

function extractZip(zipPath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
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

async function ensureTseCsv(): Promise<string> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const zipFresh =
    fs.existsSync(TSE_ZIP_PATH) &&
    Date.now() - fs.statSync(TSE_ZIP_PATH).mtimeMs < CACHE_TTL_MS;

  if (!zipFresh) {
    // Reaproveita cópia já baixada em %TEMP% se existir e for recente
    const tempAlt = path.join(os.tmpdir(), 'consulta_cand_2026.zip');
    if (
      fs.existsSync(tempAlt) &&
      Date.now() - fs.statSync(tempAlt).mtimeMs < CACHE_TTL_MS
    ) {
      fs.copyFileSync(tempAlt, TSE_ZIP_PATH);
      console.log(`[TSE] Reutilizando zip em cache: ${tempAlt}`);
    } else {
      console.log(`[TSE] Baixando ${TSE_ZIP_URL}...`);
      const res = await fetch(TSE_ZIP_URL, {
        headers: { 'User-Agent': 'CongressoEmNumeros/1.0' },
      });
      if (!res.ok) {
        throw new Error(`Falha ao baixar TSE 2026 ZIP: HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(TSE_ZIP_PATH, buf);
      console.log(
        `[TSE] ZIP salvo (${Math.round(buf.length / 1024)} KB): ${TSE_ZIP_PATH}`
      );
    }
  } else {
    console.log(`[TSE] ZIP em cache válido: ${TSE_ZIP_PATH}`);
  }

  if (!fs.existsSync(TSE_BRASIL_CSV)) {
    console.log(`[TSE] Extraindo ${TSE_BRASIL_CSV}...`);
    extractZip(TSE_ZIP_PATH, TSE_EXTRACT_DIR);
  }

  if (!fs.existsSync(TSE_BRASIL_CSV)) {
    throw new Error(
      `Arquivo consulta_cand_2026_BRASIL.csv não encontrado em ${TSE_EXTRACT_DIR}`
    );
  }

  return TSE_BRASIL_CSV;
}

function loadTseRows(csvPath: string): {
  electedByCivil: Map<string, TseRow[]>;
  electedByDob: Map<string, TseRow[]>;
  allByCivil: Map<string, TseRow[]>;
  allByDob: Map<string, TseRow[]>;
  electedCongressRows: TseRow[];
  totalRows: number;
  electedCounts: Record<string, number>;
} {
  const raw = fs.readFileSync(csvPath, 'latin1');
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const header = splitSemicolonCsvLine(lines[0]).map((h) => h.trim());
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));

  const electedByCivil = new Map<string, TseRow[]>();
  const electedByDob = new Map<string, TseRow[]>();
  const allByCivil = new Map<string, TseRow[]>();
  const allByDob = new Map<string, TseRow[]>();
  const electedCongressBySq = new Map<string, TseRow>();
  const electedCounts: Record<string, number> = {};

  const pushMap = (map: Map<string, TseRow[]>, key: string, row: TseRow) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  };

  for (let i = 1; i < lines.length; i++) {
    const cols = splitSemicolonCsvLine(lines[i]);
    const sitTurno = Number(cols[idx.CD_SIT_TOT_TURNO]);
    const nomeCivil = (cols[idx.NM_CANDIDATO] ?? '').trim();
    const nomeCivilNorm = norm(nomeCivil);
    const nomeUrna = (cols[idx.NM_URNA_CANDIDATO] ?? '').trim();
    const rawSocial = (cols[idx.NM_SOCIAL_CANDIDATO] ?? '').trim();
    const nomeSocial = rawSocial === '#NULO' ? '' : rawSocial;
    const dob = dobToIso(cols[idx.DT_NASCIMENTO]);
    const dsGenero = (cols[idx.DS_GENERO] ?? '').trim().toUpperCase();

    const row: TseRow = {
      sqCandidato: (cols[idx.SQ_CANDIDATO] ?? '').trim(),
      turno: Number(cols[idx.NR_TURNO]),
      cargo: Number(cols[idx.CD_CARGO]),
      dsCargo: (cols[idx.DS_CARGO] ?? '').trim(),
      uf: (cols[idx.SG_UF] ?? '').trim(),
      nomeCivil,
      nomeCivilNorm,
      firstToken: firstToken(nomeCivilNorm),
      nomeUrna,
      nomeUrnaNorm: norm(nomeUrna),
      nomeSocial,
      nomeSocialNorm: norm(nomeSocial),
      dob,
      genero: dsGenero === 'FEMININO' ? 'F' : 'M',
      grauInstrucao: (cols[idx.DS_GRAU_INSTRUCAO] ?? '').trim(),
      partido: (cols[idx.SG_PARTIDO] ?? '').trim(),
      sitTurno,
      dsSitTurno: (cols[idx.DS_SIT_TOT_TURNO] ?? '').trim(),
    };

    pushMap(allByCivil, nomeCivilNorm, row);
    pushMap(allByDob, dob, row);

    if (ELECTED_SIT_CODES.has(sitTurno)) {
      electedCounts[row.dsCargo] = (electedCounts[row.dsCargo] ?? 0) + 1;
      pushMap(electedByCivil, nomeCivilNorm, row);
      pushMap(electedByDob, dob, row);
      if (row.cargo === 5 || row.cargo === 6) {
        electedCongressBySq.set(row.sqCandidato, row);
      }
    }
  }

  return {
    electedByCivil,
    electedByDob,
    allByCivil,
    allByDob,
    electedCongressRows: Array.from(electedCongressBySq.values()),
    totalRows: lines.length - 1,
    electedCounts,
  };
}

function findBestCandidateMatches(
  p: Parliamentarian,
  byCivil: Map<string, TseRow[]>,
  byDob: Map<string, TseRow[]>
): TseRow[] {
  const pCivilNorm = norm(p.officialDetails?.nomeCivil);
  const pFirst = firstToken(pCivilNorm);
  const pParlNorm = norm(p.nome);
  const pDob = p.dataNascimento ?? '';

  // Camada 1: correspondência exata por nome civil
  if (pCivilNorm) {
    const civilHits = byCivil.get(pCivilNorm) ?? [];
    if (civilHits.length > 0) {
      // Desempate por data de nascimento e depois UF
      const dobHits = pDob ? civilHits.filter((r) => r.dob === pDob) : [];
      const ufHits = civilHits.filter(
        (r) => r.uf === p.uf || r.cargo === 1 || r.cargo === 2
      );
      const selected =
        dobHits.length > 0
          ? dobHits
          : ufHits.length > 0
            ? ufHits
            : civilHits;
      return [...selected].sort((a, b) => b.turno - a.turno);
    }
  }

  // Camada 2: mesma data de nascimento + (primeiro nome igual OU urna/social exato),
  // restrito à mesma UF ou cargos nacionais (Presidente/Vice-Presidente).
  // Isso evita falsos positivos com irmãos gêmeos (ex.: André/Anderson Ferreira,
  // Cleitinho/Gleidson Azevedo) e homônimos parciais.
  if (pDob) {
    const dobPool = byDob.get(pDob) ?? [];
    const strictDobHits = dobPool.filter((r) => {
      const sameScope = r.uf === p.uf || r.cargo === 1 || r.cargo === 2;
      if (!sameScope) return false;
      const sameFirst = Boolean(pFirst && r.firstToken === pFirst);
      const exactUrna = Boolean(pParlNorm && r.nomeUrnaNorm === pParlNorm);
      const exactSocial = Boolean(
        pParlNorm && r.nomeSocialNorm && r.nomeSocialNorm === pParlNorm
      );
      return sameFirst || exactUrna || exactSocial;
    });
    if (strictDobHits.length > 0) {
      return [...strictDobHits].sort((a, b) => b.turno - a.turno);
    }
  }

  return [];
}

function formatCargoLabel(dsCargo: string): string {
  switch (dsCargo) {
    case 'DEPUTADO FEDERAL':
      return 'Deputado Federal';
    case 'DEPUTADO ESTADUAL':
      return 'Deputado Estadual';
    case 'DEPUTADO DISTRITAL':
      return 'Deputado Distrital';
    case 'SENADOR':
      return 'Senador';
    case 'GOVERNADOR':
      return 'Governador';
    case 'VICE-GOVERNADOR':
      return 'Vice-Governador';
    case 'PRESIDENTE':
      return 'Presidente';
    case 'VICE-PRESIDENTE':
      return 'Vice-Presidente';
    case '1º SUPLENTE':
      return '1.º Suplente de Senador';
    case '2º SUPLENTE':
      return '2.º Suplente de Senador';
    default:
      return dsCargo;
  }
}

async function fetchSenadoContinuing58(): Promise<Set<number>> {
  const res = await fetch(SENADO_ATUAL_URL, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CongressoEmNumeros/1.0',
    },
  });
  if (!res.ok) {
    throw new Error(`Falha ao consultar API do Senado: HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    ListaParlamentarEmExercicio?: {
      Parlamentares?: {
        Parlamentar?: Array<{
          IdentificacaoParlamentar?: { CodigoParlamentar?: string };
          Mandato?: {
            SegundaLegislaturaDoMandato?: { NumeroLegislatura?: string };
          };
        }>;
      };
    };
  };

  const list =
    data.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar ?? [];
  const continuing = new Set<number>();
  for (const s of list) {
    const code = Number(s.IdentificacaoParlamentar?.CodigoParlamentar);
    const secondLeg = String(
      s.Mandato?.SegundaLegislaturaDoMandato?.NumeroLegislatura ?? ''
    );
    if (Number.isFinite(code) && secondLeg === '58') {
      continuing.add(code);
    }
  }
  return continuing;
}

function increment(obj: Record<string, number>, key: string): void {
  obj[key] = (obj[key] ?? 0) + 1;
}

const LOWERCASE_PARTICLES = new Set([
  'de',
  'da',
  'do',
  'dos',
  'das',
  'e',
  'em',
  'na',
  'no',
  'del',
  'van',
]);

const UPPERCASE_TOKENS = new Set([
  'jhc',
  'acm',
  'jj',
  'dr',
  'dra',
  'jr',
  'ii',
  'iii',
]);

function formatTitleCasePtBr(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return cleaned;
  return cleaned
    .split(' ')
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && LOWERCASE_PARTICLES.has(lower)) {
        return lower;
      }
      if (UPPERCASE_TOKENS.has(lower.replace(/\.$/, ''))) {
        if (['dr', 'dra', 'jr'].includes(lower.replace(/\.$/, ''))) {
          return `${lower[0].toUpperCase()}${lower.slice(1)}`;
        }
        return word.toUpperCase();
      }
      // Preserva hífens (ex.: "Mello-Casal")
      return lower
        .split('-')
        .map((part) =>
          part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part
        )
        .join('-');
    })
    .join(' ');
}

function normalizePartySigla(raw: string): string {
  const s = raw.trim();
  const upper = s.toUpperCase();
  if (upper === 'PC DO B' || upper === 'PCDOB') return 'PCdoB';
  if (upper === 'UNIAO' || upper === 'UNIÃO') return 'UNIÃO';
  if (upper === 'PODEMOS' || upper === 'PODE') return 'PODE';
  if (upper === 'SOLIDARIEDADE' || upper === 'SD') return 'SOLIDARIEDADE';
  return upper;
}

function buildIncoming2027Parliamentarian(
  row: TseRow,
  syncedAt: string
): Parliamentarian {
  const casa: HouseType = row.cargo === 5 ? 'senado' : 'camara';
  const sexo: GenderType = row.genero;
  const cargo =
    casa === 'senado'
      ? sexo === 'F'
        ? 'Senadora'
        : 'Senador'
      : sexo === 'F'
        ? 'Deputada Federal'
        : 'Deputado Federal';
  const partido = normalizePartySigla(row.partido);
  const displayName = formatTitleCasePtBr(
    row.nomeSocial || row.nomeUrna || row.nomeCivil
  );
  const idade = row.dob ? calculateAge(row.dob) : undefined;
  const integrity = findIntegrityRecord(
    casa,
    undefined,
    row.nomeCivil,
    displayName,
    row.uf
  );
  const integrityFactor = integrity?.factor ?? 1.0;
  const ongoingProceedings = findOngoingProceedings(
    casa,
    undefined,
    row.nomeCivil,
    displayName,
    row.uf
  );
  const waitingBreakdown: PillarBreakdownItem[] = [
    {
      label: 'Aguardando posse e período mínimo de 90 dias',
      detail:
        'Eleito(a) nas Eleições Gerais de outubro de 2026 (posse em 01/02/2027). Os indicadores serão calculados após 90 dias de exercício efetivo na 58.ª Legislatura.',
      impact: 0,
      status: 'missing',
      sourceUrl: 'https://resultados.tse.jus.br',
      sourceLabel: 'TSE — Resultados 2026',
    },
  ];

  return {
    id: `tse2026-${casa}-${row.sqCandidato}`,
    nome: displayName,
    casa,
    cargo,
    partido,
    uf: row.uf,
    sexo,
    dataNascimento: row.dob || undefined,
    idade,
    mandatos: 1,
    comissaoPrincipal: 'Posse prevista em 01/02/2027 (58.ª Legislatura)',
    biografiaCurta: `Eleito(a) em outubro de 2026 pelo ${partido}-${row.uf} (${row.dsSitTurno}) para a 58.ª Legislatura. Fora do ranking comparativo até completar o mínimo de 90 dias de exercício efetivo a partir da posse em 01/02/2027.`,
    avatarUrl: `https://divulgacandcontas.tse.jus.br/divulga/rest/arquivo/img/${TSE_DIVULGA_ELEICAO_2026_ID}/${row.sqCandidato}/${row.uf}`,
    dataSource: 'official-live',
    lastSyncedAt: syncedAt,
    legislatura: 58,
    mandateStatus2027: 'NOVO_MANDATO',
    isHistorical: false,
    integrityFactor,
    integritySummary:
      integrity?.resumo ??
      'Sem registro de condenação colegiada por crime contra a Administração Pública na base pública monitorada.',
    integrityTribunal: integrity?.tribunal,
    integrityProcess: integrity?.processo,
    integritySource: integrity?.fonte,
    ...(ongoingProceedings.length > 0 ? { ongoingProceedings } : {}),
    institutionalRole: null,
    excludedFromRanking: true,
    exclusionReason: 'PERIODO_INSUFICIENTE',
    situacao: 'Eleito (posse em 01/02/2027)',
    activeDays: 0,
    mandateDaysInPeriod: 0,
    isPartialData: true,
    partialReason:
      'Eleito(a) nas Eleições Gerais de 2026 (posse em 01/02/2027) — aguardando o mínimo de 90 dias de exercício efetivo para ingressar no ranking comparativo.',
    partialPillars: [
      'atuacao',
      'producao',
      'eficienciaGastos',
      'transparencia',
      'privilegios',
    ],
    pillars: {
      atuacao: null,
      producao: null,
      eficienciaGastos: null,
      transparencia: null,
      privilegios: null,
    },
    pillarStatuses: {
      atuacao: 'unavailable',
      producao: 'unavailable',
      eficienciaGastos: 'unavailable',
      transparencia: 'unavailable',
      privilegios: 'unavailable',
    },
    pillarEffectiveWeights: {
      atuacao: 0,
      producao: 0,
      eficienciaGastos: 0,
      transparencia: 0,
      privilegios: 0,
    },
    pillarBreakdowns: {
      atuacao: waitingBreakdown,
      producao: waitingBreakdown,
      eficienciaGastos: waitingBreakdown,
      transparencia: waitingBreakdown,
      privilegios: waitingBreakdown,
    },
    baseObjectiveScore: 0,
    objectiveScore: 0,
    canHighlight: false,
    pillarDetails: {
      atuacao: {
        presencaPlenarioPct: 0,
        presencaComissoesPct: 0,
        faltasJustificadasGenericas: 0,
        ausenciasReiteradas: 0,
        abstencoes: 0,
        dadoParcial: true,
        resumo:
          'Mandato inicia em 01/02/2027 (58.ª Legislatura). Aguardando 90 dias de exercício efetivo.',
      },
      producao: {
        relatorias: 0,
        projetosAprovados: 0,
        requerimentosFiscalizacao: 0,
        dadoParcial: true,
        resumo:
          'Mandato inicia em 01/02/2027 (58.ª Legislatura). Aguardando 90 dias de exercício efetivo.',
      },
      eficienciaGastos: {
        gastoAnual: 0,
        medianaEstado: 0,
        tetoEstado: 0,
        percentualAltoRisco: 0,
        divulgacaoPct: 0,
        dadoParcial: true,
        categorias: [],
        resumo:
          'Sem despesas parlamentares antes da posse em 01/02/2027 (58.ª Legislatura).',
      },
      transparencia: {
        prestacaoContasEmDia: true,
        emendasRastreaveisPct: null,
        dadosGabineteAbertos: false,
        dadoParcial: true,
        conformidadeAdministrativa: {
          glosasValor: 0,
          glosasQtd: 0,
          glosasDisponivel: false,
          pendenciasTcu: false,
          tcuMonitorado: false,
          emendasConformidadeResumo:
            'Mandato inicia em 01/02/2027 (58.ª Legislatura). Sem execução de emendas no período atual.',
          dadoParcial: true,
        },
        resumo:
          'Mandato inicia em 01/02/2027 (58.ª Legislatura). Aguardando abertura da execução parlamentar.',
      },
      privilegios: {
        auxilioMoradia: false,
        moradiaAuditada: false,
        passaporteDiplomaticoFamiliares: false,
        auxilioMudancaReeleicao: false,
        aposentadoriaEspecial: false,
        dadoParcial: true,
        resumo:
          'Mandato inicia em 01/02/2027 (58.ª Legislatura). Aguardando início da execução na API oficial.',
      },
    },
    officialDetails: {
      nomeCivil: row.nomeCivil,
      escolaridade: row.grauInstrucao
        ? formatTitleCasePtBr(row.grauInstrucao)
        : undefined,
      ideologyNote: `Vetor estimado pela linha de base da bancada (${partido}). Eleito(a) em 2026 com posse prevista em 01/02/2027 (58.ª Legislatura).`,
    },
    ideology: getPartyBaselineIdeology(partido),
    votes: [],
  };
}

async function main() {
  console.log('=== Transição de Legislatura 2027 (TSE 2026 -> 58.ª Leg.) ===');

  const csvPath = await ensureTseCsv();
  const tse = loadTseRows(csvPath);
  console.log(
    `[TSE] ${tse.totalRows} registros carregados | Eleitos: Deputado Federal=${tse.electedCounts['DEPUTADO FEDERAL'] ?? 0}, Senador=${tse.electedCounts['SENADOR'] ?? 0}, Governador=${tse.electedCounts['GOVERNADOR'] ?? 0}`
  );

  const senadoContinuing58 = await fetchSenadoContinuing58();
  console.log(
    `[Senado] ${senadoContinuing58.size} senadores com mandato em curso (57.ª -> 58.ª Leg., até 2031)`
  );

  if (senadoContinuing58.size !== 27) {
    console.warn(
      `[AVISO] Esperados 27 senadores com mandato 2023–2031; API retornou ${senadoContinuing58.size}.`
    );
  }

  const snapshot = JSON.parse(
    fs.readFileSync(SNAPSHOT_PATH, 'utf8')
  ) as SnapshotFile;
  // Mantém idempotência removendo registros tse2026-* anteriores antes de regenerar
  const currentItems = snapshot.items.filter(
    (p) => !p.id.startsWith('tse2026-')
  );
  console.log(
    `[Snapshot] ${currentItems.length} parlamentares vigentes da 57.ª Leg. carregados de ${SNAPSHOT_PATH}`
  );

  // Ordena por casa ('camara' antes de 'senado') e depois por officialId numérico
  const sortedItems = [...currentItems].sort((a, b) => {
    if (a.casa !== b.casa) return a.casa === 'camara' ? -1 : 1;
    return Number(a.officialId ?? 0) - Number(b.officialId ?? 0);
  });

  const statusPorParlamentar: Record<
    string,
    Exclude<MandateTransitionStatus, null>
  > = {};
  const detalhesPorParlamentar: Record<string, string> = {};
  const camaraResumo: Record<string, number> = {};
  const senadoResumo: Record<string, number> = {};
  const matchedTseCongressSq = new Set<string>();

  const camaraEleitosSenado: string[] = [];
  const senadoEleitosDeputado: string[] = [];
  const senado5758Incompativel: string[] = [];
  const camaraEleitosOutroCargo: string[] = [];

  for (const p of sortedItems) {
    const officialId = Number(p.officialId);
    const key = `${p.casa}:${officialId}`;
    const electedHits = findBestCandidateMatches(
      p,
      tse.electedByCivil,
      tse.electedByDob
    );
    const elected = electedHits[0] ?? null;
    if (elected && (elected.cargo === 5 || elected.cargo === 6)) {
      matchedTseCongressSq.add(elected.sqCandidato);
    }

    let status: Exclude<MandateTransitionStatus, null>;
    let detalhe: string;

    if (p.casa === 'camara') {
      if (elected && elected.cargo === 6) {
        status = 'REELEITO';
        detalhe = `Reeleito Deputado Federal (${elected.dsSitTurno})`;
      } else if (elected && elected.cargo === 5) {
        status = 'ELEITO_SENADOR';
        detalhe = `Eleito Senador (2027–2035) por ${elected.uf} (${elected.dsSitTurno})`;
        camaraEleitosSenado.push(
          `${p.nome} (${p.partido}-${p.uf}) -> Senador (${elected.uf})`
        );
      } else if (elected) {
        status = 'NAO_CONTINUA';
        const cargoLabel = formatCargoLabel(elected.dsCargo);
        detalhe = `Eleito ${cargoLabel} (${elected.uf}) — encerra mandato na Câmara em 2027`;
        camaraEleitosOutroCargo.push(
          `${p.nome} (${p.partido}-${p.uf}) -> ${cargoLabel}`
        );
      } else {
        status = 'NAO_CONTINUA';
        const anyHits = findBestCandidateMatches(
          p,
          tse.allByCivil,
          tse.allByDob
        );
        const attempt = anyHits[0] ?? null;
        if (attempt) {
          detalhe = `Concorreu a ${formatCargoLabel(attempt.dsCargo)} (${attempt.dsSitTurno}) — encerra mandato em 2027`;
        } else {
          detalhe =
            'Não consta como eleito em 2026 — encerra mandato na Câmara em 2027';
        }
      }
      increment(camaraResumo, status);
    } else {
      const isContinuing58 = senadoContinuing58.has(officialId);

      if (elected && elected.cargo === 5) {
        status = 'REELEITO';
        detalhe = `Reeleito Senador (2027–2035) por ${elected.uf} (${elected.dsSitTurno})`;
      } else if (elected && elected.cargo === 6) {
        status = 'ELEITO_DEPUTADO';
        detalhe = `Eleito Deputado Federal (2027–2031) por ${elected.uf} (${elected.dsSitTurno})`;
        senadoEleitosDeputado.push(
          `${p.nome} (${p.partido}-${p.uf}) -> Deputado Federal (${elected.uf})`
        );
      } else if (elected && INCOMPATIBLE_SENATE_CARGOS.has(elected.cargo)) {
        status = 'NAO_CONTINUA';
        const cargoLabel = formatCargoLabel(elected.dsCargo);
        detalhe = `Eleito ${cargoLabel} (${elected.uf}) — deixa o Senado em 2027`;
        if (isContinuing58) {
          senado5758Incompativel.push(
            `${p.nome} (${p.partido}-${p.uf}) -> ${cargoLabel} (renuncia ao restante 2027–2031)`
          );
        }
      } else if (isContinuing58) {
        status = 'MANDATO_EM_CURSO';
        const anyHits = findBestCandidateMatches(
          p,
          tse.allByCivil,
          tse.allByDob
        );
        const attempt = anyHits[0] ?? null;
        if (attempt && attempt.sitTurno !== 0 && !ELECTED_SIT_CODES.has(attempt.sitTurno)) {
          detalhe = `Mandato em curso (2023–2031); concorreu a ${formatCargoLabel(attempt.dsCargo)} (${attempt.dsSitTurno})`;
        } else {
          detalhe = 'Mandato em curso no Senado (2023–2031)';
        }
      } else if (elected) {
        // Ex.: senador 56->57 eleito 1º/2º suplente — encerra mandato titular
        status = 'NAO_CONTINUA';
        const cargoLabel = formatCargoLabel(elected.dsCargo);
        detalhe = `Eleito ${cargoLabel} (${elected.uf}) — encerra mandato titular no Senado em 2027`;
      } else {
        status = 'NAO_CONTINUA';
        const anyHits = findBestCandidateMatches(
          p,
          tse.allByCivil,
          tse.allByDob
        );
        const attempt = anyHits[0] ?? null;
        if (attempt) {
          detalhe = `Concorreu a ${formatCargoLabel(attempt.dsCargo)} (${attempt.dsSitTurno}) — encerra mandato no Senado em 2027`;
        } else {
          detalhe =
            'Mandato 2019–2027 encerrado (não consta como reeleito em 2026)';
        }
      }
      increment(senadoResumo, status);
    }

    statusPorParlamentar[key] = status;
    detalhesPorParlamentar[key] = detalhe;
  }

  // Gera registros de novos parlamentares eleitos em 2026 sem mandato vigente na 57.ª Leg.
  const incomingRows = tse.electedCongressRows.filter(
    (r) => !matchedTseCongressSq.has(r.sqCandidato)
  );
  const incoming2027Items = incomingRows
    .map((r) => buildIncoming2027Parliamentarian(r, snapshot.updatedAt))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const incomingCamara = incoming2027Items.filter(
    (p) => p.casa === 'camara'
  ).length;
  const incomingSenado = incoming2027Items.filter(
    (p) => p.casa === 'senado'
  ).length;

  const totalKeys = Object.keys(statusPorParlamentar).length;
  const nowIso = new Date().toISOString();

  const transitionFile: TransitionFile = {
    legislaturaOrigem: 57,
    legislaturaDestino: 58,
    possePrevista: '2027-02-01',
    fonte:
      'TSE Dados Abertos (consulta_cand_2026_BRASIL.csv) + API Dados Abertos do Senado (senador/lista/atual)',
    atualizadoEm: nowIso,
    observacao:
      'Classificação gerada automaticamente por scripts/populateTransition2027.ts a partir dos resultados oficiais consolidados do TSE (Eleições Gerais 2026) cruzados com os mandatos vigentes 2023–2031 do Senado. Novos eleitos sem mandato vigente são adicionados ao snapshot com excludedFromRanking=true (cláusula de 90 dias).',
    resumo: {
      total: totalKeys,
      camara: camaraResumo,
      senado: senadoResumo,
      novosEleitos2027: {
        total: incoming2027Items.length,
        camara: incomingCamara,
        senado: incomingSenado,
      },
    },
    statusPorParlamentar,
    detalhesPorParlamentar,
  };

  fs.mkdirSync(path.dirname(TRANSITION_PATH), { recursive: true });
  fs.writeFileSync(
    TRANSITION_PATH,
    `${JSON.stringify(transitionFile, null, 2)}\n`,
    'utf8'
  );
  console.log(`\n[OK] Gravado ${TRANSITION_PATH} (${totalKeys} chaves)`);

  // Aplica mandateStatus2027 e ongoingProceedings aos 594 vigentes e anexa os novos eleitos de 2027 (fora do ranking)
  let appliedCount = 0;
  let ongoingCount = 0;
  for (const item of currentItems) {
    const key = `${item.casa}:${item.officialId}`;
    if (statusPorParlamentar[key]) {
      item.mandateStatus2027 = statusPorParlamentar[key];
      appliedCount++;
    }
    const procs = findOngoingProceedings(
      item.casa,
      item.officialId,
      item.officialDetails?.nomeCivil,
      item.nome,
      item.uf
    );
    if (procs.length > 0) {
      item.ongoingProceedings = procs;
      ongoingCount++;
    } else {
      delete item.ongoingProceedings;
    }
  }
  for (const inc of incoming2027Items) {
    if (inc.ongoingProceedings && inc.ongoingProceedings.length > 0) {
      ongoingCount++;
    }
  }
  snapshot.items = [...currentItems, ...incoming2027Items];
  snapshot.meta.penalizedCount = snapshot.items.filter(
    (p) => p.integrityFactor < 1.0
  ).length;
  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot), 'utf8');
  const snapshot57Path = path.resolve(
    process.cwd(),
    'public/data/snapshot-57.json'
  );
  if (Number(snapshot.meta.legislaturaAtual ?? 57) === 57) {
    fs.writeFileSync(snapshot57Path, JSON.stringify(snapshot), 'utf8');
  }
  console.log(
    `[OK] Snapshot atualizado: ${appliedCount} vigentes + ${incoming2027Items.length} novos eleitos 2027 (Câmara: ${incomingCamara}, Senado: ${incomingSenado}) = ${snapshot.items.length} registros totais (penalizados: ${snapshot.meta.penalizedCount}, processos em andamento: ${ongoingCount}, updatedAt preservado: ${snapshot.updatedAt})`
  );

  // Relatório detalhado
  console.log('\n================ RESUMO TRANSIÇÃO 2027 ================');
  console.log('Câmara (513):', camaraResumo);
  console.log('Senado (81) :', senadoResumo);
  console.log(`\nDeputados eleitos Senadores (${camaraEleitosSenado.length}):`);
  for (const s of camaraEleitosSenado) console.log(`  - ${s}`);
  console.log(`\nSenadores eleitos Deputados (${senadoEleitosDeputado.length}):`);
  for (const s of senadoEleitosDeputado) console.log(`  - ${s}`);
  console.log(
    `\nSenadores 2023–2031 eleitos para cargo incompatível (${senado5758Incompativel.length}):`
  );
  for (const s of senado5758Incompativel) console.log(`  - ${s}`);
  console.log(
    `\nDeputados eleitos para outros cargos (${camaraEleitosOutroCargo.length}):`
  );
  for (const s of camaraEleitosOutroCargo) console.log(`  - ${s}`);

  console.log('\nVerificação de casos-chave:');
  const keyNames = [
    'Erika Hilton',
    'Nikolas Ferreira',
    'Arthur Lira',
    'Félix Mendonça Júnior',
    'André Ferreira',
    'Cleitinho',
    'Omar Aziz',
    'Sergio Moro',
    'Izalci Lucas',
    'Adriana Ventura',
    'Bia Kicis',
    'Luiza Erundina',
    'Zucco',
  ];
  for (const name of keyNames) {
    const p = snapshot.items.find((x) => x.nome === name);
    if (!p) {
      console.log(`  [MISSING] ${name}`);
      continue;
    }
    const key = `${p.casa}:${p.officialId}`;
    console.log(
      `  - ${p.nome} (${key}, ${p.partido}-${p.uf}) => ${statusPorParlamentar[key]} | ${detalhesPorParlamentar[key]}`
    );
  }
  console.log('=======================================================\n');
}

main().catch((err) => {
  console.error('Erro ao gerar transition2027.json:', err);
  process.exit(1);
});
