import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IDEOLOGY_PRESETS,
  PILLAR_WEIGHTS,
  calculateBaseObjectiveScore,
  calculateDistributionStats,
  calculateIdeologicalMatch,
  calculateIdeologicalMatchBreakdown,
  calculateObjectiveScore,
  computeAnnualParliamentarianScore,
  computeCatalogSummary,
  computeEffectivePillarWeights,
  computeIndividualIdeologyFromVotes,
  computeUnifiedParliamentarianScores,
  evaluateVoteAlignment,
  formatUpdatedAtPtBr,
  getAwardTier,
  getExclusionBadgeLabel,
  getMandateTransitionLabel,
  getVoteLabel,
} from '../src/lib/scoring';
import { KEY_BILLS, getPartyBaselineIdeology } from '../src/data/mockData';
import { findIntegrityRecord } from '../src/data/integrityRecords';
import { findOngoingProceedings } from '../src/data/ongoingProceedings';
import { resolveActiveLegislatureState } from '../src/lib/legislature';
import {
  buildParliamentariansCsv,
  buildParliamentariansExportJson,
} from '../src/lib/exportData';
import {
  DATA_CORRECTIONS_LOG,
  METHODOLOGY_HISTORY,
  METHODOLOGY_VERSION,
} from '../src/data/methodologyChangelog';
import {
  buildOfficialParliamentarianLinks,
  getPillarSourceLink,
} from '../src/lib/officialLinks';
import { filterParliamentarians } from '../src/services/parliamentApi';
import {
  buildBillOfficialUrls,
  buildBillRollCallSummaries,
} from '../src/lib/votesAnalytics';
import { buildSpendingOverview } from '../src/lib/spendingAnalytics';
import { validateSnapshotPayload } from '../src/lib/snapshotValidator';
import {
  createEmptyAlignmentCounts,
  evaluateVoteAgainstOrientation,
  finalizeAlignmentMetric,
  normalizeBancadaKey,
  normalizeOrientation,
  resolvePartyFormalOrientation,
} from '../src/lib/voteAlignment';
import brazilMap from '@svg-maps/brazil';
import { BRAZIL_STATES, buildStateRankings } from '../src/lib/stateRankings';
import { stripCguLdoSuffix } from '../src/lib/normalizeName';
import {
  buildReportIssueUrl,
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
  // Metodologia v2.0 (Opção A): Nota de Desempenho técnica NÃO é multiplicada por integrityFactor
  assert.equal(calculateBaseObjectiveScore(pillars), 8.1);
  assert.equal(calculateObjectiveScore(pillars, 1.0), 8.1);
  assert.equal(calculateObjectiveScore(pillars, 0.75), 8.1);
  assert.equal(calculateObjectiveScore(pillars, 0.5), 8.1);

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

test('Selos Diamante, Ouro, Prata e Bronze seguem faixas exatas e exigem integridade sem condenação', () => {
  assert.equal(getAwardTier(8.5, false, 1.0), 'diamante');
  assert.equal(getAwardTier(8.75, false, 1.0), 'diamante');
  assert.equal(getAwardTier(8.49, false, 1.0), 'ouro');
  assert.equal(getAwardTier(8.0, false, 1.0), 'ouro');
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
    matchA >= matchB + 20,
    `Esperado match significativamente maior para alinhado (${matchA}%) vs dissidente (${matchB}%)`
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

test('Regra de transição de 90 dias resolve legislatura ativa e banner corretamente', () => {
  const before = resolveActiveLegislatureState('2026-12-28');
  assert.equal(before.activeLegislature, 57);
  assert.equal(before.backgroundSyncLegislature, 57);
  assert.equal(before.isInGracePeriod, false);
  assert.equal(before.shouldPromoteNewLegislature, false);
  assert.equal(before.bannerMessage, null);

  for (const d of ['2027-02-01', '2027-03-15', '2027-05-01']) {
    const during = resolveActiveLegislatureState(d);
    assert.equal(during.activeLegislature, 57, `Falha em ${d}`);
    assert.equal(during.backgroundSyncLegislature, 58, `Falha em ${d}`);
    assert.equal(during.isInGracePeriod, true, `Falha em ${d}`);
    assert.equal(during.shouldPromoteNewLegislature, false, `Falha em ${d}`);
    assert.equal(during.gracePeriodEndPtBr, '02/05/2027');
    assert.ok(
      during.bannerMessage?.includes('58ª Legislatura') &&
        during.bannerMessage?.includes('90 dias') &&
        during.bannerMessage?.includes('57ª Legislatura') &&
        during.bannerMessage?.includes('02/05/2027'),
      `Banner inesperado em ${d}: ${during.bannerMessage}`
    );
  }

  for (const d of ['2027-05-02', '2027-05-05']) {
    const after = resolveActiveLegislatureState(d);
    assert.equal(after.activeLegislature, 58, `Falha em ${d}`);
    assert.equal(after.backgroundSyncLegislature, 58, `Falha em ${d}`);
    assert.equal(after.isInGracePeriod, false, `Falha em ${d}`);
    assert.equal(after.shouldPromoteNewLegislature, true, `Falha em ${d}`);
    assert.equal(after.bannerMessage, null);
  }
});

test('findIntegrityRecord localiza novos eleitos 2027 por nome civil e UF', () => {
  const jpc = findIntegrityRecord(
    'camara',
    undefined,
    'JOAO PAULO CUNHA',
    'Joao Paulo Cunha',
    'SP'
  );
  assert.ok(jpc, 'João Paulo Cunha deveria ter registro de integridade');
  assert.equal(jpc.factor, 0.5);

  const agnelo = findIntegrityRecord(
    'camara',
    undefined,
    'AGNELO SANTOS QUEIROZ FILHO',
    'Agnelo Queiroz',
    'DF'
  );
  assert.ok(agnelo, 'Agnelo Queiroz deveria ter registro de integridade');
  assert.equal(agnelo.factor, 0.5);

  // Mesmo quando receber officialId em 2027, o multiplicador permanece
  const jpc2027 = findIntegrityRecord(
    'camara',
    999999,
    'JOAO PAULO CUNHA',
    'João Paulo Cunha',
    'SP'
  );
  assert.equal(jpc2027?.factor, 0.5);
});

test('Normalização multi-ano (2023–2026) evita viés contra suplentes e exclui < 3 meses', () => {
  const full = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 1460,
    activeMonths: 48,
    periodYears: 4,
    periodLabel: '2023–2026',
    eventos2025: 880, // 220/ano
    votacoes2025: 1200, // 300/ano
    proposicoes2025: 160, // 40/ano
    gastoAnual: 400000,
    medianaEstado: 420000,
    percentualAltoRisco: 12,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    camaraHousingAvailable: true,
    camaraGabineteAberto: true,
    docComprovacaoPct: 98,
    topSupplierPct: 15,
  });

  const alternate = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 548,
    activeMonths: 18, // 1.5 ano com mesma taxa anual
    periodYears: 4,
    periodLabel: '2023–2026',
    eventos2025: 330, // 220/ano
    votacoes2025: 450, // 300/ano
    proposicoes2025: 60, // 40/ano
    gastoAnual: 400000,
    medianaEstado: 420000,
    percentualAltoRisco: 12,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    camaraHousingAvailable: true,
    camaraGabineteAberto: true,
    docComprovacaoPct: 98,
    topSupplierPct: 15,
  });

  assert.equal(full.excludedFromRanking, false);
  assert.equal(alternate.excludedFromRanking, false);
  assert.ok(
    Math.abs(full.objectiveScore - alternate.objectiveScore) < 0.05,
    `Esperada nota equivalente entre titular (${full.objectiveScore}) e suplente (${alternate.objectiveScore})`
  );

  const tooShort = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 60,
    activeMonths: 2,
    periodYears: 4,
    periodLabel: '2023–2026',
    gastoAnual: 0,
    medianaEstado: 420000,
    percentualAltoRisco: 0,
    divulgacaoPct: 0,
  });
  assert.equal(tooShort.excludedFromRanking, true);
  assert.equal(tooShort.exclusionReason, 'PERIODO_INSUFICIENTE');

  assert.equal(
    stripCguLdoSuffix(
      'RAFAEL BENTO - EX-PARLAMENTAR LEBRAO NOS TERMOS ART 78 LDO 2024'
    ),
    'rafael bento'
  );
});

