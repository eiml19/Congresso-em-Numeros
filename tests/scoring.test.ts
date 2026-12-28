import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IDEOLOGY_PRESETS,
  PILLAR_WEIGHTS,
  calculateBaseObjectiveScore,
  calculateDistributionStats,
  calculateIdeologicalMatch,
  calculateObjectiveScore,
  computeEffectivePillarWeights,
  computeIndividualIdeologyFromVotes,
  computeUnifiedParliamentarianScores,
  getAwardTier,
  getExclusionBadgeLabel,
  getMandateTransitionLabel,
} from '../src/lib/scoring';
import { KEY_BILLS, getPartyBaselineIdeology } from '../src/data/mockData';
import {
  isValidParliamentarianId,
  serializeJsonLd,
} from '../src/lib/siteConfig';

test('Nota Objetiva calcula média ponderada exata com todos os pilares disponíveis', () => {
  const pillars = {
    atuacao: 8,
    producao: 6,
    eficienciaGastos: 10,
    transparencia: 8,
    privilegios: 10,
  };
  // 0.25*8 + 0.25*6 + 0.25*10 + 0.20*8 + 0.05*10 = 2.0 + 1.5 + 2.5 + 1.6 + 0.5 = 8.10
  assert.equal(calculateBaseObjectiveScore(pillars), 8.1);
  assert.equal(calculateObjectiveScore(pillars, 1.0), 8.1);
  assert.equal(calculateObjectiveScore(pillars, 0.75), 6.07);
  assert.equal(calculateObjectiveScore(pillars, 0.5), 4.05);

  const sumWeights = Object.values(PILLAR_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumWeights - 1) < 1e-9);
  assert.equal(PILLAR_WEIGHTS.transparencia, 0.2);
  assert.equal(PILLAR_WEIGHTS.privilegios, 0.05);
});

test('Uso de Mordomias e Excessos não penaliza moradia nem segurança e pune fretamento/locação excessiva', () => {
  const cleanExcess = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    auxilioMoradia: true,
    camaraHousingAvailable: true,
    segurancaPrivadaValor: 45000,
    aeronavesEmbarcacoesValor: 0,
    locacaoVeiculosValor: 40000,
    gastoAnual: 400000,
    medianaEstado: 420000,
    percentualAltoRisco: 10,
    divulgacaoPct: 10,
  });
  assert.equal(cleanExcess.pillars.privilegios, 10);
  const moradiaItem = cleanExcess.pillarBreakdowns.privilegios.find((i) =>
    i.label.toLowerCase().includes('auxílio-moradia')
  );
  const segItem = cleanExcess.pillarBreakdowns.privilegios.find((i) =>
    i.label.toLowerCase().includes('segurança privada')
  );
  assert.equal(moradiaItem, undefined);
  assert.equal(segItem, undefined);

  const withJet = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    aeronavesEmbarcacoesValor: 60000,
    locacaoVeiculosValor: 0,
    gastoAnual: 400000,
    medianaEstado: 420000,
    percentualAltoRisco: 15,
    divulgacaoPct: 10,
  });
  assert.ok(
    (withJet.pillars.privilegios ?? 10) <= 6.0 &&
      (withJet.pillars.privilegios ?? 0) >= 4.0,
    `Esperada penalidade severa (-4 a -6) para fretamento aéreo, obtido ${withJet.pillars.privilegios}`
  );

  const withHeavyRental = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    aeronavesEmbarcacoesValor: 0,
    locacaoVeiculosValor: 160000,
    gastoAnual: 400000,
    medianaEstado: 420000,
    percentualAltoRisco: 40,
    divulgacaoPct: 10,
  });
  assert.ok(
    (withHeavyRental.pillars.privilegios ?? 10) < 10 &&
      (withHeavyRental.pillars.privilegios ?? 0) >= 7.5,
    `Esperada penalidade moderada (até -2,5) para locação excessiva, obtido ${withHeavyRental.pillars.privilegios}`
  );
});

