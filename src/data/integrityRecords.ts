import { HouseType, IntegrityFactor } from '@/types/parliament';

export interface IntegrityRecord {
  casa: HouseType;
  officialId: number;
  nomeReferencia: string;
  partidoUf: string;
  factor: Exclude<IntegrityFactor, 1.0>;
  tribunal: string;
  processo: string;
  dataReferencia: string;
  resumo: string;
  fonte: string;
}

/**
 * Registro auditável de condenações colegiadas (2.ª instância / Turma do STF)
 * por crimes contra a Administração Pública, improbidade administrativa ou
 * crimes correlatos contra o sistema financeiro, envolvendo parlamentares em
 * exercício cruzados pelos IDs oficiais da Câmara e do Senado.
 *
 * Não inclui exemplos fictícios. Cada entrada indica tribunal, número do
 * processo e estágio processual (recursos pendentes => F_integridade = 0,75;
 * trânsito em julgado => F_integridade = 0,5).
 */
export const ALL_INTEGRITY_RECORDS: IntegrityRecord[] = [
  {
    casa: 'camara',
    officialId: 204563,
    nomeReferencia: 'Josimar Maranhãozinho',
    partidoUf: 'PL-MA',
    factor: 0.75,
    tribunal: '1.ª Turma do STF',
    processo: 'AP 2670',
    dataReferencia: 'Mar/2026',
    resumo:
      'Condenação unânime pela 1.ª Turma do STF por corrupção passiva em esquema envolvendo emendas parlamentares (6 anos e 5 meses de reclusão). Recursos pendentes, sem trânsito em julgado.',
    fonte: 'Supremo Tribunal Federal (AP 2670)',
  },
  {
    casa: 'camara',
    officialId: 204570,
    nomeReferencia: 'Pastor Gil',
    partidoUf: 'PL-MA',
    factor: 0.75,
    tribunal: '1.ª Turma do STF',
    processo: 'AP 2670',
    dataReferencia: 'Mar/2026',
    resumo:
      'Condenação unânime pela 1.ª Turma do STF por corrupção passiva em esquema envolvendo emendas parlamentares (5 anos e 6 meses de reclusão). Recursos pendentes, sem trânsito em julgado.',
    fonte: 'Supremo Tribunal Federal (AP 2670)',
  },
  {
    casa: 'camara',
    officialId: 141518,
    nomeReferencia: 'Paulinho da Força',
    partidoUf: 'SOLIDARIEDADE-SP',
    factor: 0.75,
    tribunal: '1.ª Turma do STF',
    processo: 'AP 965',
    dataReferencia: 'Jun/2020 (recursos em tramitação)',
    resumo:
      'Condenação pela 1.ª Turma do STF por crime contra o Sistema Financeiro Nacional, lavagem de dinheiro e associação criminosa (caso BNDES; 10 anos e 2 meses). Recursos pendentes no STF.',
    fonte: 'Supremo Tribunal Federal (AP 965)',
  },
  {
    casa: 'camara',
    officialId: 220626,
    nomeReferencia: 'Rafael Simões',
    partidoUf: 'UNIÃO-MG',
    factor: 0.75,
    tribunal: '1.ª Turma do TRF-6',
    processo: 'ACP Improbidade Administrativa',
    dataReferencia: '2024',
    resumo:
      'Condenação em órgão colegiado (TRF-6) por improbidade administrativa com lesão ao erário envolvendo recursos de saúde hospitalar. Recursos em tramitação.',
    fonte: 'Tribunal Regional Federal da 6.ª Região',
  },
  {
    casa: 'camara',
    officialId: 74858,
    nomeReferencia: 'Lindbergh Farias',
    partidoUf: 'PT-RJ',
    factor: 0.75,
    tribunal: 'TJ-RJ (2.ª instância)',
    processo: 'Apelação Cível — Improbidade',
    dataReferencia: '2024',
    resumo:
      'Condenação mantida em órgão colegiado pelo TJ-RJ por improbidade administrativa relativa ao mandato de prefeito de Nova Iguaçu. Recursos pendentes em tribunais superiores.',
    fonte: 'Tribunal de Justiça do Estado do Rio de Janeiro',
  },
];

const INTEGRITY_MAP = new Map<string, IntegrityRecord>(
  ALL_INTEGRITY_RECORDS.map((r) => [`${r.casa}:${r.officialId}`, r])
);

export function findIntegrityRecord(
  casa: HouseType,
  officialId?: number
): IntegrityRecord | undefined {
  if (!officialId) return undefined;
  return INTEGRITY_MAP.get(`${casa}:${officialId}`);
}