test('Processos em andamento são apenas informativos e têm impacto estritamente 0,00 na nota', () => {
  const ricardoProcs = findOngoingProceedings(
    'camara',
    undefined,
    'RICARDO ARRUDA NUNES',
    'Ricardo Arruda',
    'PR'
  );
  assert.equal(ricardoProcs.length, 1);
  assert.ok(ricardoProcs[0].title.length > 0);
  assert.ok(ricardoProcs[0].courtOrBody.includes('TJPR'));
  assert.ok(ricardoProcs[0].caseNumber.length > 0);
  assert.ok(ricardoProcs[0].status.toLowerCase().includes('sem condenação'));
  assert.ok(ricardoProcs[0].sourceUrl.startsWith('https://'));
  assert.match(ricardoProcs[0].verifiedAt, /^\d{4}-\d{2}-\d{2}$/);

  // Ação penal derivada da Operação Nexum (Jair Renan Bolsonaro) foi trancada pelo STJ em fev/2026
  const jairRenanProcs = findOngoingProceedings(
    'camara',
    undefined,
    'JAIR RENAN VALLE BOLSONARO',
    'Jair Bolsonaro',
    'SC'
  );
  assert.deepEqual(jairRenanProcs, []);

  // Parlamentar sem processos em andamento retorna lista vazia
  const emptyProcs = findOngoingProceedings(
    'camara',
    999999,
    'PESSOA SEM REGISTRO',
    'Sem Registro',
    'SP'
  );
  assert.deepEqual(emptyProcs, []);

  // Impacto estritamente 0,00 na nota (não reduz integrityFactor)
  const integrityRicardo = findIntegrityRecord(
    'camara',
    undefined,
    'RICARDO ARRUDA NUNES',
    'Ricardo Arruda',
    'PR'
  );
  assert.equal(integrityRicardo, undefined);

  // Casos STF verificados de parlamentares ativos (57.ª Legislatura)
  const activeJudicialCases: Array<{
    casa: 'camara' | 'senado';
    officialId: number;
    nomeCivil?: string;
    nome: string;
    uf: string;
    expectedCase: string;
  }> = [
    {
      casa: 'senado',
      officialId: 6331,
      nomeCivil: 'SERGIO FERNANDO MORO',
      nome: 'Sergio Moro',
      uf: 'PR',
      expectedCase: 'AP 2842',
    },
    {
      casa: 'camara',
      officialId: 220526,
      nome: 'Gilvan da Federal',
      uf: 'ES',
      expectedCase: 'Inq 4999',
    },
    {
      casa: 'camara',
      officialId: 220568,
      nome: 'Gustavo Gayer',
      uf: 'GO',
      expectedCase: 'Inq 4974',
    },
    {
      casa: 'camara',
      officialId: 204515,
      nome: 'André Janones',
      uf: 'MG',
      expectedCase: 'Pet 11204',
    },
  ];

  for (const c of activeJudicialCases) {
    const procs = findOngoingProceedings(
      c.casa,
      c.officialId,
      c.nomeCivil,
      c.nome,
      c.uf
    );
    assert.ok(procs.length >= 1, `${c.nome} deveria ter processo judicial`);
    assert.ok(
      procs.some((p) => p.caseNumber.includes(c.expectedCase)),
      `${c.nome} deveria conter ${c.expectedCase}`
    );
    assert.equal(
      findIntegrityRecord(c.casa, c.officialId, c.nomeCivil, c.nome, c.uf),
      undefined,
      `${c.nome} não deve ter condenação em integrityRecords`
    );
  }

  // Datas e descrições auditadas em integrityRecords
  const rafael = findIntegrityRecord('camara', 220626, undefined, 'Rafael Simões', 'MG');
  assert.ok(rafael);
  assert.equal(rafael.dataReferencia, 'Set/2025');
  assert.equal(rafael.factor, 0.75);

  const lindbergh = findIntegrityRecord('camara', 74858, undefined, 'Lindbergh Farias', 'RJ');
  assert.ok(lindbergh);
  assert.equal(lindbergh.dataReferencia, 'Dez/2023');
  assert.equal(lindbergh.factor, 0.75);
});

