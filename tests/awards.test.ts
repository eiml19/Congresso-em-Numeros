import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareAwardCandidates,
  compareCollectiveCandidates,
  computeAwardsSummary,
  getAnnualReleaseDateIso,
  getLegislatureReleaseDateIso,
  getParliamentarianPublishedAwards,
  getReleaseStatus,
} from '../src/lib/awards';
import {
  buildCoalitionRankings,
  buildPartyRankings,
} from '../src/lib/partyRankings';
import { buildStateRankings } from '../src/lib/stateRankings';
import type { Parliamentarian } from '../src/types/parliament';

function makeParl(
  overrides: Partial<Parliamentarian> & { id: string; nome: string; casa: 'camara' | 'senado' }
): Parliamentarian {
  return {
    cargo: overrides.casa === 'camara' ? 'Deputado Federal' : 'Senador',
    partido: 'ABC',
    uf: 'SP',
    mandatos: 1,
    comissaoPrincipal: 'CCJ',
    biografiaCurta: 'Teste',
    dataSource: 'official-live',
    integrityFactor: 1.0,
    integritySummary: 'Sem condenação enquadrada.',
    pillars: {
      atuacao: 8.0,
      producao: 8.0,
      eficienciaGastos: 8.0,
      transparencia: 8.0,
      privilegios: 8.0,
    },
    availablePillarsCount: 5,
    excludedFromRanking: false,
    pillarDetails: {
      eficienciaGastos: {
        gastoAnual: 200000,
        tetoAnual: 500000,
        percentualTeto: 40,
      },
    } as unknown as Parliamentarian['pillarDetails'],
    ideology: {
      economia: 0,
      tributacao: 0,
      trabalho: 0,
      costumes: 0,
      liberdades: 0,
      meioAmbiente: 0,
      seguranca: 0,
      soberania: 0,
    },
    votes: [],
    baseObjectiveScore: 8.0,
    objectiveScore: 8.0,
    canHighlight: true,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 8.0,
        pillars: {
          atuacao: 8.0,
          producao: 8.0,
          gastos: 8.0,
          transparencia: 8.0,
          mordomias: 8.0,
        },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
    ...overrides,
  };
}

test('Bloqueia parlamentares com condenação colegiada ou definitiva, mas não desclassifica processos em andamento', () => {
  const condenado2a = makeParl({
    id: 'cam-cond-2a',
    nome: 'Condenado 2a Inst',
    casa: 'camara',
    integrityFactor: 0.75,
    objectiveScore: 9.8,
    baseObjectiveScore: 9.8,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 9.8,
        pillars: { atuacao: 9.8, producao: 9.8, gastos: 9.8, transparencia: 9.8, mordomias: 9.8 },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  });
  const condenadoDef = makeParl({
    id: 'cam-cond-def',
    nome: 'Condenado Definitivo',
    casa: 'camara',
    integrityFactor: 0.5,
    objectiveScore: 9.9,
    baseObjectiveScore: 9.9,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 9.9,
        pillars: { atuacao: 9.9, producao: 9.9, gastos: 9.9, transparencia: 9.9, mordomias: 9.9 },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  });
  const comProcessoSemCondenacao = makeParl({
    id: 'cam-processo-aberto',
    nome: 'Com Processo Sem Condenação',
    casa: 'camara',
    integrityFactor: 1.0,
    ongoingProceedings: [
      {
        title: 'Ação Penal em trâmite',
        courtOrBody: 'STF',
        caseNumber: 'AP 9999',
        status: 'Em trâmite',
        sourceUrl: 'https://portal.stf.jus.br',
        verifiedAt: '2026-12-01',
      },
    ],
    objectiveScore: 8.6,
    baseObjectiveScore: 8.6,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 8.6,
        pillars: { atuacao: 8.6, producao: 8.6, gastos: 8.6, transparencia: 8.6, mordomias: 8.6 },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  });
  const segundoLugar = makeParl({
    id: 'cam-segundo',
    nome: 'Segundo Limpo',
    casa: 'camara',
    integrityFactor: 1.0,
    objectiveScore: 8.1,
    baseObjectiveScore: 8.1,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 8.1,
        pillars: { atuacao: 8.1, producao: 8.1, gastos: 8.1, transparencia: 8.1, mordomias: 8.1 },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  });

  const summary = computeAwardsSummary(
    [condenado2a, condenadoDef, comProcessoSemCondenacao, segundoLugar],
    { now: new Date('2027-01-25T15:00:00Z'), years: [2025] }
  );

  assert.equal(summary.annualAwardsByYear[2025].camara.winners.length, 1);
  assert.equal(
    summary.annualAwardsByYear[2025].camara.winners[0].id,
    'cam-processo-aberto'
  );
  assert.equal(summary.legislatureAwards.camara.winners[0].id, 'cam-processo-aberto');
  assert.equal(summary.legislatureAwards.camara.eligiblePoolSize, 2);

  const badges = getParliamentarianPublishedAwards(
    'cam-processo-aberto',
    [condenado2a, condenadoDef, comProcessoSemCondenacao, segundoLugar],
    new Date('2027-01-25T15:00:00Z')
  );
  assert.equal(badges.length, 2);
});

