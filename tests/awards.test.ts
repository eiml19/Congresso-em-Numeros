import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareAwardCandidates,
  computeAwardsSummary,
  getAnnualReleaseDateIso,
  getLegislatureReleaseDateIso,
  getParliamentarianPublishedAwards,
  getReleaseStatus,
} from '../src/lib/awards';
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
    pillarDetails: {} as Parliamentarian['pillarDetails'],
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