test('Exportação CSV gera UTF-8 BOM e todas as colunas obrigatórias', () => {
  const sample = {
    id: 'camara-1',
    nome: 'Fulano, Jr.',
    casa: 'camara' as const,
    cargo: 'Deputado Federal',
    partido: 'PT',
    uf: 'SP',
    mandatos: 1,
    comissaoPrincipal: 'CCJ',
    biografiaCurta: '',
    dataSource: 'official-live' as const,
    integrityFactor: 1.0 as const,
    integritySummary: '',
    legislatura: 57,
    pillars: {
      atuacao: 8.1,
      producao: 7.5,
      eficienciaGastos: 9.0,
      transparencia: 8.0,
      privilegios: 10.0,
    },
    pillarDetails: {} as never,
    ideology: IDEOLOGY_PRESETS.centro,
    votes: [],
    baseObjectiveScore: 8.25,
    objectiveScore: 8.25,
    canHighlight: true,
  };
  const csv = buildParliamentariansCsv([sample]);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV deve iniciar com UTF-8 BOM');
  const lines = csv.slice(1).split('\r\n');
  assert.equal(
    lines[0],
    'nome,casa,partido,uf,recorte,nota_objetiva,selo,integridade,presenca,producao,gastos,transparencia,mordomias,legislatura,fidelidade_partido_pct,fidelidade_partido_votacoes,alinhamento_governo_pct,alinhamento_governo_votacoes,nota_2023,nota_2024,nota_2025,nota_2026'
  );
  assert.ok(lines[1].startsWith('"Fulano, Jr.",Câmara dos Deputados,PT,SP,Mandato 2023–2026,8.25,Selo Ouro,'));
  assert.ok(lines[1].endsWith(',57,,,,,,,,'));
});

test('Regra híbrida (B + A) exclui < 4/5 pilares e marca 4/5 como parcial', () => {
  const partial4 = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    missingMandatoryPillars: ['producao'],
    gastoAnual: 300000,
    medianaEstado: 350000,
    percentualAltoRisco: 10,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    camaraGabineteAberto: true,
    docComprovacaoPct: 98,
    topSupplierPct: 15,
  });
  assert.equal(partial4.availablePillarsCount, 4);
  assert.equal(partial4.pillarCoveragePct, 80);
  assert.equal(partial4.excludedFromRanking, false);
  assert.equal(partial4.isPartialData, true);
  assert.ok(partial4.partialReason?.includes('4/5 pilares'));

  const insufficient3 = computeUnifiedParliamentarianScores({
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    missingMandatoryPillars: ['atuacao', 'producao'],
    gastoAnual: 300000,
    medianaEstado: 350000,
    percentualAltoRisco: 10,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    camaraGabineteAberto: true,
    docComprovacaoPct: 98,
    topSupplierPct: 15,
  });
  assert.equal(insufficient3.availablePillarsCount, 3);
  assert.equal(insufficient3.pillarCoveragePct, 60);
  assert.equal(insufficient3.excludedFromRanking, true);
  assert.equal(insufficient3.exclusionReason, 'COBERTURA_INSUFICIENTE');
  assert.ok(
    getExclusionBadgeLabel('COBERTURA_INSUFICIENTE')?.includes('Cobertura insuficiente')
  );
});

test('Match v2.0 não dá crédito 0,5 para abstenção, separa obstrução e reporta cobertura', () => {
  assert.equal(getVoteLabel('OBSTRUCAO'), 'Obstrução');
  const bill = KEY_BILLS[0];
  assert.equal(
    evaluateVoteAlignment(IDEOLOGY_PRESETS.direita, bill, 'OBSTRUCAO'),
    'neutro'
  );
  assert.equal(
    evaluateVoteAlignment(IDEOLOGY_PRESETS.direita, bill, 'ABSTENCAO'),
    'neutro'
  );

  const zeroVotes = calculateIdeologicalMatchBreakdown(
    IDEOLOGY_PRESETS.direita,
    IDEOLOGY_PRESETS.direita,
    [],
    KEY_BILLS
  );
  assert.equal(zeroVotes.totalVotesCast, 0);
  assert.equal(zeroVotes.coverageLevel, 'sem-votos');

  const onlyAbstAndObstr = calculateIdeologicalMatchBreakdown(
    IDEOLOGY_PRESETS.direita,
    IDEOLOGY_PRESETS.centro,
    [
      { billId: 'pl-4173-2023', voto: 'ABSTENCAO' },
      { billId: 'pec-45-2019', voto: 'OBSTRUCAO' },
    ],
    KEY_BILLS
  );
  assert.equal(onlyAbstAndObstr.evaluableBills, 0);
  assert.equal(onlyAbstAndObstr.abstencoesCount, 1);
  assert.equal(onlyAbstAndObstr.obstrucoesCount, 1);
  assert.equal(onlyAbstAndObstr.votesMatchPct, null);
  assert.equal(onlyAbstAndObstr.coverageLevel, 'sem-votos');

  // Nova fórmula proporcional por Casa: w = 0.50 * (validVotes / eligibleBillsCount)
  const camaraEligible = KEY_BILLS.filter((b) => Boolean(b.camaraVotacaoId));
  const senadoEligible = KEY_BILLS.filter(
    (b) => b.senadoVotacaoCodigo !== undefined
  );
  assert.ok(camaraEligible.length > 4);
  assert.ok(senadoEligible.length >= 4);

  // Com 4 votos na Câmara (onde há mais de 4 projetos elegíveis), w deve ser estritamente < 0.50
  const fourCamaraVotes = camaraEligible.slice(0, 4).map((b) => ({
    billId: b.id,
    voto: 'SIM' as const,
  }));
  const cam4 = calculateIdeologicalMatchBreakdown(
    IDEOLOGY_PRESETS.direita,
    IDEOLOGY_PRESETS.direita,
    fourCamaraVotes,
    KEY_BILLS,
    undefined,
    'camara'
  );
  assert.equal(cam4.eligibleBillsCount, camaraEligible.length);
  assert.ok(
    Math.abs(cam4.voteWeight - 0.5 * (4 / camaraEligible.length)) < 1e-6,
    `Esperado w proporcional (${0.5 * (4 / camaraEligible.length)}), obtido ${cam4.voteWeight}`
  );
  assert.ok(cam4.voteWeight < 0.5);

  // Com 100% dos projetos elegíveis da Casa votados, w atinge exatamente o teto 0.50
  const allSenadoVotes = senadoEligible.map((b) => ({
    billId: b.id,
    voto: 'SIM' as const,
  }));
  const senFull = calculateIdeologicalMatchBreakdown(
    IDEOLOGY_PRESETS.direita,
    IDEOLOGY_PRESETS.direita,
    allSenadoVotes,
    KEY_BILLS,
    undefined,
    'senado'
  );
  assert.equal(senFull.eligibleBillsCount, senadoEligible.length);
  assert.equal(senFull.voteWeight, 0.5);

  // Quando eligibleBillsCount === 0, w = 0 sem erro de divisão por zero
  const emptyBills = calculateIdeologicalMatchBreakdown(
    IDEOLOGY_PRESETS.direita,
    IDEOLOGY_PRESETS.direita,
    fourCamaraVotes,
    [],
    undefined,
    'camara'
  );
  assert.equal(emptyBills.eligibleBillsCount, 0);
  assert.equal(emptyBills.voteWeight, 0);
});