test('Calendário de liberação em BRT: 19/12 bloqueado vs 20/12 liberado; 21/01/2027 bloqueado vs 22/01/2027 liberado', () => {
  assert.equal(getAnnualReleaseDateIso(2026), '2026-12-20');
  assert.equal(getLegislatureReleaseDateIso(2026), '2027-01-22');

  // 19/12/2026 23:59 BRT (= 2026-12-20T02:59:00Z) -> ainda bloqueado!
  const beforeAnnual = getReleaseStatus(
    '2026-12-20',
    new Date('2026-12-20T02:59:00Z')
  );
  assert.equal(beforeAnnual.released, false);
  assert.equal(beforeAnnual.daysUntilRelease, 1);

  // 20/12/2026 00:01 BRT (= 2026-12-20T03:01:00Z) -> liberado!
  const onAnnual = getReleaseStatus(
    '2026-12-20',
    new Date('2026-12-20T03:01:00Z')
  );
  assert.equal(onAnnual.released, true);
  assert.equal(onAnnual.daysUntilRelease, 0);

  // 21/01/2027 23:30 BRT (= 2027-01-22T02:30:00Z) -> legislatura bloqueada!
  const beforeLeg = getReleaseStatus(
    '2027-01-22',
    new Date('2027-01-22T02:30:00Z')
  );
  assert.equal(beforeLeg.released, false);
  assert.equal(beforeLeg.daysUntilRelease, 1);

  // 22/01/2027 00:05 BRT (= 2027-01-22T03:05:00Z) -> legislatura liberada!
  const onLeg = getReleaseStatus(
    '2027-01-22',
    new Date('2027-01-22T03:05:00Z')
  );
  assert.equal(onLeg.released, true);
  assert.equal(onLeg.daysUntilRelease, 0);

  // Antes da liberação, não vaza winners nem runnersUp
  const p = makeParl({ id: 'sen-1', nome: 'Senador Teste', casa: 'senado' });
  const embargoed = computeAwardsSummary([p], {
    now: new Date('2026-12-30T15:00:00Z'),
    years: [2026],
  });
  assert.equal(embargoed.legislatureAwards.senado.released, false);
  assert.deepEqual(embargoed.legislatureAwards.senado.winners, []);
  assert.deepEqual(embargoed.legislatureAwards.senado.runnersUp, []);
});

