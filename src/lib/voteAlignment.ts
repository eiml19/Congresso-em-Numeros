import type {
  FormalAlignmentMetric,
  FormalOrientationValue,
  VotePosition,
} from '@/types/parliament';

export const MIN_FORMAL_ORIENTATION_VOTES = 5;

export interface AlignmentCounts {
  alignedVotes: number;
  divergentVotes: number;
  abstencoes: number;
  obstrucoes: number;
  ausencias: number;
}

export type VoteOrientationOutcome =
  | 'aligned'
  | 'divergent'
  | 'abstencao'
  | 'ausente'
  | 'excluded';

const OFFICIAL_FEDERATION_BY_PARTY: Record<string, string[]> = {
  PT: ['FDR PT-PCDOB-PV'],
  PCDOB: ['FDR PT-PCDOB-PV'],
  PV: ['FDR PT-PCDOB-PV'],
  PSOL: ['FDR PSOL-REDE'],
  REDE: ['FDR PSOL-REDE'],
  PSDB: ['FDR PSDB-CIDADANIA', 'FDR PSDB-CIDADAN'],
  CIDADANIA: ['FDR PSDB-CIDADANIA', 'FDR PSDB-CIDADAN'],
};

const PARTY_TOKEN_MAP: Record<string, string> = {
  REPUBLICAN: 'REPUBLICANOS',
  REPUBLICANOS: 'REPUBLICANOS',
  SOLIDARIED: 'SOLIDARIEDADE',
  SOLIDARIEDADE: 'SOLIDARIEDADE',
  UNIAO: 'UNIÃO',
  PODEMOS: 'PODE',
  PODE: 'PODE',
  PCDOB: 'PCdoB',
  'PC DO B': 'PCdoB',
  NOVO: 'NOVO',
  CIDADAN: 'CIDADANIA',
  CIDADANIA: 'CIDADANIA',
};

function stripAccentsUpper(raw?: string | null): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeOrientation(
  raw?: string | null
): FormalOrientationValue | null {
  const s = stripAccentsUpper(raw);
  if (!s) return null;
  if (s === 'SIM') return 'SIM';
  if (s === 'NAO') return 'NAO';
  if (s === 'OBSTRUCAO' || s.startsWith('OBSTRU')) return 'OBSTRUCAO';
  if (s === 'LIBERADO' || s === 'LIBERADA') return 'LIBERADO';
  return null;
}

export function normalizeCamaraVotePosition(
  raw?: string | null
): VotePosition | null {
  const s = stripAccentsUpper(raw);
  if (!s) return null;
  if (s === 'SIM') return 'SIM';
  if (s === 'NAO') return 'NAO';
  if (s === 'OBSTRUCAO' || s.startsWith('OBSTRU')) return 'OBSTRUCAO';
  if (s.includes('ABSTENC')) return 'ABSTENCAO';
  if (s.includes('ARTIGO 17')) return 'AUSENTE';
  return null;
}

/**
 * Normaliza siglas e abreviações oficiais usadas pela API da Câmara
 * (ex.: "Republican" → "REPUBLICANOS", "União" → "UNIÃO", "Podemos" → "PODE").
 */
export function normalizePartyToken(raw?: string | null): string {
  const cleaned = stripAccentsUpper(raw);
  if (!cleaned) return '';
  if (PARTY_TOKEN_MAP[cleaned]) return PARTY_TOKEN_MAP[cleaned];
  return cleaned;
}

/**
 * Chave normalizada para busca em mapas de bancada (sem acentos, maiúsculas),
 * preservando nomes explícitos de federações oficiais.
 */
export function normalizeBancadaKey(raw?: string | null): string {
  const cleaned = stripAccentsUpper(raw);
  if (!cleaned) return '';
  if (cleaned === 'GOVERNO') return 'GOVERNO';
  if (cleaned === 'OPOSICAO') return 'OPOSICAO';
  if (cleaned === 'MAIORIA') return 'MAIORIA';
  if (cleaned === 'MINORIA') return 'MINORIA';
  if (cleaned.startsWith('FDR ')) return cleaned;
  // Não adivinha blocos truncados com "..."
  if (cleaned.startsWith('BL ') || cleaned.endsWith('...')) return '';
  return stripAccentsUpper(normalizePartyToken(cleaned));
}