test('computeCatalogSummary padroniza cadastrados, ativos, elegíveis, novos 2027 e cobertura', () => {
  const sample = [
    {
      id: 'dep-1',
      casa: 'camara',
      excludedFromRanking: false,
      availablePillarsCount: 5,
    },
    {
      id: 'dep-2',
      casa: 'camara',
      excludedFromRanking: false,
      availablePillarsCount: 4,
    },
    {
      id: 'sen-1',
      casa: 'senado',
      excludedFromRanking: true,
      exclusionReason: 'COBERTURA_INSUFICIENTE',
      availablePillarsCount: 3,
    },
    {
      id: 'tse2026-cam-99',
      casa: 'camara',
      excludedFromRanking: true,
      exclusionReason: 'PERIODO_INSUFICIENTE',
      availablePillarsCount: 0,
    },
  ] as Parameters<typeof computeCatalogSummary>[0];

  const summary = computeCatalogSummary(sample);
  assert.equal(summary.totalRegistered, 4);
  assert.equal(summary.activeInLegislature, 3);
  assert.equal(summary.activeCamara, 2);
  assert.equal(summary.activeSenado, 1);
  assert.equal(summary.eligibleForRanking, 2);
  assert.equal(summary.excludedActive, 1);
  assert.equal(summary.incomingNextLeg, 1);
  assert.equal(summary.fullCoverageCount, 1);
  assert.equal(summary.partialCoverageCount, 1);
  assert.equal(summary.insufficientCoverageCount, 1);
});

test('buildOfficialParliamentarianLinks e getPillarSourceLink geram URLs oficiais e fallbacks', () => {
  const camara = buildOfficialParliamentarianLinks('camara', 204554);
  assert.equal(camara.profile.url, 'https://www.camara.leg.br/deputados/204554');
  assert.equal(
    camara.producao.url,
    'https://www.camara.leg.br/deputados/204554/projetos-e-proposicoes'
  );
  assert.equal(
    camara.eficienciaGastos.url,
    'https://dadosabertos.camara.leg.br/api/v2/deputados/204554/despesas'
  );
  assert.equal(
    getPillarSourceLink('camara', 'transparencia', 204554).url,
    'https://portaldatransparencia.gov.br/emendas'
  );

  const senado = buildOfficialParliamentarianLinks('senado', 5982);
  assert.equal(
    senado.profile.url,
    'https://www25.senado.leg.br/web/senadores/senador/-/perfil/5982'
  );
  assert.equal(
    senado.eficienciaGastos.url,
    'https://www6g.senado.leg.br/transparencia/sen/5982/'
  );

  const fallbackCam = buildOfficialParliamentarianLinks('camara');
  assert.equal(fallbackCam.profile.url, 'https://dadosabertos.camara.leg.br');
  const fallbackSen = buildOfficialParliamentarianLinks('senado');
  assert.equal(
    fallbackSen.eficienciaGastos.url,
    'https://www6g.senado.leg.br/transparencia/sen/'
  );
});

