import { KEY_BILLS, MOCK_PARLIAMENTARIANS } from '@/data/mockData';
import { findIntegrityRecord } from '@/data/integrityRecords';
import {
  calculateAge,
  calculateBaseObjectiveScore,
  calculateObjectiveScore,
  classifyPoliticalSpectrum,
} from '@/lib/scoring';
import {
  CongressCatalogMeta,
  KeyBill,
  Parliamentarian,
  ParliamentarianRaw,
  ParliamentFilterParams,
} from '@/types/parliament';

export type DataSourceMode = 'official-api' | 'mock';

export const CAMARA_API_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
export const SENADO_API_BASE = 'https://legis.senado.leg.br/dadosabertos';
export const SENADO_CEAPS_API_BASE =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps';

export const ACTIVE_DATA_SOURCE: DataSourceMode = 'official-api';

export interface ApiEndpointDoc {
  casa: 'Câmara dos Deputados' | 'Senado Federal';
  recurso: string;
  endpoint: string;
  usoNaFormula: string;
}

export const OFFICIAL_API_ENDPOINTS: ApiEndpointDoc[] = [
  {
    casa: 'Câmara dos Deputados',
    recurso: '513 deputados em exercício',
    endpoint: `${CAMARA_BASE_DOC()}/deputados?itens=1000&ordem=ASC&ordenarPor=nome`,
    usoNaFormula: 'Cadastro base, UF, partido, e-mail e foto oficial',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Perfil e gabinete do deputado',
    endpoint: `${CAMARA_BASE_DOC()}/deputados/{id}`,
    usoNaFormula: 'Escolaridade, naturalidade, gabinete e redes sociais',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Despesas CEAP (2023–2026)',
    endpoint: `${CAMARA_BASE_DOC()}/arquivos/ceap/Ano-{2023..2026}.json.zip`,
    usoNaFormula: 'Pilar Eficiência de Gastos (25%) anualizado vs. mediana estadual',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Comissões / órgãos ativos',
    endpoint: `${CAMARA_BASE_DOC()}/deputados/{id}/orgaos`,
    usoNaFormula: 'Participação ativa em órgãos e comissões',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Proposições e requerimentos (2023–2026)',
    endpoint: `${CAMARA_BASE_DOC()}/arquivos/proposicoesAutores/json/proposicoesAutores-{2023..2026}.json`,
    usoNaFormula: 'Pilar Produção e Fiscalização Técnica (25%) anualizado',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Eventos, discursos e frentes',
    endpoint: `${CAMARA_BASE_DOC()}/deputados/{id}/eventos | /discursos | /frentes`,
    usoNaFormula: 'Pilar Atuação em Plenário e Comissões (25%)',
  },
  {
    casa: 'Senado Federal',
    recurso: '81 senadores em exercício',
    endpoint: `${SENADO_API_BASE}/senador/lista/atual.json`,
    usoNaFormula: 'Cadastro base, UF, partido, e-mail e foto oficial',
  },
  {
    casa: 'Senado Federal',
    recurso: 'Votações nominais (2023–2026)',
    endpoint: `${SENADO_API_BASE}/senador/{codigo}/votacoes.json?ano={2023..2026}`,
    usoNaFormula: 'Presença real, abstenções e histórico nominal anualizado',
  },
  {
    casa: 'Senado Federal',
    recurso: 'Relatorias, autorias e comissões',
    endpoint: `${SENADO_API_BASE}/senador/{codigo}/relatorias.json | /autorias.json | /comissoes.json`,
    usoNaFormula: 'Pilar Produção e Fiscalização Técnica (25%)',
  },
  {
    casa: 'Senado Federal',
    recurso: 'Despesas reais CEAPS (2023–2026)',
    endpoint: `${SENADO_CEAPS_API_BASE}/{2023..2026}`,
    usoNaFormula: 'Pilar Eficiência de Gastos (25%) e mediana real anualizada por UF',
  },
  {
    casa: 'Câmara dos Deputados',
    recurso: 'Conselho de Ética — Representações (REP)',
    endpoint: `${CAMARA_BASE_DOC()}/proposicoes?siglaTipo=REP&dataApresentacaoInicio=2023-02-01`,
    usoNaFormula: 'Informativo: processos em andamento (impacto 0,00 na Nota Objetiva)',
  },
  {
    casa: 'Senado Federal',
    recurso: 'Conselho de Ética — Denúncias e Representações (DEN/REP)',
    endpoint: `${SENADO_API_BASE}/processo?tramitando=S&sigla=DEN | sigla=REP`,
    usoNaFormula: 'Informativo: processos em andamento (impacto 0,00; exclui PCE preliminar)',
  },
];

