import {
  getSnapshotParliamentarianById,
  readParliamentariansSnapshot,
} from '@/services/snapshotStore';
import { getParliamentarians } from '@/services/parliamentApi';
import {
  CongressCatalogMeta,
  OfficialParliamentarianDetails,
  Parliamentarian,
} from '@/types/parliament';

const CAMARA_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const SENADO_BASE = 'https://legis.senado.leg.br/dadosabertos';
const SPENDING_YEAR = 2025;
const DETAIL_TTL_MS = 20 * 60 * 1000;

const supplementalCache = new Map<
  string,
  {
    expiresAt: number;
    comissaoPrincipal?: string;
    officialDetails: OfficialParliamentarianDetails;
  }
>();

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CongressoEmNumeros/2.0 (Plataforma Civica Aberta)',
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} em ${url}`);
  }
  return (await res.json()) as T;
}

/**
 * Fonte Única de Verdade (Single Source of Truth):
 * Retorna o catálogo completo pré-calculado por `scripts/syncCongressData.ts`
 * a partir de `public/data/parliamentarians-snapshot.json`, sem disparar
 * requisições ao vivo para os 513 deputados ou recalcular notas.
 */
export async function fetchAllLiveCongressMembers(): Promise<{
  updatedAt: string;
  items: Parliamentarian[];
  meta: CongressCatalogMeta;
}> {
  const snap = readParliamentariansSnapshot();
  if (snap) {
    return snap;
  }

  // Fallback seguro apenas se o snapshot ainda não tiver sido gerado
  const items = getParliamentarians();
  const updatedAt = new Date().toISOString();
  return {
    updatedAt,
    items,
    meta: {
      camaraCount: items.filter((p) => p.casa === 'camara').length,
      senadoCount: items.filter((p) => p.casa === 'senado').length,
      curatedCount: items.length,
      penalizedCount: items.filter((p) => p.integrityFactor < 1.0).length,
      ceapsLoaded: false,
      liveConnected: false,
      syncedAt: updatedAt,
      spendingYear: SPENDING_YEAR,
    },
  };
}

interface CamaraDetailRes {
  dados?: {
    nomeCivil?: string;
    escolaridade?: string;
    ufNascimento?: string;
    municipioNascimento?: string;
    dataNascimento?: string;
    redeSocial?: string[];
    ultimoStatus?: {
      gabinete?: {
        sala?: string;
        predio?: string;
        andar?: string;
        telefone?: string;
        email?: string;
      };
    };
  };
}

interface CamaraOrgaosRes {
  dados?: {
    nomeOrgao?: string;
    siglaOrgao?: string;
    titulo?: string;
    dataFim?: string | null;
  }[];
}

interface CamaraProposicoesRes {
  dados?: {
    siglaTipo?: string;
    numero?: number;
    ano?: number;
    ementa?: string;
  }[];
}

interface CamaraDiscursosRes {
  dados?: { dataHoraInicio?: string }[];
}

interface CamaraFrentesRes {
  dados?: { id?: number; titulo?: string }[];
}

interface SenadoVotacoesRes {
  VotacaoParlamentar?: {
    Parlamentar?: {
      Votacoes?: {
        Votacao?: {
          SessaoPlenaria?: { DataSessao?: string };
          Materia?: {
            Sigla?: string;
            Numero?: string;
            Ano?: string;
            Ementa?: string;
          };
          DescricaoVotacao?: string;
          SiglaDescricaoVoto?: string;
        }[];
      };
    };
  };
}

interface SenadoAutoriasRes {
  MateriasAutoriaParlamentar?: {
    Parlamentar?: {
      Autorias?: {
        Autoria?: {
          Materia?: {
            Sigla?: string;
            Numero?: string;
            Ano?: string;
            Ementa?: string;
          };
        }[];
      };
    };
  };
}

interface SenadoComissoesRes {
  MembroComissaoParlamentar?: {
    Parlamentar?: {
      MembroComissoes?: {
        Comissao?: {
          IdentificacaoComissao?: {
            NomeComissao?: string;
            SiglaComissao?: string;
          };
          DescricaoParticipacao?: string;
          DataFim?: string;
        }[];
      };
    };
  };
}

/**
 * Carrega o parlamentar EXCLUSIVAMENTE a partir do snapshot pré-calculado
 * (mantendo `pillars`, `pillarDetails`, `baseObjectiveScore` e `objectiveScore`
 * 100% imutáveis e idênticos ao Ranking e Comparador) e anexa, sob demanda,
 * apenas detalhes suplementares informativos (gabinete, comissões, discursos
 * e proposições recentes).
 */
export async function fetchLiveParliamentarianDetail(
  id: string
): Promise<Parliamentarian | null> {
  const fromSnapshot = getSnapshotParliamentarianById(id);
  const base =
    fromSnapshot?.item ??
    (await fetchAllLiveCongressMembers()).items.find((p) => p.id === id);

  if (!base) return null;
  if (base.isIllustrative || !base.officialId) {
    return base;
  }

  const cachedSupp = supplementalCache.get(id);
  if (cachedSupp && cachedSupp.expiresAt > Date.now()) {
    return {
      ...base,
      comissaoPrincipal: cachedSupp.comissaoPrincipal ?? base.comissaoPrincipal,
      officialDetails: {
        ...base.officialDetails,
        ...cachedSupp.officialDetails,
      },
    };
  }

  const officialId = base.officialId;
  const nextOfficial: OfficialParliamentarianDetails = {
    ...(base.officialDetails ?? {}),
  };
  let nextComissaoPrincipal = base.comissaoPrincipal;

  if (base.casa === 'camara') {
    const [detailRes, orgaosRes, propRes, discRes, frentesRes] =
      await Promise.allSettled([
        fetchJson<CamaraDetailRes>(`${CAMARA_BASE}/deputados/${officialId}`),
        fetchJson<CamaraOrgaosRes>(
          `${CAMARA_BASE}/deputados/${officialId}/orgaos?itens=50`
        ),
        fetchJson<CamaraProposicoesRes>(
          `${CAMARA_BASE}/proposicoes?idDeputadoAutor=${officialId}&ano=${SPENDING_YEAR}&itens=20`
        ),
        fetchJson<CamaraDiscursosRes>(
          `${CAMARA_BASE}/deputados/${officialId}/discursos?dataInicio=${SPENDING_YEAR}-01-01&dataFim=${SPENDING_YEAR}-12-31&itens=50`
        ),
        fetchJson<CamaraFrentesRes>(
          `${CAMARA_BASE}/deputados/${officialId}/frentes`
        ),
      ]);

    if (detailRes.status === 'fulfilled' && detailRes.value.dados) {
      const d = detailRes.value.dados;
      nextOfficial.nomeCivil = d.nomeCivil ?? nextOfficial.nomeCivil;
      nextOfficial.escolaridade = d.escolaridade;
      nextOfficial.dataNascimento = d.dataNascimento;
      if (d.municipioNascimento || d.ufNascimento) {
        nextOfficial.naturalidade = [d.municipioNascimento, d.ufNascimento]
          .filter(Boolean)
          .join(' - ');
      }
      if (d.ultimoStatus?.gabinete) {
        nextOfficial.gabinete = d.ultimoStatus.gabinete;
      }
      if (Array.isArray(d.redeSocial)) {
        nextOfficial.redesSociais = d.redeSocial.slice(0, 5);
      }
    }

    if (
      orgaosRes.status === 'fulfilled' &&
      Array.isArray(orgaosRes.value.dados)
    ) {
      const activeOrgaos = orgaosRes.value.dados
        .filter((o) => !o.dataFim && o.nomeOrgao)
        .slice(0, 8)
        .map((o) => ({
          nome: o.nomeOrgao ?? o.siglaOrgao ?? 'Órgão',
          cargo: o.titulo ?? 'Membro',
        }));
      if (activeOrgaos.length > 0) {
        nextOfficial.comissoesAtivas = activeOrgaos;
        if (base.dataSource === 'official-live') {
          nextComissaoPrincipal = activeOrgaos[0].nome;
        }
      }
    }

    if (propRes.status === 'fulfilled' && Array.isArray(propRes.value.dados)) {
      nextOfficial.proposicoesRecentes = propRes.value.dados
        .slice(0, 6)
        .map((pr) => ({
          siglaTipo: pr.siglaTipo ?? 'PROP',
          numero: String(pr.numero ?? ''),
          ano: pr.ano ?? SPENDING_YEAR,
          ementa: pr.ementa ?? 'Sem ementa detalhada.',
        }));
    }

    if (discRes.status === 'fulfilled' && Array.isArray(discRes.value.dados)) {
      nextOfficial.totalDiscursos2025 = discRes.value.dados.length;
    }

    if (
      frentesRes.status === 'fulfilled' &&
      Array.isArray(frentesRes.value.dados)
    ) {
      nextOfficial.totalFrentes = frentesRes.value.dados.length;
    }
  } else {
    const [senDetailRes, votRes, autRes, comRes] = await Promise.allSettled([
      fetchJson<{
        DetalheParlamentar?: {
          Parlamentar?: {
            DadosBasicosParlamentar?: {
              DataNascimento?: string;
              Naturalidade?: string;
              UfNaturalidade?: string;
            };
          };
        };
      }>(`${SENADO_BASE}/senador/${officialId}.json`),
      fetchJson<SenadoVotacoesRes>(
        `${SENADO_BASE}/senador/${officialId}/votacoes.json?ano=${SPENDING_YEAR}`
      ),
      fetchJson<SenadoAutoriasRes>(
        `${SENADO_BASE}/senador/${officialId}/autorias.json?ano=${SPENDING_YEAR}`
      ),
      fetchJson<SenadoComissoesRes>(
        `${SENADO_BASE}/senador/${officialId}/comissoes.json`
      ),
    ]);

    if (senDetailRes.status === 'fulfilled') {
      const db =
        senDetailRes.value.DetalheParlamentar?.Parlamentar
          ?.DadosBasicosParlamentar;
      if (db?.DataNascimento) {
        nextOfficial.dataNascimento = db.DataNascimento;
      }
      if (db?.Naturalidade || db?.UfNaturalidade) {
        nextOfficial.naturalidade = [db.Naturalidade, db.UfNaturalidade]
          .filter(Boolean)
          .join(' - ');
      }
    }

    if (votRes.status === 'fulfilled') {
      const rawVotes =
        votRes.value.VotacaoParlamentar?.Parlamentar?.Votacoes?.Votacao ?? [];
      const votes = Array.isArray(rawVotes) ? rawVotes : [rawVotes];
      nextOfficial.votacoesReaisRecentes = votes.slice(0, 8).map((v) => ({
        data: v.SessaoPlenaria?.DataSessao ?? '',
        materia: v.Materia
          ? `${v.Materia.Sigla ?? ''} ${v.Materia.Numero ?? ''}/${v.Materia.Ano ?? ''}`.trim()
          : 'Sessão Plenária',
        descricao: v.DescricaoVotacao ?? v.Materia?.Ementa ?? 'Votação nominal',
        voto: v.SiglaDescricaoVoto ?? '—',
      }));
    }

    if (autRes.status === 'fulfilled') {
      const rawAut =
        autRes.value.MateriasAutoriaParlamentar?.Parlamentar?.Autorias
          ?.Autoria ?? [];
      const autList = Array.isArray(rawAut) ? rawAut : [rawAut];
      nextOfficial.proposicoesRecentes = autList.slice(0, 6).map((a) => ({
        siglaTipo: a.Materia?.Sigla ?? 'MAT',
        numero: String(a.Materia?.Numero ?? ''),
        ano: Number(a.Materia?.Ano ?? SPENDING_YEAR),
        ementa: a.Materia?.Ementa ?? 'Sem ementa detalhada.',
      }));
    }

    if (comRes.status === 'fulfilled') {
      const rawCom =
        comRes.value.MembroComissaoParlamentar?.Parlamentar?.MembroComissoes
          ?.Comissao ?? [];
      const comList = (Array.isArray(rawCom) ? rawCom : [rawCom])
        .filter((c) => !c.DataFim && c.IdentificacaoComissao?.NomeComissao)
        .slice(0, 8)
        .map((c) => ({
          nome:
            c.IdentificacaoComissao?.NomeComissao ??
            c.IdentificacaoComissao?.SiglaComissao ??
            'Comissão',
          cargo: c.DescricaoParticipacao ?? 'Membro',
        }));
      if (comList.length > 0) {
        nextOfficial.comissoesAtivas = comList;
        if (base.dataSource === 'official-live') {
          nextComissaoPrincipal = comList[0].nome;
        }
      }
    }
  }

  supplementalCache.set(id, {
    expiresAt: Date.now() + DETAIL_TTL_MS,
    comissaoPrincipal: nextComissaoPrincipal,
    officialDetails: nextOfficial,
  });

  // IMPORTANTE: retorna `base` intacto (pillars, pillarDetails, baseObjectiveScore
  // e objectiveScore vêm exclusivamente do snapshot SSOT e nunca são recalculados).
  return {
    ...base,
    comissaoPrincipal: nextComissaoPrincipal,
    officialDetails: nextOfficial,
  };
}