export function resolveGovFormalOrientation(
  orientationsByBancada: Map<string, FormalOrientationValue>
): FormalOrientationValue | null {
  return orientationsByBancada.get('GOVERNO') ?? null;
}

/**
 * Resolve a orientação formal da própria bancada/partido do parlamentar.
 * 1) Procura o partido exato registrado no momento do voto.
 * 2) Se ausente, aceita apenas federação oficial explicitamente registrada (PT-PCdoB-PV, PSOL-REDE, PSDB-CIDADANIA).
 * Nunca tenta adivinhar blocos truncados ("Bl UniPpPsd...").
 */
export function resolvePartyFormalOrientation(
  partyAtVote: string,
  orientationsByBancada: Map<string, FormalOrientationValue>
): FormalOrientationValue | null {
  const partyKey = stripAccentsUpper(normalizePartyToken(partyAtVote));
  if (!partyKey) return null;

  const direct = orientationsByBancada.get(partyKey);
  if (direct) return direct;

  const federations = OFFICIAL_FEDERATION_BY_PARTY[partyKey];
  if (federations) {
    for (const fdr of federations) {
      const val = orientationsByBancada.get(fdr);
      if (val) return val;
    }
  }

  return null;
}

/**
 * Regra explícita de avaliação do voto nominal frente à orientação formal:
 * - Sem orientação formal ou orientação "Liberado": excluído do denominador.
 * - "Abstenção": excluída do denominador de alinhadas/divergentes, contada separadamente.
 * - "Ausente" (Art. 17): excluída do denominador, contada separadamente.
 * - "Obstrução": tratada separadamente de "Não" — só conta como alinhada se a própria
 *   orientação formal também for "Obstrução"; caso contrário, conta como divergente.
 * - "Sim" / "Não": alinhada apenas quando coincide exatamente com a orientação formal.
 */
export function evaluateVoteAgainstOrientation(
  vote: VotePosition,
  orientation: FormalOrientationValue | null
): VoteOrientationOutcome {
  if (!orientation || orientation === 'LIBERADO') {
    return 'excluded';
  }
  if (vote === 'ABSTENCAO') return 'abstencao';
  if (vote === 'AUSENTE') return 'ausente';
  if (vote === 'OBSTRUCAO') {
    return orientation === 'OBSTRUCAO' ? 'aligned' : 'divergent';
  }
  return vote === orientation ? 'aligned' : 'divergent';
}

export function createEmptyAlignmentCounts(): AlignmentCounts {
  return {
    alignedVotes: 0,
    divergentVotes: 0,
    abstencoes: 0,
    obstrucoes: 0,
    ausencias: 0,
  };
}

export function finalizeAlignmentMetric(
  counts: AlignmentCounts
): FormalAlignmentMetric {
  const totalEvaluatedVotes = counts.alignedVotes + counts.divergentVotes;
  const alignmentPct =
    totalEvaluatedVotes > 0
      ? Math.round((counts.alignedVotes / totalEvaluatedVotes) * 1000) / 10
      : null;

  return {
    alignmentPct,
    totalEvaluatedVotes,
    alignedVotes: counts.alignedVotes,
    divergentVotes: counts.divergentVotes,
    abstencoes: counts.abstencoes,
    obstrucoes: counts.obstrucoes,
    ausencias: counts.ausencias,
    lowCoverage: totalEvaluatedVotes < MIN_FORMAL_ORIENTATION_VOTES,
  };
}

export function formatFormalOrientationLabel(
  orientation: FormalOrientationValue | null | undefined
): string {
  switch (orientation) {
    case 'SIM':
      return 'Sim';
    case 'NAO':
      return 'Não';
    case 'OBSTRUCAO':
      return 'Obstrução';
    case 'LIBERADO':
      return 'Liberado';
    default:
      return 'Sem orientação';
  }
}