test('Pilar indisponível redistribui pesos proporcionalmente somando 100%', () => {
  const pillars = {
    atuacao: 8,
    producao: 8,
    eficienciaGastos: 8,
    transparencia: null,
    privilegios: null,
  };
  const weights = computeEffectivePillarWeights(pillars, {
    atuacao: 'available',
    producao: 'available',
    eficienciaGastos: 'available',
    transparencia: 'unavailable',
    privilegios: 'unavailable',
  });

  assert.equal(weights.transparencia, 0);
  assert.equal(weights.privilegios, 0);
  const sum =
    weights.atuacao +
    weights.producao +
    weights.eficienciaGastos +
    weights.transparencia +
    weights.privilegios;
  assert.ok(Math.abs(sum - 1) < 1e-6, `Soma dos pesos ativos deve ser 1, obtido ${sum}`);
  assert.equal(calculateBaseObjectiveScore(pillars), 8);
});

test('Match ideológico retorna 100% para perfis idênticos e respeita intervalo [0, 100]', () => {
  assert.equal(
    calculateIdeologicalMatch(IDEOLOGY_PRESETS.centro, IDEOLOGY_PRESETS.centro),
    100
  );
  const extremeDiff = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS['esquerda-radical'],
    IDEOLOGY_PRESETS['direita-radical']
  );
  assert.ok(extremeDiff >= 0 && extremeDiff <= 100);
  assert.ok(extremeDiff < 25, `Esperado match muito baixo entre extremos, obtido ${extremeDiff}`);
});

test('Estatísticas de distribuição calculam média, mediana e quartis corretamente', () => {
  const stats = calculateDistributionStats([2, 4, 6, 8, 10]);
  assert.equal(stats.count, 5);
  assert.equal(stats.media, 6);
  assert.equal(stats.mediana, 6);
  assert.equal(stats.acimaDe8Count, 2);
});

test('Validador de ID de parlamentar aceita IDs válidos e bloqueia payloads maliciosos', () => {
  assert.equal(isValidParliamentarianId('senado-5672'), true);
  assert.equal(isValidParliamentarianId('erika-hilton'), true);
  assert.equal(isValidParliamentarianId('camara-204554'), true);

  assert.equal(isValidParliamentarianId(''), false);
  assert.equal(isValidParliamentarianId('../etc/passwd'), false);
  assert.equal(isValidParliamentarianId('senado-5672?foo=bar'), false);
  assert.equal(isValidParliamentarianId('<script>alert(1)</script>'), false);
  assert.equal(isValidParliamentarianId('a'.repeat(100)), false);
});

test('serializeJsonLd escapa < para impedir quebra de tag script', () => {
  const out = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.equal(out.includes('</script>'), false);
  assert.equal(out.includes('\\u003c/script>'), true);
});

test('Selos Ouro, Prata e Bronze seguem faixas exatas e exigem ficha limpa', () => {
  assert.equal(getAwardTier(8.0, false, 1.0), 'ouro');
  assert.equal(getAwardTier(8.75, false, 1.0), 'ouro');
  assert.equal(getAwardTier(7.99, false, 1.0), 'prata');
  assert.equal(getAwardTier(7.5, false, 1.0), 'prata');
  assert.equal(getAwardTier(7.49, false, 1.0), 'bronze');
  assert.equal(getAwardTier(7.0, false, 1.0), 'bronze');
  assert.equal(getAwardTier(6.99, false, 1.0), null);
  // Condenados ou fora do ranking não recebem selo
  assert.equal(getAwardTier(8.5, true, 1.0), null);
  assert.equal(getAwardTier(8.5, false, 0.75), null);
  assert.equal(getAwardTier(8.5, false, 0.5), null);
});

