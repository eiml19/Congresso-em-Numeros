import type {
  HouseType,
  KeyBill,
  Parliamentarian,
  VotePosition,
} from '@/types/parliament';

export interface BillVoteTally {
  sim: number;
  nao: number;
  abstencao: number;
  obstrucao: number;
  ausente: number;
  totalRegistrados: number;
  totalPosicionados: number;
}

export interface PartyVoteTrend {
  partido: string;
  sim: number;
  nao: number;
  abstencao: number;
  obstrucao: number;
  ausente: number;
  tendencia: 'SIM' | 'NAO' | 'DIVIDIDO' | 'SEM_POSICAO';
}

export interface IndividualVoteRow {
  parliamentarianId: string;
  nome: string;
  partido: string;
  uf: string;
  casa: HouseType;
  avatarUrl?: string;
  voto: VotePosition;
}

export interface BillRollCallSummary {
  bill: KeyBill;
  casas: HouseType[];
  tally: BillVoteTally;
  camaraUrl: string | null;
  senadoUrl: string | null;
  partyTrends: PartyVoteTrend[];
  votes: IndividualVoteRow[];
}

export function buildBillOfficialUrls(bill: KeyBill): {
  camaraUrl: string | null;
  senadoUrl: string | null;
} {
  return {
    camaraUrl: bill.camaraVotacaoId
      ? `https://dadosabertos.camara.leg.br/api/v2/votacoes/${encodeURIComponent(bill.camaraVotacaoId)}`
      : null,
    senadoUrl: bill.senadoVotacaoCodigo
      ? `https://legis.senado.leg.br/dadosabertos/votacao?codigoSessaoVotacao=${bill.senadoVotacaoCodigo}`
      : null,
  };
}

/**
 * Consolida placares reais, tendência observada por bancada e votos nominais
 * individuais de cada projeto-chave a partir do snapshot oficial.
 */
export function buildBillRollCallSummaries(
  bills: KeyBill[],
  parliamentarians: Parliamentarian[]
): BillRollCallSummary[] {
  const activeMembers = parliamentarians.filter(
    (p) =>
      !p.id.startsWith('tse2026-') &&
      !(p.mandateStatus2027 === 'NOVO_MANDATO' && (p.activeDays ?? 0) === 0)
  );

  return bills.map((bill) => {
    const casas: HouseType[] = [];
    if (bill.camaraVotacaoId) casas.push('camara');
    if (bill.senadoVotacaoCodigo) casas.push('senado');

    const tally: BillVoteTally = {
      sim: 0,
      nao: 0,
      abstencao: 0,
      obstrucao: 0,
      ausente: 0,
      totalRegistrados: 0,
      totalPosicionados: 0,
    };

    const votes: IndividualVoteRow[] = [];
    const byParty = new Map<
      string,
      { sim: number; nao: number; abstencao: number; obstrucao: number; ausente: number }
    >();

    for (const p of activeMembers) {
      const record = p.votes.find((v) => v.billId === bill.id);
      if (!record) continue;

      votes.push({
        parliamentarianId: p.id,
        nome: p.nome,
        partido: p.partido,
        uf: p.uf,
        casa: p.casa,
        avatarUrl: p.avatarUrl,
        voto: record.voto,
      });

      tally.totalRegistrados++;
      const partyStats = byParty.get(p.partido) ?? {
        sim: 0,
        nao: 0,
        abstencao: 0,
        obstrucao: 0,
        ausente: 0,
      };

      switch (record.voto) {
        case 'SIM':
          tally.sim++;
          tally.totalPosicionados++;
          partyStats.sim++;
          break;
        case 'NAO':
          tally.nao++;
          tally.totalPosicionados++;
          partyStats.nao++;
          break;
        case 'ABSTENCAO':
          tally.abstencao++;
          partyStats.abstencao++;
          break;
        case 'OBSTRUCAO':
          tally.obstrucao++;
          partyStats.obstrucao++;
          break;
        case 'AUSENTE':
          tally.ausente++;
          partyStats.ausente++;
          break;
      }

      byParty.set(p.partido, partyStats);
    }

    votes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    const partyTrends: PartyVoteTrend[] = Array.from(byParty.entries())
      .map(([partido, s]) => {
        const positioned = s.sim + s.nao;
        let tendencia: PartyVoteTrend['tendencia'] = 'SEM_POSICAO';
        if (positioned > 0) {
          const simShare = s.sim / positioned;
          if (simShare >= 0.7) tendencia = 'SIM';
          else if (simShare <= 0.3) tendencia = 'NAO';
          else tendencia = 'DIVIDIDO';
        }
        return { partido, ...s, tendencia };
      })
      .sort(
        (a, b) =>
          b.sim + b.nao - (a.sim + a.nao) ||
          a.partido.localeCompare(b.partido, 'pt-BR')
      );

    const { camaraUrl, senadoUrl } = buildBillOfficialUrls(bill);

    return {
      bill,
      casas,
      tally,
      camaraUrl,
      senadoUrl,
      partyTrends,
      votes,
    };
  });
}