test('Critérios de desempate e exigência de cobertura plena (5/5 pilares)', () => {
  // Parlamentar com 4/5 pilares é inelegível para premiação mesmo com nota maior
  const parcial4de5 = makeParl({
    id: 'cam-parcial',
    nome: 'Parcial 4 de 5',
    casa: 'camara',
    availablePillarsCount: 4,
    pillars: {
      atuacao: 9.5,
      producao: 9.5,
      eficienciaGastos: 9.5,
      transparencia: 9.5,
      privilegios: null,
    },
    objectiveScore: 9.5,
    baseObjectiveScore: 9.5,
    yearlyScores: [
      {
        year: 2025,
        eligible: true,
        score: 9.5,
        pillars: {
          atuacao: 9.5,
          producao: 9.5,
          gastos: 9.5,
          transparencia: 9.5,
          mordomias: null,
        },
        coverageCount: 4,
        isPartial: true,
        isClosingYear: false,
      },
    ],
  });

  // Desempate por Transparência quando nota e rawScore empatam
  const empateA = makeParl({
    id: 'cam-a',
    nome: 'Candidata A',
    casa: 'camara',
    pillars: {
      atuacao: 8.0,
      producao: 8.0,
      eficienciaGastos: 8.0,
      transparencia: 8.5,
      privilegios: 6.0,
    },
    objectiveScore: 8.0,
    baseObjectiveScore: 8.0,
  });
  const empateB = makeParl({
    id: 'cam-b',
    nome: 'Candidata B',
    casa: 'camara',
    pillars: {
      atuacao: 8.0,
      producao: 8.0,
      eficienciaGastos: 8.0,
      transparencia: 7.5,
      privilegios: 10.0,
    },
    objectiveScore: 8.0,
    baseObjectiveScore: 8.0,
  });
  const empateAclone = makeParl({
    ...empateA,
    id: 'cam-a2',
    nome: 'Candidata A2',
  });

  const summary = computeAwardsSummary(
    [parcial4de5, empateA, empateB],
    { now: new Date('2027-01-25T15:00:00Z'), years: [2025] }
  );
  // parcial4de5 excluído; empateA vence empateB por maior Transparência (8.5 vs 7.5)
  assert.equal(summary.legislatureAwards.camara.winners.length, 1);
  assert.equal(summary.legislatureAwards.camara.winners[0].id, 'cam-a');

  // Empate absoluto declara ambos vencedores
  const tiedSummary = computeAwardsSummary([empateA, empateAclone], {
    now: new Date('2027-01-25T15:00:00Z'),
    years: [2025],
  });
  assert.equal(tiedSummary.legislatureAwards.camara.winners.length, 2);

  // Testa compareAwardCandidates diretamente (rawScore -> Transparência -> Atuação -> Gastos)
  assert.ok(
    compareAwardCandidates(
      {
        id: '1', nome: 'A', casa: 'camara', partido: 'X', uf: 'SP',
        score: 8.0, rawScore: 8.004,
        pillars: { atuacao: 8, producao: 8, gastos: 8, transparencia: 8, mordomias: 8 },
      },
      {
        id: '2', nome: 'B', casa: 'camara', partido: 'X', uf: 'SP',
        score: 8.0, rawScore: 7.996,
        pillars: { atuacao: 9, producao: 9, gastos: 9, transparencia: 9, mordomias: 9 },
      }
    ) < 0
  );
});