function CAMARA_BASE_DOC() {
  return CAMARA_API_BASE;
}

export function enrichParliamentarian(raw: ParliamentarianRaw): Parliamentarian {
  const baseObjectiveScore = calculateBaseObjectiveScore(
    raw.pillars,
    raw.pillarStatuses
  );
  const objectiveScore = calculateObjectiveScore(
    raw.pillars,
    raw.integrityFactor,
    raw.pillarStatuses
  );
  const idade = raw.idade ?? calculateAge(raw.dataNascimento);

  return {
    ...raw,
    idade,
    baseObjectiveScore,
    objectiveScore,
    canHighlight: raw.integrityFactor === 1.0,
  };
}

const LOCAL_FALLBACK_PARLIAMENTARIANS: Parliamentarian[] =
  MOCK_PARLIAMENTARIANS.map((raw) => {
    const record = findIntegrityRecord(raw.casa, raw.officialId);
    if (!record) return enrichParliamentarian(raw);
    return enrichParliamentarian({
      ...raw,
      integrityFactor: record.factor,
      integritySummary: record.resumo,
      integrityTribunal: record.tribunal,
      integrityProcess: record.processo,
      integritySource: record.fonte,
    });
  });

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterParliamentarians(
  list: Parliamentarian[],
  filters?: ParliamentFilterParams
): Parliamentarian[] {
  if (!filters) return list.filter((p) => !p.excludedFromRanking);

  const normalizedQuery = filters.search ? normalizeSearch(filters.search) : '';
  const hasSearch = normalizedQuery.length > 0;
  const includeExcluded = Boolean(filters.showExcluded) || hasSearch;

  return list.filter((p) => {
    if (!includeExcluded && p.excludedFromRanking) {
      return false;
    }
    if (filters.casa && filters.casa !== 'todas' && p.casa !== filters.casa) {
      return false;
    }
    if (filters.uf && filters.uf !== 'TODOS' && p.uf !== filters.uf) {
      return false;
    }
    if (
      filters.partido &&
      filters.partido !== 'TODOS' &&
      p.partido !== filters.partido
    ) {
      return false;
    }
    if (filters.sexo && filters.sexo !== 'todos' && p.sexo !== filters.sexo) {
      return false;
    }
    if (
      filters.espectro &&
      filters.espectro !== 'todos' &&
      classifyPoliticalSpectrum(p.ideology) !== filters.espectro
    ) {
      return false;
    }
    if (filters.integridade && filters.integridade !== 'todos') {
      if (
        filters.integridade === 'ficha-limpa' &&
        p.integrityFactor < 1.0
      ) {
        return false;
      }
      if (
        filters.integridade === 'condenacoes' &&
        p.integrityFactor >= 1.0
      ) {
        return false;
      }
    }
    if (filters.minPillar && filters.minPillar !== 'todos') {
      const threshold = filters.minPillarScore ?? 7;
      const val = p.pillars[filters.minPillar];
      if (val === null || val < threshold) {
        return false;
      }
    }
    if (filters.govAlignmentBand && filters.govAlignmentBand !== 'todos') {
      const gov = p.voteAlignment?.govAlignment;
      const valid =
        Boolean(p.voteAlignment?.availableInHouse) &&
        gov !== null &&
        gov !== undefined &&
        !gov.lowCoverage &&
        gov.alignmentPct !== null;
      if (filters.govAlignmentBand === 'indisponivel') {
        if (valid) return false;
      } else {
        if (!valid || gov.alignmentPct === null) return false;
        if (filters.govAlignmentBand === 'alto' && gov.alignmentPct < 75) {
          return false;
        }
        if (
          filters.govAlignmentBand === 'medio' &&
          (gov.alignmentPct < 40 || gov.alignmentPct >= 75)
        ) {
          return false;
        }
        if (filters.govAlignmentBand === 'baixo' && gov.alignmentPct >= 40) {
          return false;
        }
      }
    }
    if (hasSearch) {
      const haystack = normalizeSearch(
        `${p.nome} ${p.officialDetails?.nomeCivil ?? ''} ${p.partido} ${p.uf} ${p.cargo} ${p.comissaoPrincipal}`
      );
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });
}

export function getParliamentarians(
  filters?: ParliamentFilterParams
): Parliamentarian[] {
  return filterParliamentarians(LOCAL_FALLBACK_PARLIAMENTARIANS, filters);
}

export function getParliamentarianById(id: string): Parliamentarian | undefined {
  return LOCAL_FALLBACK_PARLIAMENTARIANS.find((p) => p.id === id);
}

export function getParliamentariansByIds(
  ids: string[],
  sourceList: Parliamentarian[] = LOCAL_FALLBACK_PARLIAMENTARIANS
): Parliamentarian[] {
  return ids
    .map((id) => sourceList.find((p) => p.id === id))
    .filter((item): item is Parliamentarian => Boolean(item));
}

export function getKeyBills(): KeyBill[] {
  return [...KEY_BILLS];
}

export function getFilterOptions(
  sourceList: Parliamentarian[] = LOCAL_FALLBACK_PARLIAMENTARIANS
): { ufs: string[]; partidos: string[] } {
  const ufs = Array.from(new Set(sourceList.map((p) => p.uf))).sort();
  const partidos = Array.from(
    new Set(sourceList.map((p) => p.partido))
  ).sort();
  return { ufs, partidos };
}

export function getApiIntegrationMetadata() {
  return {
    activeSource: ACTIVE_DATA_SOURCE,
    camaraBase: CAMARA_API_BASE,
    senadoBase: SENADO_API_BASE,
    senadoCeapsBase: SENADO_CEAPS_API_BASE,
    endpoints: OFFICIAL_API_ENDPOINTS,
    totalMockRecords: LOCAL_FALLBACK_PARLIAMENTARIANS.length,
  };
}

export async function fetchCongressListClient(
  legislature?: 57 | 58
): Promise<{
  updatedAt: string;
  items: Parliamentarian[];
  meta: CongressCatalogMeta;
}> {
  // Lê diretamente o snapshot estático pré-processado (Fonte Única de Verdade)
  // Usa cache: 'no-cache' (ETag / 304) para garantir paridade imediata com o SSR do Perfil após qualquer sync
  const candidateUrls = legislature
    ? [
        `/data/snapshot-${legislature}.json`,
        '/data/parliamentarians-snapshot.json',
      ]
    : ['/data/parliamentarians-snapshot.json'];

  for (const url of candidateUrls) {
    const snapshotRes = await fetch(url, {
      cache: 'no-cache',
    });
    if (snapshotRes.ok) {
      const data = (await snapshotRes.json()) as {
        updatedAt: string;
        items: Parliamentarian[];
        meta: CongressCatalogMeta;
      };
      if (Array.isArray(data.items) && data.items.length > 0) {
        return data;
      }
    }
  }

  // Fallback para a rota interna que lê o mesmo snapshot no servidor
  const apiRes = await fetch('/api/congresso');
  if (!apiRes.ok) {
    throw new Error(`Falha ao carregar snapshot do Congresso (${apiRes.status})`);
  }
  return (await apiRes.json()) as {
    updatedAt: string;
    items: Parliamentarian[];
    meta: CongressCatalogMeta;
  };
}