test('buildReportIssueUrl pré-preenche título, página e aviso de verificação manual', () => {
  const url = buildReportIssueUrl({
    parliamentarianName: 'Parlamentar Teste',
    parliamentarianId: 'parlamentar-teste',
    pagePath: '/parlamentar/parlamentar-teste',
    topic: 'Despesas CEAP',
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://github.com');
  assert.ok(parsed.searchParams.get('title')?.includes('Parlamentar Teste'));
  const body = parsed.searchParams.get('body') ?? '';
  assert.ok(body.includes('/parlamentar/parlamentar-teste'));
  assert.ok(body.includes('Despesas CEAP'));
  assert.ok(body.includes('verificação manual'));
});

test('Histórico metodológico e exportação JSON incluem versão v2.0 e dicionário de campos', () => {
  assert.equal(METHODOLOGY_VERSION, 'v2.0');
  assert.ok(METHODOLOGY_HISTORY.some((h) => h.version === 'v2.0' && h.impactedScores));
  assert.ok(DATA_CORRECTIONS_LOG.length >= 3);

  const mockList = [
    {
      id: 'dep-teste',
      nome: 'Deputada Teste',
      casa: 'camara',
      partido: 'ABC',
      uf: 'SP',
      objectiveScore: 7.8,
      baseObjectiveScore: 7.8,
      integrityFactor: 1.0,
      excludedFromRanking: false,
      availablePillarsCount: 4,
      pillarCoveragePct: 80,
      legislatura: 57,
      pillars: {
        atuacao: 8.2,
        producao: 6.5,
        eficienciaGastos: 7.9,
        transparencia: 8.0,
        privilegios: null,
      },
    },
  ] as unknown as Parameters<typeof buildParliamentariansExportJson>[0];

  const json = JSON.parse(
    buildParliamentariansExportJson(mockList, {
      updatedAt: '2026-12-29T00:00:00Z',
      periodLabel: 'Mandato 2023–2026 (57.ª Legislatura)',
    })
  );
  assert.equal(json.versao_metodologia, 'v2.0');
  assert.equal(json.periodo, 'Mandato 2023–2026 (57.ª Legislatura)');
  assert.ok(Array.isArray(json.fontes_oficiais) && json.fontes_oficiais.length >= 4);
  assert.ok(Array.isArray(json.dicionario_campos) && json.dicionario_campos.length >= 13);
  assert.equal(json.registros[0].cobertura_pilares, 4);
  assert.equal(json.registros[0].cobertura_pct, 80);

  const filtered = filterParliamentarians(mockList, {
    minPillar: 'atuacao',
    minPillarScore: 7,
  });
  assert.equal(filtered.length, 1);
  const filteredOut = filterParliamentarians(mockList, {
    minPillar: 'producao',
    minPillarScore: 7,
  });
  assert.equal(filteredOut.length, 0);
});

test('votesAnalytics consolida placar real, tendências de bancada e URLs oficiais', () => {
  const bill = KEY_BILLS.find((b) => b.camaraVotacaoId && b.senadoVotacaoCodigo)!;
  const urls = buildBillOfficialUrls(bill);
  assert.ok(urls.camaraUrl?.includes(bill.camaraVotacaoId!));
  assert.ok(urls.senadoUrl?.includes(String(bill.senadoVotacaoCodigo!)));

  const mockMembers = [
    {
      id: 'd1',
      nome: 'Ana',
      casa: 'camara',
      partido: 'AAA',
      uf: 'SP',
      votes: [{ billId: bill.id, voto: 'SIM' }],
    },
    {
      id: 'd2',
      nome: 'Bruno',
      casa: 'camara',
      partido: 'AAA',
      uf: 'RJ',
      votes: [{ billId: bill.id, voto: 'SIM' }],
    },
    {
      id: 's1',
      nome: 'Carla',
      casa: 'senado',
      partido: 'BBB',
      uf: 'MG',
      votes: [{ billId: bill.id, voto: 'OBSTRUCAO' }],
    },
    {
      id: 'tse2026-new',
      nome: 'Novo 2027',
      casa: 'camara',
      partido: 'AAA',
      uf: 'SP',
      votes: [{ billId: bill.id, voto: 'NAO' }],
    },
  ] as unknown as Parameters<typeof buildBillRollCallSummaries>[1];

  const [summary] = buildBillRollCallSummaries([bill], mockMembers);
  assert.equal(summary.tally.sim, 2);
  assert.equal(summary.tally.nao, 0);
  assert.equal(summary.tally.obstrucao, 1);
  assert.equal(summary.tally.totalRegistrados, 3);
  const partyA = summary.partyTrends.find((t) => t.partido === 'AAA');
  assert.equal(partyA?.tendencia, 'SIM');
  const partyB = summary.partyTrends.find((t) => t.partido === 'BBB');
  assert.equal(partyB?.tendencia, 'SEM_POSICAO');
});

test('spendingAnalytics agrega totais, rubricas e aciona sinais estatísticos objetivos', () => {
  const mockMembers = [
    {
      id: 'p1',
      nome: 'Deputado Outlier',
      casa: 'camara',
      partido: 'XXX',
      uf: 'SP',
      yearlyHistory: [
        { year: 2024, gasto: 500000, mesesAtivos: 12, emExercicio: true, presencaPct: 80, participacoes: 100 },
        { year: 2025, gasto: 600000, mesesAtivos: 12, emExercicio: true, presencaPct: 80, participacoes: 100 },
      ],
      pillarDetails: {
        eficienciaGastos: {
          gastoAnual: 550000,
          gastoTotalMandato: 1100000,
          medianaEstado: 400000,
          percentualAltoRisco: 40,
          categorias: [
            { categoria: 'Divulgação', valor: 440000, altoRisco: true },
            { categoria: 'Passagens', valor: 660000, altoRisco: false },
          ],
        },
        transparencia: {
          conformidadeAdministrativa: {
            glosasValor: 15000,
            glosasPct: 2.7,
            glosasDisponivel: true,
            topSupplierName: 'Fornecedor Alpha LTDA',
            topSupplierPct: 45,
            emendasTotal: 1000000,
            emendasPixValor: 250000,
          },
        },
      },
    },
    {
      id: 'p2',
      nome: 'Senadora Normal',
      casa: 'senado',
      partido: 'YYY',
      uf: 'RJ',
      yearlyHistory: [
        { year: 2025, gasto: 300000, mesesAtivos: 12, emExercicio: true, presencaPct: 90, participacoes: 90 },
      ],
      pillarDetails: {
        eficienciaGastos: {
          gastoAnual: 300000,
          gastoTotalMandato: 300000,
          medianaEstado: 380000,
          percentualAltoRisco: 10,
          categorias: [{ categoria: 'Passagens', valor: 300000, altoRisco: false }],
        },
        transparencia: {
          conformidadeAdministrativa: {
            glosasValor: 0,
            glosasPct: 0,
            glosasDisponivel: false,
            emendasTotal: 0,
            emendasPixValor: 0,
          },
        },
      },
    },
  ] as unknown as Parameters<typeof buildSpendingOverview>[0];

  const ov = buildSpendingOverview(mockMembers);
  assert.equal(ov.totalParlamentares, 2);
  assert.equal(ov.totalGastoMandato, 1400000);
  assert.equal(ov.emendasPixPct, 25);
  assert.equal(ov.yearlyEvolution.length, 2);
  assert.equal(ov.topCategories[0].categoria, 'Passagens');
  assert.equal(ov.statisticalSignals.length, 1);
  assert.equal(ov.statisticalSignals[0].id, 'p1');
  assert.equal(ov.statisticalSignals[0].reasons.length, 4);
});

test('validateSnapshotPayload detecta duplicados, notas inválidas, vazamento v2.0 e staleness', () => {
  const makeItem = (i: number, casa: 'camara' | 'senado') => ({
    id: `${casa}-${i}`,
    nome: `Nome ${i}`,
    casa,
    partido: 'AAA',
    uf: 'SP',
    objectiveScore: 6.5,
    baseObjectiveScore: 6.5,
    pillars: {
      atuacao: 6.5,
      producao: 6.5,
      eficienciaGastos: 6.5,
      transparencia: 6.5,
      privilegios: 6.5,
    },
  });

  const validItems = [
    ...Array.from({ length: 505 }, (_, i) => makeItem(i, 'camara')),
    ...Array.from({ length: 78 }, (_, i) => makeItem(i, 'senado')),
  ] as unknown as NonNullable<Parameters<typeof validateSnapshotPayload>[0]['items']>;

  const okRes = validateSnapshotPayload(
    {
      updatedAt: '2026-12-28T00:00:00Z',
      items: validItems,
      meta: { camaraCount: 505, senadoCount: 78 } as never,
    },
    { maxAgeDays: 14, now: new Date('2026-12-29T00:00:00Z') }
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.errors.length, 0);
  assert.equal(okRes.warnings.length, 0);

  // Duplicado + vazamento de multiplicador + snapshot velho
  const badItems = [...validItems];
  badItems[0] = { ...badItems[0], baseObjectiveScore: 8.0 };
  badItems.push({ ...badItems[1] });
  const badRes = validateSnapshotPayload(
    {
      updatedAt: '2026-11-01T00:00:00Z',
      items: badItems,
    },
    { maxAgeDays: 14, now: new Date('2026-12-29T00:00:00Z') }
  );
  assert.equal(badRes.ok, false);
  assert.ok(badRes.errors.some((e) => e.includes('duplicados')));
  assert.ok(badRes.errors.some((e) => e.includes('Metodologia v2.0')));
  assert.ok(badRes.warnings.some((w) => w.includes('desatualizado')));
});

test('buildStateRankings suporta filtro por partido e expõe gasto médio, atuação e % de selos', () => {
  const mockMembers = [
    {
      id: 'm1',
      nome: 'Parlamentar SP 1',
      casa: 'camara',
      partido: 'ABC',
      uf: 'SP',
      objectiveScore: 8.2,
      baseObjectiveScore: 8.2,
      integrityFactor: 1.0,
      excludedFromRanking: false,
      pillars: { atuacao: 8.5, producao: 8, eficienciaGastos: 8, transparencia: 8, privilegios: 10 },
      pillarDetails: { eficienciaGastos: { gastoAnual: 350000 } },
    },
    {
      id: 'm2',
      nome: 'Parlamentar SP 2',
      casa: 'camara',
      partido: 'XYZ',
      uf: 'SP',
      objectiveScore: 6.0,
      baseObjectiveScore: 6.0,
      integrityFactor: 1.0,
      excludedFromRanking: false,
      pillars: { atuacao: 6.0, producao: 6, eficienciaGastos: 6, transparencia: 6, privilegios: 10 },
      pillarDetails: { eficienciaGastos: { gastoAnual: 450000 } },
    },
  ] as unknown as Parameters<typeof buildStateRankings>[0];

  const allSp = buildStateRankings(mockMembers, 'todas', 'todas', false, 'TODOS');
  assert.equal(allSp[0].gastoMedioAnual, 400000);
  assert.equal(allSp[0].atuacaoMedia, 7.25);
  assert.equal(allSp[0].selosPct, 50);

  const onlyAbc = buildStateRankings(mockMembers, 'todas', 'todas', false, 'ABC');
  assert.equal(onlyAbc.length, 1);
  assert.equal(onlyAbc[0].elegiveis, 1);
  assert.equal(onlyAbc[0].selosPct, 100);
});

test('formatUpdatedAtPtBr formata de forma determinística no fuso de Brasília (sem erro de hidratação #418)', () => {
  const formatted = formatUpdatedAtPtBr('2026-12-29T02:52:41.825Z');
  assert.ok(
    formatted.includes('28/12/2026'),
    `Esperava data 28/12/2026 em BRT, obtido: ${formatted}`
  );
  assert.ok(
    formatted.includes('23:52'),
    `Esperava hora 23:52 em BRT, obtido: ${formatted}`
  );
  assert.equal(formatUpdatedAtPtBr(undefined), 'data indisponível');
});

test('Mapa SVG @svg-maps/brazil contém exatamente todas as 27 UFs brasileiras', () => {
  const expectedUfs = Object.keys(BRAZIL_STATES).sort();
  const mapUfs = brazilMap.locations.map((l) => l.id.toUpperCase()).sort();
  assert.equal(mapUfs.length, 27);
  assert.deepEqual(mapUfs, expectedUfs);
});

test('voteAlignment calcula fidelidade/alinhamento, exclui Liberado e separa OBSTRUCAO de NAO', () => {
  assert.equal(normalizeOrientation('Sim'), 'SIM');
  assert.equal(normalizeOrientation('Não'), 'NAO');
  assert.equal(normalizeOrientation('Obstrução'), 'OBSTRUCAO');
  assert.equal(normalizeOrientation('Liberado'), 'LIBERADO');
  assert.equal(normalizeOrientation(''), null);

  // Exclui Liberado e sem orientação
  assert.equal(evaluateVoteAgainstOrientation('SIM', 'LIBERADO'), 'excluded');
  assert.equal(evaluateVoteAgainstOrientation('NAO', null), 'excluded');

  // Abstenção e ausência separadas do denominador
  assert.equal(evaluateVoteAgainstOrientation('ABSTENCAO', 'SIM'), 'abstencao');
  assert.equal(evaluateVoteAgainstOrientation('AUSENTE', 'NAO'), 'ausente');

  // OBSTRUCAO só alinha com OBSTRUCAO (nunca com NAO)
  assert.equal(evaluateVoteAgainstOrientation('OBSTRUCAO', 'OBSTRUCAO'), 'aligned');
  assert.equal(evaluateVoteAgainstOrientation('OBSTRUCAO', 'NAO'), 'divergent');
  assert.equal(evaluateVoteAgainstOrientation('NAO', 'OBSTRUCAO'), 'divergent');

  // Resolução partidária aceita federação e blocos oficiais verificados da 57.ª Leg.,
  // mantendo megablocos transitórios de Mesa Diretora excluídos
  const map = new Map<string, ReturnType<typeof normalizeOrientation> extends infer T ? Exclude<T, null> : never>([
    [normalizeBancadaKey('Fdr PT-PCdoB-PV'), 'SIM'],
    [normalizeBancadaKey('Republican'), 'NAO'],
  ]);
  assert.equal(normalizeBancadaKey('Bl UniPpPsd...'), 'BL UNIPPPSD...');
  assert.equal(normalizeBancadaKey('Bl PlFdrPtUniPp...'), '');
  assert.equal(resolvePartyFormalOrientation('PT', map), 'SIM');
  assert.equal(resolvePartyFormalOrientation('REPUBLICANOS', map), 'NAO');
  assert.equal(resolvePartyFormalOrientation('MDB', map), null);

  // Bloco oficial resolve partido ausente individualmente, mas orientação direta prevalece
  const mapComBloco = new Map<string, ReturnType<typeof normalizeOrientation> extends infer T ? Exclude<T, null> : never>([
    [normalizeBancadaKey('Bl UniPpPsd...'), 'SIM'],
    [normalizeBancadaKey('Bl UniPpFdrPsdbCid...'), 'SIM'],
    [normalizeBancadaKey('PSB'), 'NAO'],
  ]);
  assert.equal(resolvePartyFormalOrientation('MDB', mapComBloco), 'SIM');
  assert.equal(resolvePartyFormalOrientation('PSB', mapComBloco), 'NAO');

  // Amostra < 5 marca lowCoverage; amostra 0 retorna alignmentPct null
  const emptyMetric = finalizeAlignmentMetric(createEmptyAlignmentCounts());
  assert.equal(emptyMetric.alignmentPct, null);
  assert.equal(emptyMetric.lowCoverage, true);

  const lowMetric = finalizeAlignmentMetric({
    alignedVotes: 3,
    divergentVotes: 1,
    abstencoes: 1,
    obstrucoes: 0,
    ausencias: 0,
  });
  assert.equal(lowMetric.totalEvaluatedVotes, 4);
  assert.equal(lowMetric.alignmentPct, 75);
  assert.equal(lowMetric.lowCoverage, true);

  const solidMetric = finalizeAlignmentMetric({
    alignedVotes: 8,
    divergentVotes: 2,
    abstencoes: 1,
    obstrucoes: 1,
    ausencias: 0,
  });
  assert.equal(solidMetric.totalEvaluatedVotes, 10);
  assert.equal(solidMetric.alignmentPct, 80);
  assert.equal(solidMetric.lowCoverage, false);
});

test('validateSnapshotPayload aceita null no Senado e rejeita voteAlignment inválido', () => {
  const makeItem = (i: number, casa: 'camara' | 'senado') => ({
    id: `${casa}-${i}`,
    nome: `Nome ${i}`,
    casa,
    partido: 'AAA',
    uf: 'SP',
    objectiveScore: 6.5,
    baseObjectiveScore: 6.5,
    pillars: {
      atuacao: 6.5,
      producao: 6.5,
      eficienciaGastos: 6.5,
      transparencia: 6.5,
      privilegios: 6.5,
    },
    voteAlignment:
      casa === 'senado'
        ? {
            partyAlignment: null,
            govAlignment: null,
            yearsIncluded: [],
            source: 'Indisponível',
            availableInHouse: false,
          }
        : {
            partyAlignment: {
              alignmentPct: 80,
              totalEvaluatedVotes: 10,
              alignedVotes: 8,
              divergentVotes: 2,
              abstencoes: 0,
              obstrucoes: 0,
              ausencias: 0,
              lowCoverage: false,
            },
            govAlignment: {
              alignmentPct: null,
              totalEvaluatedVotes: 0,
              alignedVotes: 0,
              divergentVotes: 0,
              abstencoes: 0,
              obstrucoes: 0,
              ausencias: 0,
              lowCoverage: true,
            },
            yearsIncluded: [2023, 2024, 2025, 2026],
            source: 'Câmara',
            availableInHouse: true,
          },
  });

  const validItems = [
    ...Array.from({ length: 505 }, (_, i) => makeItem(i, 'camara')),
    ...Array.from({ length: 78 }, (_, i) => makeItem(i, 'senado')),
  ] as unknown as NonNullable<Parameters<typeof validateSnapshotPayload>[0]['items']>;

  const okRes = validateSnapshotPayload({
    updatedAt: '2026-12-29T00:00:00Z',
    items: validItems,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.stats.invalidAlignments, 0);

  // Corrompe percentual > 100 e divergência numerador/denominador
  const badItems = [...validItems];
  badItems[0] = {
    ...badItems[0],
    voteAlignment: {
      ...badItems[0].voteAlignment!,
      partyAlignment: {
        alignmentPct: 120,
        totalEvaluatedVotes: 10,
        alignedVotes: 5,
        divergentVotes: 2,
        abstencoes: 0,
        obstrucoes: 0,
        ausencias: 0,
        lowCoverage: false,
      },
    },
  };
  const badRes = validateSnapshotPayload({
    updatedAt: '2026-12-29T00:00:00Z',
    items: badItems,
  });
  assert.equal(badRes.ok, false);
  assert.ok(badRes.stats.invalidAlignments >= 1);
  assert.ok(badRes.errors.some((e) => e.includes('alinhamento formal')));
});

test('computeAnnualParliamentarianScore aplica corte de 90 dias, flag 2026 e normalização intra-ano', () => {
  const shortYear = computeAnnualParliamentarianScore({
    year: 2024,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 45,
    activeMonths: 1.5,
    eventos2025: 20,
    votacoes2025: 30,
    proposicoes2025: 10,
    gastoAnual: 100000,
    medianaEstado: 450000,
    percentualAltoRisco: 10,
    divulgacaoPct: 5,
    camaraGlosasAvailable: true,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraHousingAvailable: true,
    auxilioMoradia: false,
    camaraGabineteAberto: true,
  });
  assert.equal(shortYear.eligible, false);
  assert.equal(shortYear.score, null);
  assert.equal(shortYear.isClosingYear, false);

  const med2025 = computeAnnualParliamentarianScore({
    year: 2025,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    activeMonths: 12,
    eventos2025: 200,
    votacoes2025: 300,
    proposicoes2025: 150,
    gastoAnual: 480000,
    medianaEstado: 480000,
    percentualAltoRisco: 12,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraHousingAvailable: true,
    auxilioMoradia: false,
    camaraGabineteAberto: true,
    benchmarks: { eventScale: 1, voteScale: 1, prodScale: 1 },
  });
  const med2024 = computeAnnualParliamentarianScore({
    year: 2024,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 365,
    activeMonths: 12,
    eventos2025: 140,
    votacoes2025: 210,
    proposicoes2025: 90,
    gastoAnual: 480000,
    medianaEstado: 480000,
    percentualAltoRisco: 12,
    divulgacaoPct: 10,
    camaraGlosasAvailable: true,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraHousingAvailable: true,
    auxilioMoradia: false,
    camaraGabineteAberto: true,
    benchmarks: {
      eventScale: 200 / 140,
      voteScale: 300 / 210,
      prodScale: 150 / 90,
    },
  });
  assert.equal(med2024.eligible, true);
  assert.equal(med2024.score, med2025.score);

  const year2026 = computeAnnualParliamentarianScore({
    year: 2026,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    activeDays: 300,
    activeMonths: 10,
    eventos2025: 150,
    votacoes2025: 150,
    proposicoes2025: 60,
    gastoAnual: 450000,
    medianaEstado: 470000,
    percentualAltoRisco: 10,
    divulgacaoPct: 5,
    camaraGlosasAvailable: true,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraHousingAvailable: true,
    auxilioMoradia: false,
    camaraGabineteAberto: true,
  });
  assert.equal(year2026.isClosingYear, true);
  assert.ok(
    year2026.eligible &&
      year2026.score !== null &&
      year2026.score >= 0 &&
      year2026.score <= 10
  );
});

test('validateSnapshotPayload rejeita notas anuais inválidas', () => {
  const makeItem = (i: number, casa: 'camara' | 'senado') => ({
    id: `${casa}-${i}`,
    nome: `Nome ${i}`,
    casa,
    partido: 'AAA',
    uf: 'SP',
    objectiveScore: 6.5,
    baseObjectiveScore: 6.5,
    pillars: {
      atuacao: 6.5,
      producao: 6.5,
      eficienciaGastos: 6.5,
      transparencia: 6.5,
      privilegios: 6.5,
    },
    yearlyScores: [
      {
        year: 2024,
        eligible: true,
        score: 6.4,
        pillars: {
          atuacao: 6.2,
          producao: 6.0,
          gastos: 7.0,
          transparencia: 6.5,
          mordomias: 8.0,
        },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  });

  const items = [
    ...Array.from({ length: 505 }, (_, i) => makeItem(i, 'camara')),
    ...Array.from({ length: 78 }, (_, i) => makeItem(i, 'senado')),
  ] as unknown as NonNullable<Parameters<typeof validateSnapshotPayload>[0]['items']>;

  const okRes = validateSnapshotPayload({
    updatedAt: '2026-12-30T00:00:00Z',
    items,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.stats.invalidYearlyScores, 0);

  const badItems = [...items];
  badItems[0] = {
    ...badItems[0],
    yearlyScores: [
      {
        year: 2024,
        eligible: false,
        score: 7.5,
        pillars: {
          atuacao: 11,
          producao: 6.0,
          gastos: 7.0,
          transparencia: 6.5,
          mordomias: 8.0,
        },
        coverageCount: 5,
        isPartial: false,
        isClosingYear: false,
      },
    ],
  };
  const badRes = validateSnapshotPayload({
    updatedAt: '2026-12-30T00:00:00Z',
    items: badItems,
  });
  assert.equal(badRes.ok, false);
  assert.ok(badRes.stats.invalidYearlyScores >= 1);
  assert.ok(badRes.errors.some((e) => e.includes('notas anuais')));
});

test('computeAnnualParliamentarianScore trata licença ministerial (< 90d) e normalização pro-rata (150d)', () => {
  // 1. Parlamentar licenciado para Ministério com apenas 69 dias ativos no ano
  const licenciado = computeAnnualParliamentarianScore({
    year: 2025,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    institutionalRole: null,
    activeDays: 69,
    activeMonths: 4, // mesmo que CEAP tenha reembolsos residuais em 4 meses
    leaveReason: 'Ministro de Estado',
    orientacoesBancada2025: 0,
    eventos2025: 13,
    votacoes2025: 25,
    abstencoes2025: 0,
    proposicoes2025: 20,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraGlosasAvailable: true,
    auxilioMoradia: false,
    camaraHousingAvailable: true,
    camaraGabineteAberto: true,
    topSupplierPct: 18,
    gastoAnual: 91692,
    medianaEstado: 450000,
    percentualAltoRisco: 10,
    divulgacaoPct: 12,
  });

  assert.equal(licenciado.eligible, false);
  assert.equal(licenciado.score, null);
  assert.equal(licenciado.activeDaysInYear, 69);
  assert.equal(licenciado.leaveReason, 'Ministro de Estado');
  assert.ok(licenciado.reason?.includes('Afastamento / Licença'));
  assert.ok(licenciado.reason?.includes('Ministro de Estado'));

  // 2. Comparação justa: ano inteiro (365d) vs exercício parcial (~150d) no mesmo ritmo
  const fullYear = computeAnnualParliamentarianScore({
    year: 2025,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    institutionalRole: null,
    activeDays: 365,
    activeMonths: 12,
    orientacoesBancada2025: 0,
    eventos2025: 200,
    votacoes2025: 260,
    abstencoes2025: 0,
    proposicoes2025: 180,
    glosaQtd: 0,
    glosaTotal: 0,
    camaraGlosasAvailable: true,
    auxilioMoradia: false,
    camaraHousingAvailable: true,
    camaraGabineteAberto: true,
    topSupplierPct: 15,
    gastoAnual: 400000,
    medianaEstado: 450000,
    percentualAltoRisco: 8,
    divulgacaoPct: 10,
  });

  const ratio150 = 150 / 365;
  const partial150 = computeAnnualParliamentarianScore({
    year: 2025,
    casa: 'camara',
    integrityFactor: 1.0,
    situacao: 'Exercício',
    institutionalRole: null,
    activeDays: 150,
    activeMonths: 5,
    leaveReason: 'Licença para tratamento de saúde',
    orientacoesBancada2025: 0,
    eventos2025: Math.round(200 * ratio150),
    votacoes2025: Math.round(260 * ratio150),
    abstencoes2025: 0,
    proposicoes2025: Math.round(180 * ratio150),
    glosaQtd: 0,
    glosaTotal: 0,
    camaraGlosasAvailable: true,
    auxilioMoradia: false,
    camaraHousingAvailable: true,
    camaraGabineteAberto: true,
    topSupplierPct: 15,
    gastoAnual: Math.round(400000 * ratio150),
    medianaEstado: 450000,
    percentualAltoRisco: 8,
    divulgacaoPct: 10,
  });

  assert.equal(partial150.eligible, true);
  assert.equal(partial150.isPartialYear, true);
  assert.equal(partial150.activeDaysInYear, 150);
  assert.ok(partial150.score !== null && fullYear.score !== null);
  assert.ok(
    Math.abs((partial150.pillars.atuacao ?? 0) - (fullYear.pillars.atuacao ?? 0)) < 0.35,
    `Esperado Atuação pro-rata próxima ao ano cheio (${partial150.pillars.atuacao} vs ${fullYear.pillars.atuacao})`
  );
  assert.ok(
    Math.abs((partial150.pillars.producao ?? 0) - (fullYear.pillars.producao ?? 0)) < 0.35,
    `Esperado Produção pro-rata próxima ao ano cheio (${partial150.pillars.producao} vs ${fullYear.pillars.producao})`
  );
});
