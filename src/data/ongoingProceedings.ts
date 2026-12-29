import { normalizeName } from '@/lib/normalizeName';
import { HouseType, OngoingProceeding } from '@/types/parliament';

export interface OngoingProceedingRecord {
  casa: HouseType;
  officialId?: number;
  snapshotId?: string;
  nomeReferencia: string;
  nomeCivil?: string;
  uf?: string;
  proceeding: OngoingProceeding;
}

/**
 * Registro auditável e estritamente informativo de procedimentos formais
 * em andamento (SEM condenação colegiada ou definitiva):
 * - Ações penais com denúncia formalmente recebida (condição de réu), ou
 * - Representações formalmente admitidas no Conselho de Ética.
 *
 * NÃO inclui inquéritos iniciais, boletins de ocorrência ou acusações sem
 * recebimento formal. Impacto na Nota Objetiva: estritamente 0,00.
 */
export const ALL_ONGOING_PROCEEDINGS: OngoingProceedingRecord[] = [
  {
    casa: 'camara',
    snapshotId: 'tse2026-camara-160002547593',
    nomeReferencia: 'Ricardo Arruda',
    nomeCivil: 'RICARDO ARRUDA NUNES',
    uf: 'PR',
    proceeding: {
      title:
        'Ação penal por peculato, tráfico de influência e associação criminosa (denúncia recebida)',
      courtOrBody:
        'Órgão Especial do Tribunal de Justiça do Paraná (TJPR)',
      caseNumber: 'Ação Penal Originária — Órgão Especial TJPR',
      status: 'Réu — ação penal em trâmite (sem condenação)',
      sourceUrl: 'https://www.tjpr.jus.br/',
      verifiedAt: '2026-12-28',
    },
  },
  {
    casa: 'senado',
    officialId: 6331,
    nomeReferencia: 'Sergio Moro',
    nomeCivil: 'SERGIO FERNANDO MORO',
    uf: 'PR',
    proceeding: {
      title:
        'Ação penal por calúnia contra o ministro Gilmar Mendes (denúncia recebida)',
      courtOrBody: '1.ª Turma do Supremo Tribunal Federal (STF)',
      caseNumber: 'AP 2842',
      status: 'Réu — ação penal em trâmite no STF (sem condenação)',
      sourceUrl: 'https://portal.stf.jus.br/processos/listarProcessos.asp?classe=AP&numeroProcesso=2842',
      verifiedAt: '2026-12-29',
    },
  },
  {
    casa: 'camara',
    officialId: 220526,
    nomeReferencia: 'Gilvan da Federal',
    uf: 'ES',
    proceeding: {
      title:
        'Ação penal por injúria (denúncia recebida por unanimidade pela 1.ª Turma do STF em 18/08/2026)',
      courtOrBody: '1.ª Turma do Supremo Tribunal Federal (STF)',
      caseNumber: 'Inq 4999 / Ação Penal STF',
      status: 'Réu — ação penal em trâmite no STF (sem condenação)',
      sourceUrl: 'https://portal.stf.jus.br/processos/listarProcessos.asp?classe=Inq&numeroProcesso=4999',
      verifiedAt: '2026-12-29',
    },
  },
  {
    casa: 'camara',
    officialId: 220568,
    nomeReferencia: 'Gustavo Gayer',
    uf: 'GO',
    proceeding: {
      title:
        'Ação penal por injúria contra o presidente da República (denúncia recebida por unanimidade pela 1.ª Turma do STF em 28/04/2026)',
      courtOrBody: '1.ª Turma do Supremo Tribunal Federal (STF)',
      caseNumber: 'Inq 4974 / Ação Penal STF',
      status: 'Réu — ação penal em trâmite no STF (sem condenação)',
      sourceUrl: 'https://portal.stf.jus.br/processos/listarProcessos.asp?classe=Inq&numeroProcesso=4974',
      verifiedAt: '2026-12-29',
    },
  },
  {
    casa: 'camara',
    officialId: 204515,
    nomeReferencia: 'André Janones',
    uf: 'MG',
    proceeding: {
      title:
        'Ação penal privada por injúria (queixa-crime recebida pelo Plenário do STF em junho de 2024)',
      courtOrBody: 'Plenário do Supremo Tribunal Federal (STF)',
      caseNumber: 'Pet 11204 / Ação Penal STF',
      status: 'Réu — ação penal em trâmite no STF (sem condenação)',
      sourceUrl: 'https://portal.stf.jus.br/processos/listarProcessos.asp?classe=Pet&numeroProcesso=11204',
      verifiedAt: '2026-12-29',
    },
  },
];

export function findOngoingProceedings(
  casa: HouseType,
  officialId?: number,
  nomeCivil?: string,
  nome?: string,
  uf?: string
): OngoingProceeding[] {
  const normCivil = normalizeName(nomeCivil);
  const normNome = normalizeName(nome);

  const matches = ALL_ONGOING_PROCEEDINGS.filter((rec) => {
    if (rec.casa !== casa) return false;

    if (
      officialId !== undefined &&
      officialId !== null &&
      rec.officialId !== undefined &&
      rec.officialId === officialId
    ) {
      return true;
    }

    if (normCivil && rec.nomeCivil) {
      if (rec.uf && uf && rec.uf !== uf) return false;
      if (normalizeName(rec.nomeCivil) === normCivil) return true;
    }

    if (normNome) {
      if (rec.uf && uf && rec.uf !== uf) return false;
      if (normalizeName(rec.nomeReferencia) === normNome) return true;
    }

    return false;
  });

  return matches.map((m) => m.proceeding);
}