test('Transição 2027 retorna rótulos corretos para reeleitos, mudança de casa, novos e mandatos encerrados', () => {
  assert.equal(
    getExclusionBadgeLabel('MANDATO_ENCERRADO'),
    'Fora do Ranking — Mandato encerrado (57.ª Leg.)'
  );
  assert.equal(getMandateTransitionLabel('REELEITO'), 'Reeleito (58.ª Leg.)');
  assert.equal(
    getMandateTransitionLabel('ELEITO_SENADOR'),
    'Eleito Senador (2027–2035)'
  );
  assert.equal(
    getMandateTransitionLabel('ELEITO_DEPUTADO'),
    'Eleito Deputado (2027–2031)'
  );
  assert.equal(
    getMandateTransitionLabel('NOVO_MANDATO'),
    'Novo mandato (58.ª Leg.)'
  );
  assert.equal(
    getMandateTransitionLabel('MANDATO_EM_CURSO'),
    'Mandato até 2031'
  );
  assert.equal(
    getMandateTransitionLabel('NAO_CONTINUA'),
    'Encerra mandato em 2027'
  );
  assert.equal(getMandateTransitionLabel(null), null);
});

test('Match híbrido diferencia parlamentares do mesmo partido conforme votos reais nos Projetos-Chave', () => {
  const plBase = getPartyBaselineIdeology('PL');
  const votesAligned = [
    { billId: 'pl-4173-2023', voto: 'NAO' as const },
    { billId: 'pec-45-2019', voto: 'NAO' as const },
    { billId: 'pl-490-2007', voto: 'SIM' as const },
    { billId: 'pl-2159-2021', voto: 'SIM' as const },
  ];
  const votesDissident = [
    { billId: 'pl-4173-2023', voto: 'SIM' as const },
    { billId: 'pec-45-2019', voto: 'SIM' as const },
    { billId: 'pl-490-2007', voto: 'NAO' as const },
    { billId: 'pl-2159-2021', voto: 'NAO' as const },
  ];

  const ideoA = computeIndividualIdeologyFromVotes(plBase, votesAligned, KEY_BILLS);
  const ideoB = computeIndividualIdeologyFromVotes(plBase, votesDissident, KEY_BILLS);

  assert.notEqual(ideoA.tributacao, ideoB.tributacao);
  assert.notEqual(ideoA.meioAmbiente, ideoB.meioAmbiente);

  const matchA = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS.direita,
    ideoA,
    votesAligned,
    KEY_BILLS
  );
  const matchB = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS.direita,
    ideoB,
    votesDissident,
    KEY_BILLS
  );
  assert.ok(
    matchA > matchB + 25,
    `Esperado match muito maior para alinhado (${matchA}%) vs dissidente (${matchB}%)`
  );

  // Posição explícita do leitor nos Projetos-Chave tem precedência sobre o eixo neutro (Centro)
  const matchCentroSemPosicao = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS.centro,
    ideoA,
    votesAligned,
    KEY_BILLS
  );
  const matchCentroConcordando = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS.centro,
    ideoA,
    votesAligned,
    KEY_BILLS,
    {
      'pl-4173-2023': 'NAO',
      'pec-45-2019': 'NAO',
      'pl-490-2007': 'SIM',
      'pl-2159-2021': 'SIM',
    }
  );
  const matchCentroDiscordando = calculateIdeologicalMatch(
    IDEOLOGY_PRESETS.centro,
    ideoA,
    votesAligned,
    KEY_BILLS,
    {
      'pl-4173-2023': 'SIM',
      'pec-45-2019': 'SIM',
      'pl-490-2007': 'NAO',
      'pl-2159-2021': 'NAO',
    }
  );
  assert.ok(
    matchCentroConcordando > matchCentroSemPosicao &&
      matchCentroSemPosicao > matchCentroDiscordando,
    `Esperado concordando (${matchCentroConcordando}%) > neutro (${matchCentroSemPosicao}%) > discordando (${matchCentroDiscordando}%)`
  );
});
