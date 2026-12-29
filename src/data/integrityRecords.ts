import { normalizeName } from '@/lib/normalizeName';
import { HouseType, IntegrityFactor } from '@/types/parliament';

export interface IntegrityRecord {
  casa: HouseType;
  officialId?: number;
  snapshotId?: string;
  nomeReferencia: string;
  nomeCivil?: string;
  partidoUf: string;
  uf?: string;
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
 * exercício cruzados pelos IDs oficiais da Câmara e do Senado (e, para novos
 * eleitos aguardando posse, por nome civil e UF).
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
    uf: 'MA',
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
    uf: 'MA',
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
    uf: 'SP',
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
    uf: 'MG',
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
    uf: 'RJ',
    factor: 0.75,
    tribunal: 'TJ-RJ (2.ª instância)',
    processo: 'Apelação Cível — Improbidade',
    dataReferencia: '2024',
    resumo:
      'Condenação mantida em órgão colegiado pelo TJ-RJ por improbidade administrativa relativa ao mandato de prefeito de Nova Iguaçu. Recursos pendentes em tribunais superiores.',
    fonte: 'Tribunal de Justiça do Estado do Rio de Janeiro',
  },
  {
    casa: 'camara',
    snapshotId: 'tse2026-camara-250002536733',
    nomeReferencia: 'João Paulo Cunha',
    nomeCivil: 'JOAO PAULO CUNHA',
    partidoUf: 'PT-SP',
    uf: 'SP',
    factor: 0.5,
    tribunal: 'Plenário do STF',
    processo: 'AP 470 (Mensalão)',
    dataReferencia: 'Jan/2014 (trânsito em julgado)',
    resumo:
      'Condenação penal definitiva (trânsito em julgado em janeiro de 2014) pelo Plenário do STF pelos crimes de corrupção passiva e peculato (pena de 6 anos e 4 meses de reclusão). Posteriormente recebeu indulto (extinção da punibilidade em mar/2016), preservando o registro definitivo da condenação por crime contra a Administração Pública.',
    fonte: 'Supremo Tribunal Federal (AP 470)',
  },
  {
    casa: 'camara',
    snapshotId: 'tse2026-camara-70002539540',
    nomeReferencia: 'Agnelo Queiroz',
    nomeCivil: 'AGNELO SANTOS QUEIROZ FILHO',
    partidoUf: 'PT-DF',
    uf: 'DF',
    factor: 0.5,
    tribunal: '1.ª Turma Cível do TJDFT / STJ',
    processo: 'ACP Improbidade Administrativa (Caso Centrad)',
    dataReferencia: 'Trânsito em julgado (TJDFT/STJ)',
    resumo:
      'Condenação definitiva por improbidade administrativa mantida pela 1.ª Turma Cível do TJDFT (com trânsito em julgado após não conhecimento de recurso no STJ) pela edição de decretos para burlar exigências legais na emissão do Habite-se do Centrad, com multa, dano moral coletivo e suspensão de direitos políticos.',
    fonte: 'Tribunal de Justiça do Distrito Federal e dos Territórios (TJDFT)',
  },
];

const INTEGRITY_MAP = new Map<string, IntegrityRecord>(
  ALL_INTEGRITY_RECORDS.filter((r) => r.officialId !== undefined).map((r) => [
    `${r.casa}:${r.officialId}`,
    r,
  ])
);

export function findIntegrityRecord(
  casa: HouseType,
  officialId?: number,
  nomeCivil?: string,
  nome?: string,
  uf?: string
): IntegrityRecord | undefined {
  if (officialId !== undefined && officialId !== null) {
    const byId = INTEGRITY_MAP.get(`${casa}:${officialId}`);
    if (byId) return byId;
  }

  const normCivil = normalizeName(nomeCivil);
  if (normCivil) {
    const byCivil = ALL_INTEGRITY_RECORDS.find((rec) => {
      if (rec.casa !== casa || !rec.nomeCivil) return false;
      if (rec.uf && uf && rec.uf !== uf) return false;
      return normalizeName(rec.nomeCivil) === normCivil;
    });
    if (byCivil) return byCivil;
  }

  const normNome = normalizeName(nome);
  if (normNome) {
    const byNome = ALL_INTEGRITY_RECORDS.find((rec) => {
      if (rec.casa !== casa) return false;
      if (rec.uf && uf && rec.uf !== uf) return false;
      return normalizeName(rec.nomeReferencia) === normNome;
    });
    if (byNome) return byNome;
  }

  return undefined;
}

export function getIntegrityRecordProfileHref(rec: IntegrityRecord): string {
  if (rec.officialId !== undefined && rec.officialId !== null) {
    return `/parlamentar/${rec.casa}-${rec.officialId}`;
  }
  return `/parlamentar/${rec.snapshotId ?? ''}`;
}
