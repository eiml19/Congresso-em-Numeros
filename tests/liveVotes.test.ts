import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillShortSubject,
  extractPropositionIdFromVoteId,
  extractTallyFromCamaraDescription,
  fetchLiveVotesWindow,
  formatVoteHeadline,
  getMonthDateRange,
  isValidIsoDate,
  isValidVoteId,
  normalizeCamaraAgenda,
  normalizeCamaraVoteDetail,
  normalizeCamaraVoteListItem,
  normalizeSenadoAgendaDay,
  normalizeSenadoVoteDetail,
  normalizeSenadoVoteListItem,
  normalizeSenadoVotePosition,
  parseDaysParam,
  parseHouseFilter,
  parseYearMonth,
} from '../src/lib/liveVotesClient';

test('validadores de parâmetros rejeitam datas, filtros e IDs inválidos', () => {
  assert.equal(isValidIsoDate('2025-12-10'), true);
  assert.equal(isValidIsoDate('2025-02-31'), false);
  assert.equal(isValidIsoDate('2025-13-01'), false);
  assert.equal(isValidIsoDate('../../etc/passwd'), false);

  assert.equal(parseHouseFilter(null), 'todas');
  assert.equal(parseHouseFilter('camara'), 'camara');
  assert.equal(parseHouseFilter('SENADO'), 'senado');
  assert.equal(parseHouseFilter('congresso'), null);

  assert.equal(parseDaysParam(null, 7), 7);
  assert.equal(parseDaysParam('14', 7), 14);
  assert.equal(parseDaysParam('0', 7), null);
  assert.equal(parseDaysParam('30', 7), null);
  assert.equal(parseDaysParam('abc', 7), null);

  assert.deepEqual(parseYearMonth('2025', '12'), { ano: 2025, mes: 12 });
  assert.equal(parseYearMonth('2020', '1'), null);
  assert.equal(parseYearMonth('2025', '13'), null);
  assert.equal(parseYearMonth('2025;drop', '5'), null);

  assert.equal(isValidVoteId('camara', '2357053-62'), true);
  assert.equal(isValidVoteId('camara', '../votos'), false);
  assert.equal(isValidVoteId('senado', '2025-12-03_7030'), true);
  assert.equal(isValidVoteId('senado', '2025-02-31_7030'), false);
  assert.equal(isValidVoteId('senado', '7030'), true);
  assert.equal(isValidVoteId('senado', 'abc_xyz'), false);

  const pastRange = getMonthDateRange(2025, 2, new Date('2026-12-30T15:00:00Z'));
  assert.equal(pastRange.dataInicio, '2025-02-01');
  assert.equal(pastRange.dataFim, '2025-02-28');
  assert.equal(pastRange.isCurrentOrFutureMonth, false);

  const curRange = getMonthDateRange(2026, 12, new Date('2026-12-30T15:00:00Z'));
  assert.equal(curRange.isCurrentOrFutureMonth, true);
});

test('normalizadores da Câmara extraem placar, pauta e orientações formais', () => {
  const tally = extractTallyFromCamaraDescription(
    'Rejeitado o Parecer. Sim: 227; Não: 170; Abstenção: 10; Obstrução: 3; Total: 410.'
  );
  assert.deepEqual(tally, {
    sim: 227,
    nao: 170,
    abstencao: 10,
    obstrucao: 3,
    total: 410,
  });

  const listItem = normalizeCamaraVoteListItem(
    {
      id: '2234260-208',
      data: '2025-12-10',
      siglaOrgao: 'PLEN',
      proposicaoObjeto: null,
      descricao: 'Aprovada a Emenda. Sim: 300; Não: 100; Abstenção: 2; Total: 402.',
      aprovacao: 1,
    },
    {
      codigo: 'PL 6461/2019',
      ementa: 'Institui o Estatuto do Aprendiz e dá outras providências.',
    }
  );
  assert.equal(listItem.aprovacao, true);
  assert.equal(listItem.codigo, 'PL 6461/2019');
  assert.equal(listItem.titulo, 'PL 6461/2019 — Estatuto do Aprendiz');
  assert.equal(listItem.tally?.sim, 300);
  assert.equal(listItem.tally?.nao, 100);

  assert.equal(extractPropositionIdFromVoteId('2234260-208'), 2234260);
  assert.equal(buildBillShortSubject('PL 2331/2022', 'Qualquer ementa'), 'PL do Streaming');
  assert.equal(
    formatVoteHeadline('PL 2331/2022', 'PL do Streaming', '2331-1'),
    'PL 2331/2022 — PL do Streaming'
  );

  const agenda = normalizeCamaraAgenda(
    [
      {
        id: 80613,
        dataHoraInicio: '2025-12-02T17:12',
        situacao: 'Encerrada',
        descricaoTipo: 'Sessão Deliberativa',
        orgaos: [{ sigla: 'PLEN' }],
      },
    ],
    new Map([
      [
        80613,
        [
          {
            titulo: 'MPV 1308/2025',
            regime: 'Urgência (Art. 62, CF)',
            proposicaoRelacionada_: {
              siglaTipo: 'MPV',
              numero: '1308',
              ano: '2025',
              ementa: 'Licenciamento ambiental especial.',
            },
            uriVotacao:
              'https://dadosabertos.camara.leg.br/api/v2/votacoes/2541991-26/',
          },
        ],
      ],
    ])
  );
  assert.equal(agenda.length, 1);
  assert.equal(agenda[0].itens[0].votacaoId, '2541991-26');

  const detail = normalizeCamaraVoteDetail(
    {
      id: '2357053-62',
      data: '2025-12-10',
      siglaOrgao: 'PLEN',
      descricao: 'Aprovado.',
      aprovacao: 1,
      proposicoesAfetadas: [
        { id: 123, siglaTipo: 'PLP', numero: 93, ano: 2023, ementa: 'Regra fiscal.' },
      ],
    },
    [
      { tipoVoto: 'Sim', deputado_: { id: 1, nome: 'Ana', siglaPartido: 'PT', siglaUf: 'SP' } },
      { tipoVoto: 'Obstrução', deputado_: { id: 2, nome: 'Bruno', siglaPartido: 'PL', siglaUf: 'MG' } },
    ],
    [{ siglaPartidoBloco: 'Governo', orientacaoVoto: 'Sim' }]
  );
  assert.equal(detail.orientacoesDisponiveis, true);
  assert.equal(detail.orientacoes.length, 1);
  assert.equal(detail.tally.sim, 1);
  assert.equal(detail.tally.obstrucao, 1);
});

