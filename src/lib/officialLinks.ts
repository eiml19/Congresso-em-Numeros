import type { HouseType, PillarKey } from '@/types/parliament';

export interface OfficialSourceLink {
  label: string;
  url: string;
}

export interface OfficialParliamentarianLinks {
  profile: OfficialSourceLink;
  atuacao: OfficialSourceLink;
  producao: OfficialSourceLink;
  eficienciaGastos: OfficialSourceLink;
  transparencia: OfficialSourceLink;
  privilegios: OfficialSourceLink;
}

const CGU_EMENDAS_URL = 'https://portaldatransparencia.gov.br/emendas';

/**
 * Constrói links diretos para fontes oficiais primárias (Câmara, Senado e CGU)
 * para auditoria pública de cada parlamentar e pilar.
 */
export function buildOfficialParliamentarianLinks(
  casa: HouseType,
  officialId?: number
): OfficialParliamentarianLinks {
  const hasOfficialId =
    typeof officialId === 'number' &&
    Number.isFinite(officialId) &&
    officialId > 0;

  if (casa === 'camara') {
    if (hasOfficialId) {
      const id = Math.trunc(officialId);
      const profileUrl = `https://www.camara.leg.br/deputados/${id}`;
      const ceapUrl = `https://dadosabertos.camara.leg.br/api/v2/deputados/${id}/despesas`;
      return {
        profile: {
          label: 'Ficha oficial na Câmara dos Deputados',
          url: profileUrl,
        },
        atuacao: {
          label: 'Registro de atuação na Câmara',
          url: profileUrl,
        },
        producao: {
          label: 'Proposições na Câmara',
          url: `${profileUrl}/projetos-e-proposicoes`,
        },
        eficienciaGastos: {
          label: 'CEAP — Dados Abertos da Câmara',
          url: ceapUrl,
        },
        transparencia: {
          label: 'Emendas — Portal da Transparência (CGU)',
          url: CGU_EMENDAS_URL,
        },
        privilegios: {
          label: 'Despesas e verbas — Dados Abertos da Câmara',
          url: ceapUrl,
        },
      };
    }

    return {
      profile: {
        label: 'Portal de Dados Abertos da Câmara',
        url: 'https://dadosabertos.camara.leg.br',
      },
      atuacao: {
        label: 'Portal de Dados Abertos da Câmara',
        url: 'https://dadosabertos.camara.leg.br',
      },
      producao: {
        label: 'Proposições — Dados Abertos da Câmara',
        url: 'https://dadosabertos.camara.leg.br',
      },
      eficienciaGastos: {
        label: 'CEAP — Dados Abertos da Câmara',
        url: 'https://dadosabertos.camara.leg.br',
      },
      transparencia: {
        label: 'Emendas — Portal da Transparência (CGU)',
        url: CGU_EMENDAS_URL,
      },
      privilegios: {
        label: 'Dados Abertos da Câmara',
        url: 'https://dadosabertos.camara.leg.br',
      },
    };
  }

  if (hasOfficialId) {
    const id = Math.trunc(officialId);
    const profileUrl = `https://www25.senado.leg.br/web/senadores/senador/-/perfil/${id}`;
    const ceapsUrl = `https://www6g.senado.leg.br/transparencia/sen/${id}/`;
    return {
      profile: {
        label: 'Ficha oficial no Senado Federal',
        url: profileUrl,
      },
      atuacao: {
        label: 'Votações e atividade no Senado',
        url: profileUrl,
      },
      producao: {
        label: 'Matérias e relatorias no Senado',
        url: profileUrl,
      },
      eficienciaGastos: {
        label: 'CEAPS — Transparência do Senado',
        url: ceapsUrl,
      },
      transparencia: {
        label: 'Emendas — Portal da Transparência (CGU)',
        url: CGU_EMENDAS_URL,
      },
      privilegios: {
        label: 'Benefícios e CEAPS — Transparência do Senado',
        url: ceapsUrl,
      },
    };
  }

  return {
    profile: {
      label: 'Portal dos Senadores — Senado Federal',
      url: 'https://www25.senado.leg.br/web/senadores',
    },
    atuacao: {
      label: 'Portal dos Senadores — Senado Federal',
      url: 'https://www25.senado.leg.br/web/senadores',
    },
    producao: {
      label: 'Portal dos Senadores — Senado Federal',
      url: 'https://www25.senado.leg.br/web/senadores',
    },
    eficienciaGastos: {
      label: 'CEAPS — Transparência do Senado',
      url: 'https://www6g.senado.leg.br/transparencia/sen/',
    },
    transparencia: {
      label: 'Emendas — Portal da Transparência (CGU)',
      url: CGU_EMENDAS_URL,
    },
    privilegios: {
      label: 'CEAPS — Transparência do Senado',
      url: 'https://www6g.senado.leg.br/transparencia/sen/',
    },
  };
}

export function getPillarSourceLink(
  casa: HouseType,
  pillar: PillarKey,
  officialId?: number
): OfficialSourceLink {
  return buildOfficialParliamentarianLinks(casa, officialId)[pillar];
}