test('Notas anuais no Ranking Partidário e dos Estados + Premiações coletivas (Partido, Coligação e Estado)', () => {
  const pool: Parliamentarian[] = [];

  // 5 parlamentares do PT em RS: mandato 7.20, mas em 2024 tiveram 8.40
  for (let i = 1; i <= 5; i++) {
    pool.push(
      makeParl({
        id: `pt-rs-${i}`,
        nome: `Deputado PT ${i}`,
        casa: 'camara',
        partido: 'PT',
        uf: 'RS',
        objectiveScore: 7.2,
        baseObjectiveScore: 7.2,
        yearlyScores: [
          {
            year: 2024,
            eligible: true,
            score: 8.4,
            pillars: { atuacao: 8.4, producao: 8.4, gastos: 8.4, transparencia: 8.4, mordomias: 8.4 },
            coverageCount: 5,
            isPartial: false,
            isClosingYear: false,
          },
        ],
      })
    );
  }

  // 5 parlamentares do PL em SP: mandato 7.80, mas em 2024 tiveram 6.90
  for (let i = 1; i <= 5; i++) {
    pool.push(
      makeParl({
        id: `pl-sp-${i}`,
        nome: `Deputado PL ${i}`,
        casa: 'camara',
        partido: 'PL',
        uf: 'SP',
        objectiveScore: 7.8,
        baseObjectiveScore: 7.8,
        yearlyScores: [
          {
            year: 2024,
            eligible: true,
            score: 6.9,
            pillars: { atuacao: 6.9, producao: 6.9, gastos: 6.9, transparencia: 6.9, mordomias: 6.9 },
            coverageCount: 5,
            isPartial: false,
            isClosingYear: false,
          },
        ],
      })
    );
  }

  // Microbancada (2 parlamentares) com nota altíssima (9.50) -> NÃO deve vencer Melhor Partido (>= 5)
  for (let i = 1; i <= 2; i++) {
    pool.push(
      makeParl({
        id: `micro-${i}`,
        nome: `Micro ${i}`,
        casa: 'camara',
        partido: 'NOVO',
        uf: 'SC',
        objectiveScore: 9.5,
        baseObjectiveScore: 9.5,
        yearlyScores: [
          {
            year: 2024,
            eligible: true,
            score: 9.5,
            pillars: { atuacao: 9.5, producao: 9.5, gastos: 9.5, transparencia: 9.5, mordomias: 9.5 },
            coverageCount: 5,
            isPartial: false,
            isClosingYear: false,
          },
        ],
      })
    );
  }

  // Verifica buildPartyRankings / buildCoalitionRankings / buildStateRankings em 2024 vs mandato
  const partiesMandato = buildPartyRankings(pool, 'todas', false, 'mandato');
  const parties2024 = buildPartyRankings(pool, 'todas', false, 2024);
  assert.equal(partiesMandato.find((r) => r.nome === 'PT')?.mediaObjetiva, 7.2);
  assert.equal(parties2024.find((r) => r.nome === 'PT')?.mediaObjetiva, 8.4);

  const coalitions2024 = buildCoalitionRankings(pool, 'todas', false, 2024);
  assert.equal(
    coalitions2024.find((r) => r.id === 'federacao-brasil-esperanca')?.mediaObjetiva,
    8.4
  );

  const states2024 = buildStateRankings(pool, 'todas', 'todas', false, 'TODOS', 2024);
  assert.equal(states2024.find((r) => r.uf === 'RS')?.mediaObjetiva, 8.4);
  assert.equal(states2024.find((r) => r.uf === 'SP')?.mediaObjetiva, 6.9);

  // Premiações liberadas (após 22/01/2027)
  const summary = computeAwardsSummary(pool, {
    now: new Date('2027-01-25T15:00:00Z'),
    years: [2024],
  });

  // Legislatura: PL (7.80, >= 5) vence PT (7.20); NOVO (2 eleg.) fica de fora do corte >= 5
  assert.equal(summary.legislatureCollective.partido.winners[0]?.id, 'PL');
  // Em 2024: PT (8.40) vence PL (6.90)
  assert.equal(summary.annualAwardsByYear[2024].collective.partido.winners[0]?.id, 'PT');
  // Coligação em 2024: FE Brasil (PT) vence Bloco PL · NOVO
  assert.equal(
    summary.annualAwardsByYear[2024].collective.coligacao.winners[0]?.id,
    'federacao-brasil-esperanca'
  );
  // Estado em 2024: SC (9.50) lidera entre as UFs
  assert.equal(summary.annualAwardsByYear[2024].collective.estado.winners[0]?.id, 'SC');

  // Antes da liberação da legislatura, categorias coletivas também não vazam vencedores
  const embargoed = computeAwardsSummary(pool, {
    now: new Date('2026-12-30T15:00:00Z'),
    years: [2024],
  });
  assert.equal(embargoed.legislatureCollective.partido.released, false);
  assert.deepEqual(embargoed.legislatureCollective.partido.winners, []);
  assert.equal(embargoed.legislatureCollective.coligacao.released, false);
  assert.equal(embargoed.legislatureCollective.estado.released, false);

  // Desempate coletivo: média -> mediana -> bancada elegível
  assert.ok(
    compareCollectiveCandidates(
      {
        id: 'A', nome: 'A', score: 7.5, median: 7.6, eligibleCount: 10,
        camaraCount: 10, senadoCount: 0, condenadosCount: 0, href: '/partidos',
      },
      {
        id: 'B', nome: 'B', score: 7.5, median: 7.4, eligibleCount: 20,
        camaraCount: 20, senadoCount: 0, condenadosCount: 0, href: '/partidos',
      }
    ) < 0
  );

  // Ranking de Premiados por Categoria contabiliza apenas edições já liberadas
  assert.equal(summary.leaderboards.partido.publishedEditionsCount, 2); // 2024 + 57.ª Leg.
  assert.equal(summary.leaderboards.partido.entries.length, 2); // PT (2024) e PL (57.ª Leg.)
  assert.equal(summary.leaderboards.estado.entries[0]?.id, 'SC');
  assert.equal(summary.leaderboards.estado.entries[0]?.titlesCount, 2); // 2024 + 57.ª Leg.

  // Sob embargo (30/12/2026), legislatura não entra no ranking de premiados
  assert.equal(embargoed.leaderboards.partido.publishedEditionsCount, 1); // apenas 2024
  assert.equal(embargoed.leaderboards.partido.entries[0]?.id, 'PT');
  assert.equal(embargoed.leaderboards.partido.entries[0]?.titlesCount, 1);
});
