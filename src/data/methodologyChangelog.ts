export const METHODOLOGY_VERSION = 'v2.0';
export const METHODOLOGY_UPDATED_AT = '2026-12-29';

export interface MethodologyVersionEntry {
  version: string;
  date: string;
  impactedScores: boolean;
  summary: string;
  changes: string[];
}

export const METHODOLOGY_HISTORY: ReadonlyArray<MethodologyVersionEntry> = [
  {
    version: 'v2.0',
    date: '2026-12-29',
    impactedScores: true,
    summary:
      'Separação definitiva entre desempenho técnico e integridade pública, regra híbrida de cobertura de pilares, refinamento do Match e rastreabilidade por fonte oficial.',
    changes: [
      'Remoção do multiplicador judicial de dentro da Nota de Desempenho; condenações colegiadas ou definitivas seguem exibidas em coluna própria e bloqueiam os Selos Diamante, Ouro, Prata e Bronze.',
      'Regra híbrida de cobertura de pilares: menos de 4/5 pilares (< 80%) exclui do ranking comparativo (COBERTURA_INSUFICIENTE); 4/5 pilares mantém redistribuição proporcional com selo explícito "Parcial (4/5 pilares)".',
      'Match ideológico: remoção do crédito de 0,5 para abstenções, separação explícita de obstrução e exibição da cobertura/quantidade de votações avaliadas.',
      'Produção legislativa na Câmara: detalhamento descritivo de PL/PEC/PLP, requerimentos, autoria principal vs. coautoria, aprovações e normas jurídicas sem alterar a fórmula do pilar.',
      'Rastreabilidade direta para fontes oficiais, histórico público de correções e metadados/dicionário de campos na exportação JSON.',
    ],
  },
  {
    version: 'v1.2',
    date: '2026-12-28',
    impactedScores: true,
    summary:
      'Reestruturação do 5.º pilar para Uso de Mordomias e Excessos e consolidação de todo o mandato da 57.ª Legislatura (2023–2026).',
    changes: [
      'Peso de Uso de Mordomias e Excessos ajustado de 10% para 5%, redistribuindo 5% para Transparência e Mandato (20%).',
      'Remoção de segurança privada, consultorias técnicas e passagens/hospedagem do 5.º pilar; auxílio-moradia e segurança privada passaram para o bloco informativo "Outros".',
      'Coleta multi-ano (2023–2026) com normalização por meses efetivos de exercício e regra automática de carência de 90 dias para a 58.ª Legislatura.',
    ],
  },
  {
    version: 'v1.1',
    date: '2026-12-27',
    impactedScores: true,
    summary:
      'Recalibração anti-inflação de notas e integração de emendas CGU, moradia oficial e glosas percentuais.',
    changes: [
      'Penalidade progressiva de Eficiência de Gastos acima da mediana estadual (com estabilização amostral no Senado).',
      'Integração de Emendas Parlamentares (Portal da Transparência/CGU), Auxílio-Moradia e Imóvel Funcional (Senado e Câmara).',
      'Recalibração das glosas da CEAP pelo percentual glosado sobre o total gasto (em vez da contagem bruta de micro-glosas).',
      'Redistribuição proporcional de pesos quando todos os critérios avaliativos de um pilar estão indisponíveis na API oficial.',
    ],
  },
  {
    version: 'v1.0',
    date: '2026-12-26',
    impactedScores: false,
    summary:
      'Lançamento inicial da plataforma com arquitetura Fonte Única de Verdade e separação entre desempenho objetivo e ideologia.',
    changes: [
      'Cálculo unificado de 5 pilares objetivos separado do Match Ideológico em 8 eixos e Projetos-Chave.',
      'Pipeline de snapshot pré-processado para paridade entre Ranking, Perfil e Comparador.',
    ],
  },
];

export interface DataCorrectionEntry {
  date: string;
  scope: string;
  description: string;
  source: string;
}

export const DATA_CORRECTIONS_LOG: ReadonlyArray<DataCorrectionEntry> = [
  {
    date: '2026-12-29',
    scope: 'Base geral (594 ativos)',
    description:
      'Auditoria de dados e remoção de estimativas sintéticas de votos e sobrescritas manuais de pilares: 594/594 parlamentares em exercício passaram a ser alimentados diretamente pelas APIs oficiais.',
    source: 'Dados Abertos da Câmara, Senado e CGU',
  },
  {
    date: '2026-12-28',
    scope: 'Registros judiciais',
    description:
      'Remoção de registro trancado pelo STJ (5.ª Turma, fev/2026), retificação de numeração processual (Inq 4974, abr/2026) e atualização de acórdãos colegiados verificados (TRF-6 e TJ-RJ).',
    source: 'STJ, STF, TRF-6 e TJ-RJ',
  },
  {
    date: '2026-12-28',
    scope: 'Conselhos de Ética',
    description:
      'Integração automática dos processos formais admitidos no Conselho de Ética da Câmara (COETICA / REP) e no Conselho de Ética do Senado (CEDP / DEN e REP), com impacto 0,00 na nota.',
    source: 'APIs oficiais da Câmara e do Senado',
  },
];