test('normalizadores do Senado tratam Sessao única, removem votos da listagem e marcam orientacoesDisponiveis=false', () => {
  assert.equal(normalizeSenadoVotePosition('Sim'), 'SIM');
  assert.equal(normalizeSenadoVotePosition('Não'), 'NAO');
  assert.equal(normalizeSenadoVotePosition('Abstenção'), 'ABSTENCAO');
  assert.equal(normalizeSenadoVotePosition('Votou'), 'VOTO_SECRETO');
  assert.equal(normalizeSenadoVotePosition('P-NRV'), 'AUSENTE');

  // Objeto único (não array) em Sessao e Materia
  const agenda = normalizeSenadoAgendaDay(
    {
      AgendaPlenario: {
        Sessoes: {
          Sessao: {
            CodigoSessao: '526727',
            Data: '2025-12-10',
            Hora: '14:00',
            TipoSessao: 'SESSÃO DELIBERATIVA ORDINÁRIA',
            SituacaoSessao: 'Encerrada',
            PautaConfirmada: 'Sim',
            Materias: {
              Materia: {
                DescricaoIdentificacaoMateria: 'PRS 59/2025',
                Ementa: 'Operação de crédito externo.',
              },
            },
          },
        },
      },
    },
    '2025-12-10'
  );
  assert.equal(agenda.length, 1);
  assert.equal(agenda[0].itens.length, 1);
  assert.equal(agenda[0].itens[0].codigo, 'PRS 59/2025');

  const rawRow = {
    codigoSessaoVotacao: 7030,
    codigoMateria: 170657,
    dataSessao: '2025-12-03',
    identificacao: 'PLP 163/2025',
    descricaoVotacao: 'Votação nominal.',
    ementa: 'Altera a Lei Complementar nº 200.',
    resultadoVotacao: 'A',
    votacaoSecreta: 'N',
    totalVotosSim: 55,
    totalVotosNao: 10,
    totalVotosAbstencao: 1,
    votos: [
      {
        codigoParlamentar: 5982,
        nomeParlamentar: 'Alessandro Vieira',
        siglaPartidoParlamentar: 'MDB',
        siglaUFParlamentar: 'SE',
        siglaVotoParlamentar: 'Sim',
      },
    ],
  };

  const listItem = normalizeSenadoVoteListItem(rawRow);
  assert.equal(listItem.id, '2025-12-03_7030');
  assert.equal(listItem.aprovacao, true);
  assert.equal('votos' in listItem, false);

  const detail = normalizeSenadoVoteDetail(rawRow);
  assert.equal(detail.orientacoesDisponiveis, false);
  assert.deepEqual(detail.orientacoes, []);
  assert.equal(detail.votos.length, 1);
  assert.equal(detail.tally.sim, 55);
});

test('fetchLiveVotesWindow isola falha parcial quando uma Casa retorna HTTP 500', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: URL | RequestInfo) => {
    const url = String(input);
    if (url.includes('dadosabertos.camara.leg.br')) {
      return new Response('Internal Server Error', { status: 500 });
    }
    if (url.includes('legis.senado.leg.br')) {
      return new Response(
        JSON.stringify([
          {
            codigoSessaoVotacao: 9001,
            dataSessao: '2026-12-28',
            identificacao: 'PL 1/2026',
            descricaoVotacao: 'Votação teste Senado.',
            resultadoVotacao: 'A',
            totalVotosSim: 45,
            totalVotosNao: 20,
            totalVotosAbstencao: 0,
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;

  try {
    const res = await fetchLiveVotesWindow({
      casa: 'todas',
      dias: 7,
      now: new Date('2026-12-30T15:00:00Z'),
    });
    assert.equal(res.houseStatus.camara.ok, false);
    assert.equal(res.houseStatus.senado.ok, true);
    assert.equal(res.votes.length, 1);
    assert.equal(res.votes[0].casa, 'senado');
    assert.equal(res.votes[0].id, '2026-12-28_9001');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
