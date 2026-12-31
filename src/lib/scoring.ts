import {
  AdvancedIdeologyPresetKey,
  ExclusionReason,
  HouseType,
  IdeologyAxis,
  IdeologyPresetKey,
  IdeologyProfile,
  InstitutionalRole,
  IntegrityFactor,
  KeyBill,
  MandateTransitionStatus,
  Parliamentarian,
  ParliamentarianVote,
  PillarAvailability,
  PillarBreakdownItem,
  PillarBreakdowns,
  PillarEffectiveWeights,
  PillarKey,
  PillarScores,
  PillarStatuses,
  PoliticalSpectrum,
  SimpleIdeologyPresetKey,
  UserBillPositions,
  VotePosition,
} from '@/types/parliament';

export const TWELVE_AXES_URL = 'https://politicaltests.github.io/12axes/';

export const PILLAR_WEIGHTS: Record<PillarKey, number> = {
  atuacao: 0.25,
  producao: 0.25,
  eficienciaGastos: 0.25,
  transparencia: 0.2,
  privilegios: 0.05,
};

export interface PillarMeta {
  key: PillarKey;
  label: string;
  shortLabel: string;
  weightLabel: string;
  weight: number;
  description: string;
}

export const PILLAR_METADATA: PillarMeta[] = [
  {
    key: 'atuacao',
    label: 'Atuação em Plenário e Comissões',
    shortLabel: 'Atuação',
    weightLabel: '25%',
    weight: 0.25,
    description:
      'Exige participação efetiva em plenário, eventos deliberativos e comissões (não apenas registro formal). Penaliza ausências reiteradas sem justificativa documental e abstenções.',
  },
  {
    key: 'producao',
    label: 'Produção e Fiscalização Técnica',
    shortLabel: 'Produção',
    weightLabel: '25%',
    weight: 0.25,
    description:
      'Relatorias conduzidas, proposições/projetos aprovados e requerimentos de fiscalização do Executivo, independentemente do viés ideológico, com curva de retornos decrescentes.',
  },
  {
    key: 'eficienciaGastos',
    label: 'Eficiência de Gastos',
    shortLabel: 'Gastos',
    weightLabel: '25%',
    weight: 0.25,
    description:
      'Curva não-linear com penalidade progressiva acima da mediana estadual e desconto adicional para rubricas de maior risco (>15%) e divulgação parlamentar (>20%). Sem dados consolidados recebe teto conservador (4,50).',
  },
  {
    key: 'transparencia',
    label: 'Transparência e Mandato',
    shortLabel: 'Transparência',
    weightLabel: '20%',
    weight: 0.2,
    description:
      'Prestação de contas e abertura de gabinete/escritórios, qualidade documental (CPF/CNPJ e comprovantes), diversificação de fornecedores na cota (maior CNPJ), glosas na Câmara e rastreabilidade de emendas (Portal da Transparência/CGU), mantendo F_integridade judicial separado.',
  },
  {
    key: 'privilegios',
    label: 'Uso de Mordomias e Excessos',
    shortLabel: 'Mordomias e Excessos',
    weightLabel: '5%',
    weight: 0.05,
    description:
      'Avalia apenas excessos objetivos que independem de renda ou segurança: fretamento de aeronaves/embarcações, concentração anômala em locação de veículos e aposentadoria especial parlamentar no Senado. Auxílio-moradia e segurança privada são exibidos em bloco informativo separado (“Outros”), fora do cálculo da nota.',
  },
];

export const PARTIAL_DATA_CAPS = {
  eficienciaGastos: 4.5,
  transparencia: 5.0,
  privilegios: 4.5,
} as const;

export const IDEOLOGY_AXES: IdeologyAxis[] = [
  'economia',
  'tributacao',
  'trabalho',
  'costumes',
  'liberdades',
  'meioAmbiente',
  'seguranca',
  'soberania',
];

export const AXIS_MIN = -3;
export const AXIS_MAX = 3;
export const MAX_TOTAL_IDEOLOGY_DISTANCE =
  (AXIS_MAX - AXIS_MIN) * IDEOLOGY_AXES.length; // 6 * 8 = 48

export interface AxisMeta {
  key: IdeologyAxis;
  label: string;
  description: string;
  leftLabel: string;
  rightLabel: string;
}

export const AXIS_METADATA: Record<IdeologyAxis, AxisMeta> = {
  economia: {
    key: 'economia',
    label: 'Economia',
    description: 'Grau de intervenção estatal, estatais, privatizações e concessões.',
    leftLabel: 'Estatização',
    rightLabel: 'Livre Mercado',
  },
  tributacao: {
    key: 'tributacao',
    label: 'Tributação e Estado',
    description: 'Carga tributária, redistribuição de renda e tamanho do setor público.',
    leftLabel: 'Bem-Estar Social',
    rightLabel: 'Estado Mínimo',
  },
  trabalho: {
    key: 'trabalho',
    label: 'Relações de Trabalho',
    description: 'Proteção legal CLT, poder sindical e flexibilização trabalhista.',
    leftLabel: 'Proteção CLT',
    rightLabel: 'Livre Negociação',
  },
  costumes: {
    key: 'costumes',
    label: 'Costumes',
    description: 'Pautas de direitos civis, família, bioética e valores socioculturais.',
    leftLabel: 'Progressista',
    rightLabel: 'Conservador',
  },
  liberdades: {
    key: 'liberdades',
    label: 'Liberdades e Autoridade',
    description: 'Equilíbrio entre autonomia individual, liberdades civis e poder de autoridade.',
    leftLabel: 'Autonomia',
    rightLabel: 'Autoridade',
  },
  meioAmbiente: {
    key: 'meioAmbiente',
    label: 'Meio Ambiente',
    description: 'Licenciamento ambiental, terras indígenas e ritmo de expansão produtiva.',
    leftLabel: 'Preservação',
    rightLabel: 'Flexibilização',
  },
  seguranca: {
    key: 'seguranca',
    label: 'Segurança Pública',
    description: 'Política penal, execução de penas e ações de prevenção.',
    leftLabel: 'Prevenção',
    rightLabel: 'Endurecimento',
  },
  soberania: {
    key: 'soberania',
    label: 'Soberania e Comércio',
    description: 'Abertura comercial, acordos multilaterais e proteção da indústria nacional.',
    leftLabel: 'Multilateralismo',
    rightLabel: 'Nacionalismo',
  },
};

export interface SimplePresetOption {
  key: SimpleIdeologyPresetKey;
  label: string;
  shortLabel: string;
  description: string;
  profile: IdeologyProfile;
}

export const SIMPLE_IDEOLOGY_PRESETS: SimplePresetOption[] = [
  {
    key: 'esquerda-radical',
    label: 'Esquerda',
    shortLabel: 'Esquerda',
    description: 'Forte papel estatal, redistribuição ampla, pautas progressistas e preservação ambiental.',
    profile: {
      economia: -3,
      tributacao: -3,
      trabalho: -3,
      costumes: -3,
      liberdades: -1,
      meioAmbiente: -3,
      seguranca: -3,
      soberania: 1,
    },
  },
  {
    key: 'esquerda',
    label: 'Centro-Esquerda',
    shortLabel: 'Centro-Esq.',
    description: 'Estado indutor, proteção social e trabalhista, pautas progressistas moderadas.',
    profile: {
      economia: -2,
      tributacao: -2,
      trabalho: -2,
      costumes: -2,
      liberdades: -1,
      meioAmbiente: -2,
      seguranca: -2,
      soberania: 0,
    },
  },
  {
    key: 'centro',
    label: 'Centro',
    shortLabel: 'Centro',
    description: 'Equilíbrio pragmático em todos os 8 eixos.',
    profile: {
      economia: 0,
      tributacao: 0,
      trabalho: 0,
      costumes: 0,
      liberdades: 0,
      meioAmbiente: 0,
      seguranca: 0,
      soberania: 0,
    },
  },
  {
    key: 'direita',
    label: 'Centro-Direita',
    shortLabel: 'Centro-Dir.',
    description: 'Pró-mercado moderado, responsabilidade fiscal e valores conservadores.',
    profile: {
      economia: 2,
      tributacao: 2,
      trabalho: 2,
      costumes: 2,
      liberdades: 1,
      meioAmbiente: 2,
      seguranca: 2,
      soberania: 1,
    },
  },
  {
    key: 'direita-radical',
    label: 'Direita',
    shortLabel: 'Direita',
    description: 'Conservadorismo forte, autoridade institucional, nacionalismo e rigor penal.',
    profile: {
      economia: 2,
      tributacao: 2,
      trabalho: 2,
      costumes: 3,
      liberdades: 3,
      meioAmbiente: 3,
      seguranca: 3,
      soberania: 3,
    },
  },
];

export const IDEOLOGY_PRESETS: Record<SimpleIdeologyPresetKey, IdeologyProfile> =
  Object.fromEntries(
    SIMPLE_IDEOLOGY_PRESETS.map((item) => [item.key, item.profile])
  ) as Record<SimpleIdeologyPresetKey, IdeologyProfile>;

export interface AdvancedIdeologyProfileOption {
  key: AdvancedIdeologyPresetKey;
  label: string;
  group: 'Esquerda' | 'Centro' | 'Direita';
  shortDescription: string;
  profile: IdeologyProfile;
}

/**
 * 12 categorias pré-definidas exatas para o Modo Avançado.
 */
export const ADVANCED_IDEOLOGY_PROFILES: AdvancedIdeologyProfileOption[] = [
  {
    key: 'esquerda-radical-socialista',
    label: 'Esquerda Socialista',
    group: 'Esquerda',
    shortDescription:
      'Economia fortemente estatizada, controle social de setores estratégicos e redistribuição ampla.',
    profile: {
      economia: -3,
      tributacao: -3,
      trabalho: -3,
      costumes: -3,
      liberdades: -1,
      meioAmbiente: -2,
      seguranca: -3,
      soberania: 2,
    },
  },
  {
    key: 'esquerda-ambientalista',
    label: 'Esquerda Ambientalista',
    group: 'Esquerda',
    shortDescription:
      'Transição ecológica prioritária, demarcações indígenas, direitos civis e cooperação global.',
    profile: {
      economia: -2,
      tributacao: -2,
      trabalho: -2,
      costumes: -3,
      liberdades: -2,
      meioAmbiente: -3,
      seguranca: -2,
      soberania: -2,
    },
  },
  {
    key: 'esquerda-trabalhista',
    label: 'Esquerda Trabalhista / Desenvolvimentista',
    group: 'Esquerda',
    shortDescription:
      'Industrialização nacional, proteção sindical robusta e investimento estatal em infraestrutura.',
    profile: {
      economia: -2,
      tributacao: -2,
      trabalho: -3,
      costumes: -1,
      liberdades: 0,
      meioAmbiente: -1,
      seguranca: -1,
      soberania: 2,
    },
  },
  {
    key: 'social-democracia',
    label: 'Social-Democracia / Centro-Esquerda',
    group: 'Esquerda',
    shortDescription:
      'Economia de mercado regulada com rede de proteção social forte e tributação progressiva.',
    profile: {
      economia: -1,
      tributacao: -2,
      trabalho: -2,
      costumes: -2,
      liberdades: -1,
      meioAmbiente: -2,
      seguranca: -1,
      soberania: -1,
    },
  },
  {
    key: 'centro-progressista',
    label: 'Centro Progressista',
    group: 'Centro',
    shortDescription:
      'Responsabilidade fiscal aliada a pautas progressistas em costumes, clima e inclusão.',
    profile: {
      economia: 0,
      tributacao: -1,
      trabalho: -1,
      costumes: -2,
      liberdades: -2,
      meioAmbiente: -2,
      seguranca: 0,
      soberania: -1,
    },
  },
  {
    key: 'centro-pragmatico',
    label: 'Centro Pragmático',
    group: 'Centro',
    shortDescription:
      'Foco em evidências e negociação institucional, evitando extremos em qualquer eixo.',
    profile: {
      economia: 0,
      tributacao: 0,
      trabalho: 0,
      costumes: 0,
      liberdades: 0,
      meioAmbiente: 0,
      seguranca: 0,
      soberania: 0,
    },
  },
  {
    key: 'centro-liberal',
    label: 'Centro Liberal / Social-Liberal',
    group: 'Centro',
    shortDescription:
      'Livre iniciativa com liberdades individuais amplas, abertura comercial e modernização estatal.',
    profile: {
      economia: 1,
      tributacao: 1,
      trabalho: 1,
      costumes: -1,
      liberdades: -2,
      meioAmbiente: -1,
      seguranca: 0,
      soberania: -2,
    },
  },
  {
    key: 'centro-direita-moderado',
    label: 'Centro-Direita / Conservador Moderado',
    group: 'Direita',
    shortDescription:
      'Disciplina fiscal, reformas graduais pró-mercado e preservação moderada de instituições.',
    profile: {
      economia: 1,
      tributacao: 1,
      trabalho: 1,
      costumes: 1,
      liberdades: 1,
      meioAmbiente: 1,
      seguranca: 1,
      soberania: 1,
    },
  },
  {
    key: 'direita-liberal',
    label: 'Direita Liberal',
    group: 'Direita',
    shortDescription:
      'Privatizações, corte de gastos, menor carga tributária e flexibilização trabalhista.',
    profile: {
      economia: 3,
      tributacao: 2,
      trabalho: 2,
      costumes: 0,
      liberdades: -1,
      meioAmbiente: 1,
      seguranca: 1,
      soberania: -1,
    },
  },
  {
    key: 'libertarianismo',
    label: 'Libertarianismo / Anarcocapitalismo',
    group: 'Direita',
    shortDescription:
      'Estado mínimo ou ausente, propriedade privada absoluta e máxima autonomia individual.',
    profile: {
      economia: 3,
      tributacao: 3,
      trabalho: 3,
      costumes: -2,
      liberdades: -3,
      meioAmbiente: 2,
      seguranca: 0,
      soberania: -2,
    },
  },
  {
    key: 'direita-conservadora',
    label: 'Direita Conservadora',
    group: 'Direita',
    shortDescription:
      'Valores tradicionais, defesa da ordem e segurança pública firme com economia de mercado.',
    profile: {
      economia: 2,
      tributacao: 2,
      trabalho: 2,
      costumes: 3,
      liberdades: 2,
      meioAmbiente: 2,
      seguranca: 3,
      soberania: 1,
    },
  },
  {
    key: 'direita-populista',
    label: 'Direita Nacionalista / Populista',
    group: 'Direita',
    shortDescription:
      'Nacionalismo forte, autoridade elevada, rigor penal máximo e ceticismo a órgãos globais.',
    profile: {
      economia: 1,
      tributacao: 1,
      trabalho: 1,
      costumes: 3,
      liberdades: 3,
      meioAmbiente: 3,
      seguranca: 3,
      soberania: 3,
    },
  },
];

export interface QuizQuestion {
  axis: IdeologyAxis;
  prompt: string;
  context: string;
  options: { value: number; label: string }[];
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    axis: 'economia',
    prompt: 'Qual deve ser o papel do Estado na propriedade de empresas e infraestrutura?',
    context: 'Avalia sua posição sobre estatais, privatizações e concessões.',
    options: [
      { value: -3, label: 'Estatizar setores estratégicos e impedir qualquer privatização.' },
      { value: -1, label: 'Manter estatais-chave sob controle público com parcerias pontuais.' },
      { value: 0, label: 'Decidir caso a caso com base em eficiência e retorno social.' },
      { value: 1, label: 'Ampliar concessões e privatizar estatais não essenciais.' },
      { value: 3, label: 'Privatização ampla e livre mercado sem intervenção estatal.' },
    ],
  },
  {
    axis: 'tributacao',
    prompt: 'Como deve funcionar a carga tributária e o tamanho do Estado?',
    context: 'Avalia redistribuição de renda, gastos públicos e impostos.',
    options: [
      { value: -3, label: 'Tributar fortemente grandes fortunas e expandir serviços públicos universais.' },
      { value: -1, label: 'Tributação progressiva moderada garantindo rede de bem-estar social.' },
      { value: 0, label: 'Simplificar impostos mantendo arrecadação e responsabilidade fiscal.' },
      { value: 1, label: 'Reduzir impostos e enxugar despesas administrativas do Estado.' },
      { value: 3, label: 'Estado mínimo com menor carga tributária possível em todos os setores.' },
    ],
  },
  {
    axis: 'trabalho',
    prompt: 'Qual modelo deve reger as relações de trabalho no Brasil?',
    context: 'Reflete o equilíbrio entre proteção CLT, sindicatos e negociação direta.',
    options: [
      { value: -3, label: 'Fortalecer fortemente a CLT, sindicatos e reduzir a jornada sem corte salarial.' },
      { value: -1, label: 'Preservar garantias trabalhistas centrais com atualização pontual.' },
      { value: 0, label: 'Manter piso mínimo de proteção permitindo acordos coletivos flexíveis.' },
      { value: 1, label: 'Priorizar acordos negociados entre empregadores e empregados sobre a lei.' },
      { value: 3, label: 'Desregulamentação ampla e liberdade contratual direta entre as partes.' },
    ],
  },
  {
    axis: 'costumes',
    prompt: 'Como o Congresso deve tratar pautas de costumes e valores socioculturais?',
    context: 'Abrange direitos civis, família, bioética e educação moral.',
    options: [
      { value: -3, label: 'Avançar fortemente em pautas progressistas e direitos das minorias.' },
      { value: -1, label: 'Ampliar direitos individuais gradualmente com diálogo social.' },
      { value: 0, label: 'Postura moderada respeitando consensos jurídicos e institucionais.' },
      { value: 1, label: 'Preservar valores tradicionais e evitar mudanças abruptas.' },
      { value: 3, label: 'Adotar agenda conservadora estrita na legislação penal e familiar.' },
    ],
  },
  {
    axis: 'liberdades',
    prompt: 'Em conflitos entre autonomia individual e ordem/autoridade estatal, qual deve pesar mais?',
    context: 'Avalia liberdades civis, privacidade e poderes do Estado.',
    options: [
      { value: -3, label: 'Autonomia individual máxima e limitação estrita ao poder do Estado.' },
      { value: -1, label: 'Priorizar liberdades individuais com regulação mínima necessária.' },
      { value: 0, label: 'Equilibrar direitos individuais e deveres cívicos caso a caso.' },
      { value: 1, label: 'Reforçar autoridade institucional para assegurar ordem social.' },
      { value: 3, label: 'Priorizar firmeza da autoridade, hierarquia e ordem pública acima de tudo.' },
    ],
  },
  {
    axis: 'meioAmbiente',
    prompt: 'Qual deve ser a prioridade entre preservação ambiental e expansão produtiva?',
    context: 'Considera licenciamento ambiental, marco temporal e regras para o setor rural.',
    options: [
      { value: -3, label: 'Preservação rigorosa, demarcação de terras indígenas e licença severa.' },
      { value: -1, label: 'Fiscalização forte com incentivo a práticas sustentáveis.' },
      { value: 0, label: 'Conciliar metas ambientais com segurança jurídica produtiva.' },
      { value: 1, label: 'Agilizar licenças ambientais para destravar investimentos e obras.' },
      { value: 3, label: 'Flexibilização ampla do licenciamento e foco total na expansão econômica.' },
    ],
  },
  {
    axis: 'seguranca',
    prompt: 'Qual estratégia é mais eficaz contra a criminalidade?',
    context: 'Relaciona política penal, regime prisional e prevenção social.',
    options: [
      { value: -3, label: 'Prevenção social, reforma policial e redução drástica do encarceramento.' },
      { value: -1, label: 'Foco em inteligência policial e ressocialização para crimes leves.' },
      { value: 0, label: 'Combinar penas firmes para crimes violentos com programas preventivos.' },
      { value: 1, label: 'Restringir progressões e ampliar penas para reincidentes.' },
      { value: 3, label: 'Endurecimento penal máximo, fim de saidinhas e rigor total nas prisões.' },
    ],
  },
  {
    axis: 'soberania',
    prompt: 'Como o Brasil deve se posicionar no comércio e nas relações internacionais?',
    context: 'Avalia acordos globais, proteção da indústria e soberania nacional.',
    options: [
      { value: -3, label: 'Integração internacional ampla, multilateralismo e fronteiras abertas ao comércio.' },
      { value: -1, label: 'Abertura comercial gradual com cooperação em fóruns globais.' },
      { value: 0, label: 'Pragmatismo diplomático buscando benefícios comerciais equilibrados.' },
      { value: 1, label: 'Priorizar interesses nacionais e proteger setores estratégicos internos.' },
      { value: 3, label: 'Nacionalismo forte, protecionismo seletivo e ceticismo a órgãos globais.' },
    ],
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const ALL_PILLAR_KEYS: PillarKey[] = [
  'atuacao',
  'producao',
  'eficienciaGastos',
  'transparencia',
  'privilegios',
];

/**
 * Calcula os pesos efetivos de cada pilar com redistribuição proporcional
 * automática quando um ou mais pilares estão indisponíveis (`null` ou
 * `status === 'unavailable'`). Garante que a soma dos pesos ativos seja 1,0 (100%).
 */
export function computeEffectivePillarWeights(
  pillars: PillarScores,
  statuses?: PillarStatuses
): PillarEffectiveWeights {
  let activeWeightSum = 0;
  for (const key of ALL_PILLAR_KEYS) {
    const val = pillars[key];
    const isActive =
      val !== null &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      statuses?.[key] !== 'unavailable';
    if (isActive) {
      activeWeightSum += PILLAR_WEIGHTS[key];
    }
  }

  if (activeWeightSum <= 0) {
    return {
      atuacao: 0,
      producao: 0,
      eficienciaGastos: 0,
      transparencia: 0,
      privilegios: 0,
    };
  }

  const weights: PillarEffectiveWeights = {
    atuacao: 0,
    producao: 0,
    eficienciaGastos: 0,
    transparencia: 0,
    privilegios: 0,
  };
  for (const key of ALL_PILLAR_KEYS) {
    const val = pillars[key];
    const isActive =
      val !== null &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      statuses?.[key] !== 'unavailable';
    if (isActive) {
      weights[key] = PILLAR_WEIGHTS[key] / activeWeightSum;
    }
  }
  return weights;
}

export function calculateBaseObjectiveScore(
  pillars: PillarScores,
  statuses?: PillarStatuses
): number {
  const weights = computeEffectivePillarWeights(pillars, statuses);
  let raw = 0;
  for (const key of ALL_PILLAR_KEYS) {
    const val = pillars[key];
    if (val !== null && typeof val === 'number' && Number.isFinite(val) && weights[key] > 0) {
      raw += weights[key] * val;
    }
  }
  return Math.round(raw * 100) / 100;
}

export function calculateObjectiveScore(
  pillars: PillarScores,
  _integrityFactor: IntegrityFactor,
  statuses?: PillarStatuses
): number {
  // Metodologia v2.0 (Opção A — Seção 3.7):
  // Nota de Desempenho puramente técnica (0–10), sem multiplicador judicial.
  // A Integridade Pública é exibida separadamente e bloqueia selos de mérito.
  return calculateBaseObjectiveScore(pillars, statuses);
}

export interface ScoreColorBand {
  range: string;
  label: string;
  textClass: string;
  barClass: string;
  swatchClass: string;
  hexLight: string;
  hexDark: string;
}

export const SCORE_COLOR_LEGEND: ScoreColorBand[] = [
  {
    range: '8,00 a 10,00',
    label: 'Verde escuro',
    textClass: 'text-[#1F7A54] dark:text-[#3FB984]',
    barClass: 'bg-[#1F7A54] dark:bg-[#3FB984]',
    swatchClass: 'bg-[#1F7A54] dark:bg-[#3FB984]',
    hexLight: '#1F7A54',
    hexDark: '#3FB984',
  },
  {
    range: '7,00 a 7,99',
    label: 'Verde claro',
    textClass: 'text-[#1B6B4A] dark:text-[#66C79B]',
    barClass: 'bg-[#1B6B4A] dark:bg-[#66C79B]',
    swatchClass: 'bg-[#1B6B4A] dark:bg-[#66C79B]',
    hexLight: '#1B6B4A',
    hexDark: '#66C79B',
  },
  {
    range: '6,00 a 6,99',
    label: 'Amarelo',
    textClass: 'text-[#8A560B] dark:text-[#DF9F45]',
    barClass: 'bg-[#8A560B] dark:bg-[#DF9F45]',
    swatchClass: 'bg-[#8A560B] dark:bg-[#DF9F45]',
    hexLight: '#8A560B',
    hexDark: '#DF9F45',
  },
  {
    range: '5,00 a 5,99',
    label: 'Laranja',
    textClass: 'text-[#9A4D10] dark:text-[#E39652]',
    barClass: 'bg-[#9A4D10] dark:bg-[#E39652]',
    swatchClass: 'bg-[#9A4D10] dark:bg-[#E39652]',
    hexLight: '#9A4D10',
    hexDark: '#E39652',
  },
  {
    range: '0,00 a 4,99',
    label: 'Vermelho',
    textClass: 'text-[#B33A3A] dark:text-[#DF6A6A]',
    barClass: 'bg-[#B33A3A] dark:bg-[#DF6A6A]',
    swatchClass: 'bg-[#B33A3A] dark:bg-[#DF6A6A]',
    hexLight: '#B33A3A',
    hexDark: '#DF6A6A',
  },
];

export function getObjectiveScoreColor(score: number): ScoreColorBand {
  if (score >= 8) return SCORE_COLOR_LEGEND[0];
  if (score >= 7) return SCORE_COLOR_LEGEND[1];
  if (score >= 6) return SCORE_COLOR_LEGEND[2];
  if (score >= 5) return SCORE_COLOR_LEGEND[3];
  return SCORE_COLOR_LEGEND[4];
}

export const SPECTRUM_OPTIONS: { key: PoliticalSpectrum; label: string }[] = [
  { key: 'esquerda', label: 'Esquerda' },
  { key: 'centro-esquerda', label: 'Centro-Esquerda' },
  { key: 'centro', label: 'Centro' },
  { key: 'centro-direita', label: 'Centro-Direita' },
  { key: 'direita', label: 'Direita' },
];

export function classifyPoliticalSpectrum(
  profile: IdeologyProfile
): PoliticalSpectrum {
  // Média dos 7 eixos principais de espectro (excluindo soberania que pode ser positiva em ambos os polos)
  const coreAxes: IdeologyAxis[] = [
    'economia',
    'tributacao',
    'trabalho',
    'costumes',
    'liberdades',
    'meioAmbiente',
    'seguranca',
  ];
  const avg =
    coreAxes.reduce((acc, axis) => acc + profile[axis], 0) / coreAxes.length;

  if (avg <= -1.2) return 'esquerda';
  if (avg <= -0.35) return 'centro-esquerda';
  if (avg < 0.35) return 'centro';
  if (avg < 1.2) return 'centro-direita';
  return 'direita';
}

export function getSpectrumLabel(spectrum: PoliticalSpectrum): string {
  if (spectrum === 'esquerda-radical') return 'Esquerda';
  if (spectrum === 'direita-radical') return 'Direita';
  return (
    SPECTRUM_OPTIONS.find((item) => item.key === spectrum)?.label ?? 'Centro'
  );
}

export function calculateAge(dataNascimento?: string): number | undefined {
  if (!dataNascimento) return undefined;
  const match = dataNascimento.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || year < 1900 || year > 2020) return undefined;
  const now = new Date();
  let age = now.getFullYear() - year;
  const mDiff = now.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
    age -= 1;
  }
  return age >= 18 && age <= 110 ? age : undefined;
}

export function formatVotes(votes?: number): string {
  if (votes === undefined || !Number.isFinite(votes)) return '—';
  return votes.toLocaleString('pt-BR');
}

export function calculateSpendingEfficiencyScore(
  gastoAnual: number,
  medianaEstado: number,
  percentualAltoRisco: number,
  divulgacaoPct = 0,
  isPartialSpending = false
): number {
  // Apenas quando há dado parcial (ex.: mandato < 90 dias ou falha de coleta)
  // aplica-se o teto conservador (4,50). Se o parlamentar teve mandato pleno e
  // optou por não usar a cota (gasto = 0 com dados completos), não é dado parcial.
  if (isPartialSpending || !Number.isFinite(gastoAnual)) {
    return PARTIAL_DATA_CAPS.eficienciaGastos;
  }

  const safeMedian = medianaEstado > 0 ? medianaEstado : 1;
  let score = 10.0;

  // Penalidade progressiva (linear + supralinear) para gastos acima da mediana estadual
  if (gastoAnual > safeMedian) {
    const excessRatio = (gastoAnual - safeMedian) / safeMedian;
    score -= excessRatio * 14 + Math.pow(excessRatio, 1.6) * 8;
  }

  // Desconto adicional para concentração em rubricas de maior risco (>15%)
  if (percentualAltoRisco > 15) {
    score -= Math.min(4.2, (percentualAltoRisco - 15) * 0.065);
  }

  // Desconto extra específico para divulgação parlamentar acima de 20% da cota
  if (divulgacaoPct > 20) {
    score -= Math.min(1.5, (divulgacaoPct - 20) * 0.045);
  }

  return Math.round(clamp(score, 0, 10) * 100) / 100;
}

function round2(v: number, lo = 0, hi = 10): number {
  return Math.round(clamp(v, lo, hi) * 100) / 100;
}

/**
 * Motor único — Transparência e conformidade administrativa (20%).
 * Penaliza glosas pelo PERCENTUAL do valor glosado sobre o total gasto na CEAP,
 * com tolerância para micro-glosas (<= 0,5% do total gasto).
 */
export function calculateGlosaPenalty(
  glosaTotal: number,
  gastoAnual: number
): { glosaPct: number; penalty: number } {
  const safeGlosa = Math.max(0, glosaTotal);
  const safeSpend = Math.max(0, gastoAnual);
  const glosaPct =
    safeSpend > 0 ? Math.round((safeGlosa / safeSpend) * 10000) / 100 : 0;
  if (glosaPct <= 0.5) {
    return { glosaPct, penalty: 0 };
  }
  const penalty = round2(Math.min(4.0, (glosaPct - 0.5) * 0.45), 0, 4.0);
  return { glosaPct, penalty };
}

export function getInstitutionalRoleLabel(
  role?: InstitutionalRole
): string | null {
  switch (role) {
    case 'PRESIDENTE_CAMARA':
      return 'Presidente da Câmara';
    case 'PRESIDENTE_SENADO':
      return 'Presidente do Senado';
    case 'LIDER_GOVERNO':
      return 'Líder do Governo';
    case 'LIDER_OPOSICAO':
      return 'Líder da Oposição';
    case 'LIDER_MAIORIA':
      return 'Líder da Maioria';
    case 'LIDER_MINORIA':
      return 'Líder da Minoria';
    default:
      return null;
  }
}

export function isHousePresident(role?: InstitutionalRole): boolean {
  return role === 'PRESIDENTE_CAMARA' || role === 'PRESIDENTE_SENADO';
}

export function isFloorLeader(role?: InstitutionalRole): boolean {
  return (
    role === 'LIDER_GOVERNO' ||
    role === 'LIDER_OPOSICAO' ||
    role === 'LIDER_MAIORIA' ||
    role === 'LIDER_MINORIA'
  );
}

export function getExclusionBadgeLabel(
  reason?: ExclusionReason
): string | null {
  switch (reason) {
    case 'CARGO_INSTITUCIONAL':
      return 'Fora do Ranking — Cargo Institucional';
    case 'LICENCIADO_EXECUTIVO':
      return 'Fora do Ranking — Licenciado (Executivo)';
    case 'PERIODO_INSUFICIENTE':
      return 'Fora do Ranking — Período insuficiente (< 90 dias)';
    case 'COBERTURA_INSUFICIENTE':
      return 'Fora do Ranking — Cobertura insuficiente (< 4/5 pilares)';
    case 'MANDATO_ENCERRADO':
      return 'Fora do Ranking — Mandato encerrado (57.ª Leg.)';
    default:
      return null;
  }
}

export function getMandateTransitionLabel(
  status?: MandateTransitionStatus
): string | null {
  switch (status) {
    case 'REELEITO':
      return 'Reeleito (58.ª Leg.)';
    case 'ELEITO_SENADOR':
      return 'Eleito Senador (2027–2035)';
    case 'ELEITO_DEPUTADO':
      return 'Eleito Deputado (2027–2031)';
    case 'NOVO_MANDATO':
      return 'Novo mandato (58.ª Leg.)';
    case 'MANDATO_EM_CURSO':
      return 'Mandato até 2031';
    case 'NAO_CONTINUA':
      return 'Encerra mandato em 2027';
    default:
      return null;
  }
}

export const SENADO_HOUSING_SOURCE_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais';
const SENADO_APOSENTADOS_SOURCE_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/aposentados';
const SENADO_ESCRITORIOS_SOURCE_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/escritorios-apoio';
const CAMARA_FUNCIONARIOS_SOURCE_URL =
  'https://dadosabertos.camara.leg.br/arquivos/funcionarios/json/funcionarios.json';
export const CGU_EMENDAS_SOURCE_URL =
  'https://portaldatransparencia.gov.br/emendas';

/**
 * Avalia transparência de emendas parlamentares (Portal da Transparência / CGU):
 * premia percentual de emendas com finalidade definida/rastreável e penaliza
 * gradualmente concentrações excessivas em Transferência Especial (Emendas Pix).
 */
export function calculateEmendasTransparencyImpact(
  emendasTotal: number,
  emendasPixPct: number
): {
  rastreaveisPct: number;
  impact: number;
  status: 'positive' | 'neutral' | 'penalty';
} {
  const clampedPix = clamp(emendasPixPct, 0, 100);
  const rastreaveisPct = Math.round((100 - clampedPix) * 10) / 10;
  if (!Number.isFinite(emendasTotal) || emendasTotal <= 0) {
    return { rastreaveisPct: 0, impact: 0, status: 'neutral' };
  }
  if (clampedPix <= 50) {
    const bonus = round2(Math.min(1.5, (50 - clampedPix) * 0.03), 0, 1.5);
    return {
      rastreaveisPct,
      impact: bonus,
      status: bonus > 0 ? 'positive' : 'neutral',
    };
  }
  const pen = round2(Math.min(2.5, (clampedPix - 50) * 0.05), 0, 2.5);
  return {
    rastreaveisPct,
    impact: -pen,
    status: 'penalty',
  };
}

export interface UnifiedScoringInput {
  casa: 'camara' | 'senado';
  integrityFactor: IntegrityFactor;
  /** Situação oficial do mandato (ex.: 'Exercício', 'Licenciado'). */
  situacao?: string;
  /** Cargo institucional ou liderança oficial no período. */
  institutionalRole?: InstitutionalRole;
  /** Dias efetivos de exercício no período avaliado, descontadas licenças. */
  activeDays: number;
  /** Meses efetivos de exercício (ex.: 1–48 para a 57.ª Legislatura 2023–2026). */
  activeMonths?: number;
  /** Duração do período em anos (default 1; 4 para 2023–2026). */
  periodYears?: number;
  /** Rótulo legível do período (ex.: '2023–2026' ou '2025'). */
  periodLabel?: string;
  /** Orientações de bancada registradas em plenário (válido como atividade para Líderes). */
  orientacoesBancada2025?: number;
  /** Pilares obrigatórios que falharam na coleta mesmo após retentativas. */
  missingMandatoryPillars?: PillarKey[];
  // Câmara metrics
  eventos2025?: number;
  proposicoes2025?: number;
  glosaQtd?: number;
  glosaTotal?: number;
  camaraGlosasAvailable?: boolean;
  auxilioMoradia?: boolean;
  camaraHousingAvailable?: boolean;
  // Senado housing API (auxilio-moradia-imoveis-funcionais)
  senadoHousingData?: {
    auxilioMoradia: boolean;
    imovelFuncional: boolean;
  } | null;
  // Senado Aposentadoria Especial / IPC (API Administrativa do Senado)
  senadoAposentadoriaData?: {
    checked: boolean;
    aposentadoEspecial: boolean;
    tipo?: string;
  } | null;
  // Senado Escritórios de Apoio (API Administrativa do Senado)
  senadoEscritorioData?: {
    checked: boolean;
    quantidade: number;
    cidades: string[];
  } | null;
  // Câmara Dados Abertos de Gabinete / Quadro de Pessoal
  camaraGabineteAberto?: boolean;
  // Novos indicadores 100% API aberta (CEAP Câmara & CEAPS Senado)
  topSupplierPct?: number;
  topSupplierName?: string;
  docComprovacaoPct?: number;
  aeronavesEmbarcacoesValor?: number;
  locacaoVeiculosValor?: number;
  viagensValor?: number;
  viagensMedianaUf?: number;
  segurancaPrivadaValor?: number;
  segurancaConsultoriaValor?: number;
  // Portal da Transparência / CGU emendas parlamentares (ambas as Casas)
  emendasCgu?: {
    total: number;
    empenhado: number;
    pago: number;
    pixValor: number;
    pixPct: number;
  } | null;
  // Votações (ambas as Casas)
  votacoes2025?: number;
  abstencoes2025?: number;
  // Senado metrics
  relatorias2025?: number;
  autorias2025?: number;
  // Spending metrics (shared)
  gastoAnual: number;
  medianaEstado: number;
  percentualAltoRisco: number;
  divulgacaoPct: number;
  // Curated overrides (when audited individually)
  curatedPillars?: Partial<PillarScores>;
  curatedComplete?: boolean;
  curatedDetails?: {
    presencaPlenarioPct?: number;
    presencaComissoesPct?: number;
    faltasJustificadasGenericas?: number;
    abstencoes?: number;
    relatorias?: number;
    projetosAprovados?: number;
    requerimentosFiscalizacao?: number;
    emendasRastreaveisPct?: number | null;
    dadosGabineteAbertos?: boolean;
    auxilioMoradia?: boolean;
    passaporteDiplomaticoFamiliares?: boolean;
    auxilioMudancaReeleicao?: boolean;
    aposentadoriaEspecial?: boolean;
  };
}

export interface UnifiedScoringResult {
  pillars: PillarScores;
  pillarStatuses: PillarStatuses;
  pillarEffectiveWeights: PillarEffectiveWeights;
  pillarBreakdowns: PillarBreakdowns;
  baseObjectiveScore: number;
  objectiveScore: number;
  canHighlight: boolean;
  ausenciasReiteradas: number;
  activeDays: number;
  proportionalMedian: number;
  glosaPct: number;
  emendasPixPct: number | null;
  emendasRastreaveisPct: number | null;
  excludedFromRanking: boolean;
  exclusionReason: ExclusionReason;
  isPartialData: boolean;
  partialReason?: string;
  partialPillars: PillarKey[];
  availablePillarsCount: number;
  pillarCoveragePct: number;
}

export const MIN_MANDATE_DAYS_COMPLETE = 90;

function formatBrlInline(v: number): string {
  return v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

function sumBreakdown(items: PillarBreakdownItem[]): number {
  const total = items.reduce((acc, item) => acc + item.impact, 0);
  return round2(total, 0, 10);
}

/**
 * Função pura ÚNICA (Single Source of Truth) que calcula os 5 pilares,
 * a Memória de Cálculo (`pillarBreakdowns`), a elegibilidade ao Ranking e a
 * Nota Objetiva final de qualquer parlamentar.
 *
 * A soma dos itens de cada `breakdown` (limitada a [0, 10]) corresponde
 * exatamente à nota exibida do pilar, sem descontos ocultos.
 */
export function computeUnifiedParliamentarianScores(
  input: UnifiedScoringInput
): UnifiedScoringResult {
  const missingSet = new Set<PillarKey>(input.missingMandatoryPillars ?? []);
  const periodYears = Math.max(1, Math.round(input.periodYears ?? 1));
  const isMultiYear = periodYears > 1;
  const maxPeriodDays = periodYears * 365;
  const maxPeriodMonths = periodYears * 12;
  const periodTag = input.periodLabel ?? (isMultiYear ? '2023–2026' : '2025');
  const activeDays = Math.max(
    0,
    Math.min(maxPeriodDays, Math.round(input.activeDays))
  );
  const effectiveMonths =
    input.activeMonths !== undefined
      ? Math.max(0, Math.min(maxPeriodMonths, input.activeMonths))
      : isMultiYear
        ? Math.min(maxPeriodMonths, activeDays / 30.4375)
        : Math.min(12, activeDays / 30.4375);
  const isPresident = isHousePresident(input.institutionalRole);
  const isLicensed =
    Boolean(input.situacao) &&
    input.situacao!.trim().toLowerCase() !== 'exercício' &&
    input.situacao!.trim().toLowerCase() !== 'exercicio';
  const shortMandate =
    activeDays < MIN_MANDATE_DAYS_COMPLETE ||
    (input.activeMonths !== undefined && effectiveMonths < 3);

  let excludedFromRanking = false;
  let exclusionReason: ExclusionReason = null;

  if (isPresident) {
    excludedFromRanking = true;
    exclusionReason = 'CARGO_INSTITUCIONAL';
  } else if (isLicensed) {
    excludedFromRanking = true;
    exclusionReason = 'LICENCIADO_EXECUTIVO';
  } else if (shortMandate) {
    excludedFromRanking = true;
    exclusionReason = 'PERIODO_INSUFICIENTE';
  }

  const partialReasons: string[] = [];
  if (exclusionReason === 'LICENCIADO_EXECUTIVO') {
    partialReasons.push(
      `Parlamentar licenciado (${input.situacao ?? 'Executivo'}) — fora do ranking comparativo`
    );
  } else if (shortMandate && !isPresident) {
    partialReasons.push(
      isMultiYear
        ? `Menos de 3 meses de exercício efetivo no período (${Math.round(effectiveMonths)} mês(es) ativo(s))`
        : `Menos de ${MIN_MANDATE_DAYS_COMPLETE} dias de exercício efetivo no período (${activeDays} dias ativos)`
    );
  }
  if (missingSet.size > 0) {
    partialReasons.push(
      `Pilar(es) obrigatório(s) indisponível(is) após retentativas: ${Array.from(missingSet).join(', ')}`
    );
  }

  const isPartialData =
    !isPresident && (shortMandate || isLicensed || missingSet.size > 0);
  const partialPillars: PillarKey[] = Array.from(missingSet);

  // Normalização temporal justa:
  // - Em modo anual (periodYears === 1): mantém activeFraction (90–330 dias) sobre 1 ano.
  // - Em modo multi-ano (periodYears > 1): annualiza métricas acumuladas por activeYears = meses/12
  //   (gastoAnual e medianaEstado já chegam anualizados em R$/ano).
  const activeYears = isMultiYear
    ? Math.max(effectiveMonths / 12, 0.25)
    : 1;
  const useProportional = isMultiYear
    ? !shortMandate && effectiveMonths < maxPeriodMonths * 0.85
    : !shortMandate && activeDays < 330;
  const activeFraction = isMultiYear
    ? 1
    : useProportional
      ? Math.min(1, Math.max(MIN_MANDATE_DAYS_COMPLETE, activeDays) / 365)
      : 1;
  const activeMonths = isMultiYear
    ? Math.max(3, effectiveMonths)
    : useProportional
      ? Math.min(12, Math.max(3, activeDays / 30.4375))
      : 12;
  const activeMonthsRounded = Math.round(effectiveMonths);
  const monthsNote = isMultiYear
    ? `em ${activeMonthsRounded} ${activeMonthsRounded === 1 ? 'mês ativo' : 'meses ativos'} (${periodTag})`
    : useProportional
      ? `proporcional a ${activeDays} dias`
      : '';

  const proportionalMedian = Math.max(
    1,
    Math.round(input.medianaEstado * activeFraction)
  );

  const spendingIsPartial =
    missingSet.has('eficienciaGastos') ||
    ((shortMandate || isLicensed) && input.gastoAnual <= 0);
  if (spendingIsPartial && !partialPillars.includes('eficienciaGastos')) {
    partialPillars.push('eficienciaGastos');
  }

  // --- 1. EFICIÊNCIA DE GASTOS (25%) ---
  const gastosBreakdown: PillarBreakdownItem[] = [];
  if (spendingIsPartial) {
    gastosBreakdown.push({
      label: 'Teto conservador (período parcial/sem despesa)',
      detail: `Aplicado teto conservador de 4,50 (${partialReasons[0] ?? 'dado parcial'}).`,
      impact: PARTIAL_DATA_CAPS.eficienciaGastos,
      status: 'missing',
    });
  } else {
    gastosBreakdown.push({
      label: 'Nota base de eficiência',
      detail: isMultiYear
        ? `Gasto médio anual de ${formatBrlInline(input.gastoAnual)}/ano (${activeMonthsRounded} meses ativos em ${periodTag}) comparado à mediana estadual anualizada de ${formatBrlInline(proportionalMedian)}/ano.`
        : `Gasto anual de ${formatBrlInline(input.gastoAnual)} comparado à mediana ${
            useProportional ? `proporcional (${activeDays} dias)` : 'estadual'
          } de ${formatBrlInline(proportionalMedian)}.`,
      impact: 10.0,
      status: 'neutral',
    });

    if (input.gastoAnual > proportionalMedian) {
      const excessRatio =
        (input.gastoAnual - proportionalMedian) / proportionalMedian;
      const excessPen = round2(
        excessRatio * 14 + Math.pow(excessRatio, 1.6) * 8,
        0,
        10
      );
      gastosBreakdown.push({
        label: 'Excedente acima da mediana estadual',
        detail: `${Math.round(excessRatio * 1000) / 10}% acima da mediana de referência (${formatBrlInline(input.gastoAnual - proportionalMedian)} excedentes).`,
        impact: -excessPen,
        status: 'penalty',
      });
    } else {
      gastosBreakdown.push({
        label: 'Gasto dentro ou abaixo da mediana estadual',
        detail: 'Sem penalidade de volume; gastos abaixo da mediana não recebem bônus extra para não favorecer milionários.',
        impact: 0,
        status: 'positive',
      });
    }

    if (input.percentualAltoRisco > 15) {
      const riskPen = round2(
        Math.min(4.2, (input.percentualAltoRisco - 15) * 0.065),
        0,
        4.2
      );
      gastosBreakdown.push({
        label: 'Concentração em rubricas de maior risco (>15%)',
        detail: `${input.percentualAltoRisco}% da cota concentrados em rubricas discricionárias de alto risco.`,
        impact: -riskPen,
        status: 'penalty',
      });
    } else {
      gastosBreakdown.push({
        label: 'Rubricas de maior risco sob controle (≤15%)',
        detail: `${input.percentualAltoRisco}% em rubricas de maior risco — sem desconto.`,
        impact: 0,
        status: 'positive',
      });
    }

    if (input.divulgacaoPct > 20) {
      const divPen = round2(
        Math.min(1.5, (input.divulgacaoPct - 20) * 0.045),
        0,
        1.5
      );
      gastosBreakdown.push({
        label: 'Desconto adicional em divulgação parlamentar (>20%)',
        detail: `${input.divulgacaoPct}% da cota gastos em divulgação da atividade parlamentar.`,
        impact: -divPen,
        status: 'penalty',
      });
    } else {
      gastosBreakdown.push({
        label: 'Divulgação parlamentar dentro do limite (≤20%)',
        detail: `${input.divulgacaoPct}% da cota em divulgação — sem desconto adicional.`,
        impact: 0,
        status: 'neutral',
      });
    }
  }
  const eficienciaGastos = sumBreakdown(gastosBreakdown);

  const isLeader = isFloorLeader(input.institutionalRole);
  const orientacoes = Math.max(0, input.orientacoesBancada2025 ?? 0);

  // --- 2. ATUAÇÃO (25%) & 3. PRODUÇÃO (25%) ---
  const atuacaoBreakdown: PillarBreakdownItem[] = [];
  const producaoBreakdown: PillarBreakdownItem[] = [];
  let ausenciasReiteradas = 0;

  if (input.curatedComplete && input.curatedPillars) {
    const cd = input.curatedDetails;
    const curatedAtu = round2(input.curatedPillars.atuacao ?? 4.5);
    atuacaoBreakdown.push({
      label: 'Avaliação auditada de atuação (plenário e comissões)',
      detail: cd
        ? `Presença de ${cd.presencaPlenarioPct ?? 0}% em plenário e ${cd.presencaComissoesPct ?? 0}% em comissões (${cd.faltasJustificadasGenericas ?? 0} faltas genéricas, ${cd.abstencoes ?? 0} abstenções).`
        : 'Presença efetiva auditada em plenário e comissões permanentes.',
      impact: curatedAtu,
      status: curatedAtu >= 6 ? 'positive' : 'neutral',
    });

    const curatedProd = round2(input.curatedPillars.producao ?? 4.5);
    producaoBreakdown.push({
      label: 'Avaliação auditada de produção e fiscalização',
      detail: cd
        ? `${cd.relatorias ?? 0} relatorias, ${cd.projetosAprovados ?? 0} projetos aprovados e ${cd.requerimentosFiscalizacao ?? 0} requerimentos de fiscalização.`
        : 'Relatorias, aprovações e fiscalização técnica auditadas.',
      impact: curatedProd,
      status: curatedProd >= 6 ? 'positive' : 'neutral',
    });
  } else if (input.casa === 'camara') {
    if (missingSet.has('atuacao')) {
      atuacaoBreakdown.push({
        label: 'Dados de atuação indisponíveis após retentativas',
        detail: 'Aplicado teto conservador (4,50).',
        impact: 4.5,
        status: 'missing',
      });
    } else {
      const rawEvents = Math.max(0, input.eventos2025 ?? 0);
      const rawVotes = Math.max(0, input.votacoes2025 ?? 0);
      const rawAbst = Math.max(0, input.abstencoes2025 ?? 0);
      const leaderCredit = isLeader
        ? Math.min(90 * activeYears, Math.round(orientacoes * 0.18))
        : 0;
      const effectiveEvents = Math.round(
        (rawEvents + leaderCredit) / (isMultiYear ? activeYears : activeFraction)
      );
      const effectiveVotes = Math.round(
        rawVotes / (isMultiYear ? activeYears : activeFraction)
      );
      const effectiveAbst = isMultiYear ? rawAbst / activeYears : rawAbst;
      ausenciasReiteradas = Math.max(
        0,
        Math.round((180 - effectiveEvents) / 15)
      );

      const baseAtu = 1.6;
      const eventsPoints = round2(Math.min(effectiveEvents, 340) * 0.019, 0, 6.46);
      const votesPoints = round2(Math.min(1.2, effectiveVotes * 0.003), 0, 1.2);
      const abstPen = round2(Math.min(1.2, effectiveAbst * 0.08), 0, 1.2);
      const absPen = round2(Math.min(2.2, ausenciasReiteradas * 0.25), 0, 2.2);

      atuacaoBreakdown.push({
        label: 'Base do pilar Atuação',
        detail: 'Piso inicial para parlamentar em exercício.',
        impact: baseAtu,
        status: 'neutral',
      });
      atuacaoBreakdown.push({
        label: `Presenças efetivas em eventos e sessões (${periodTag})`,
        detail: `${rawEvents} eventos registrados${
          leaderCredit > 0
            ? ` + ${leaderCredit} eq. de liderança (${orientacoes} orientações de bancada em plenário)`
            : ''
        }${
          isMultiYear
            ? ` · média de ${effectiveEvents}/ano ${monthsNote}`
            : useProportional
              ? ` — proporcional a ${activeDays} dias`
              : ''
        }.`,
        impact: eventsPoints,
        status: eventsPoints >= 3 ? 'positive' : 'neutral',
      });
      atuacaoBreakdown.push({
        label: `Participação em votações nominais (${periodTag})`,
        detail: isMultiYear
          ? `${rawVotes} votos nominais registrados em plenário (média de ${effectiveVotes}/ano).`
          : `${rawVotes} votos nominais registrados em plenário.`,
        impact: votesPoints,
        status: votesPoints > 0 ? 'positive' : 'neutral',
      });
      if (abstPen > 0) {
        atuacaoBreakdown.push({
          label: 'Desconto por abstenções em plenário',
          detail: isMultiYear
            ? `${rawAbst} abstenção(ões) em ${periodTag} (média de ${effectiveAbst.toFixed(1).replace('.', ',')}/ano).`
            : `${rawAbst} abstenção(ões) registrada(s) em ${periodTag}.`,
          impact: -abstPen,
          status: 'penalty',
        });
      }
      if (absPen > 0) {
        atuacaoBreakdown.push({
          label: 'Penalidade por baixa participação / ausências reiteradas',
          detail: `${ausenciasReiteradas} faixa(s) abaixo do piso anual de 180 eventos efetivos.`,
          impact: -absPen,
          status: 'penalty',
        });
      }
      if (shortMandate) {
        const preCap = sumBreakdown(atuacaoBreakdown);
        if (preCap > 4.8) {
          atuacaoBreakdown.push({
            label: 'Teto conservador (mandato < 90 dias)',
            detail: `Limitado a 4,80 por período ativo inferior a 90 dias (${activeDays} dias).`,
            impact: round2(4.8 - preCap, -10, 0),
            status: 'missing',
          });
        }
      }
    }

    if (missingSet.has('producao')) {
      producaoBreakdown.push({
        label: 'Dados de produção indisponíveis após retentativas',
        detail: 'Aplicado teto conservador (4,50).',
        impact: 4.5,
        status: 'missing',
      });
    } else {
      const rawProps = Math.max(0, input.proposicoes2025 ?? 0);
      const normProps = isMultiYear
        ? rawProps / activeYears
        : (rawProps / activeMonths) * 12;
      const baseProd = 2.0;
      const prodPoints = round2(Math.min(Math.sqrt(normProps) * 0.34, 7.6), 0, 7.6);

      producaoBreakdown.push({
        label: 'Base do pilar Produção',
        detail: 'Piso inicial para atividade legislativa.',
        impact: baseProd,
        status: 'neutral',
      });
      producaoBreakdown.push({
        label: `Proposições, autorias e fiscalização (${periodTag})`,
        detail: `${rawProps} proposições/autorias registradas em ${periodTag}${
          isMultiYear
            ? ` (média de ${normProps.toFixed(1).replace('.', ',')}/ano ${monthsNote})`
            : useProportional
              ? ` (${(rawProps / activeMonths).toFixed(1)}/mês em ${activeDays} dias ativos)`
              : ''
        }, com curva de retornos decrescentes.`,
        impact: prodPoints,
        status: prodPoints >= 3 ? 'positive' : 'neutral',
      });
      if (shortMandate) {
        const preCap = sumBreakdown(producaoBreakdown);
        if (preCap > 4.8) {
          producaoBreakdown.push({
            label: 'Teto conservador (mandato < 90 dias)',
            detail: `Limitado a 4,80 por período ativo inferior a 90 dias (${activeDays} dias).`,
            impact: round2(4.8 - preCap, -10, 0),
            status: 'missing',
          });
        }
      }
    }
  } else {
    // SENADO
    if (missingSet.has('atuacao')) {
      atuacaoBreakdown.push({
        label: 'Dados de atuação indisponíveis após retentativas',
        detail: 'Aplicado teto conservador (4,50).',
        impact: 4.5,
        status: 'missing',
      });
    } else {
      const rawVotes = Math.max(0, input.votacoes2025 ?? 0);
      const rawRel = Math.max(0, input.relatorias2025 ?? 0);
      const rawAbst = Math.max(0, input.abstencoes2025 ?? 0);
      const leaderRelEquiv = isLeader
        ? Math.min(12 * activeYears, Math.round(orientacoes * 0.04))
        : 0;
      const denom = isMultiYear ? activeYears : activeFraction;
      const effVotes = Math.round(rawVotes / denom);
      const effRel = (rawRel + leaderRelEquiv) / denom;
      const effAbst = isMultiYear ? rawAbst / activeYears : rawAbst;
      ausenciasReiteradas = Math.max(0, Math.round((95 - effVotes) / 8));

      const baseAtu = 1.6;
      const votesPts = round2(Math.min(effVotes, 110) * 0.022, 0, 2.42);
      const relPts = round2(Math.min(Math.sqrt(effRel) * 0.6, 3.6), 0, 3.6);
      const abstPen = round2(Math.min(1.5, effAbst * 0.35), 0, 1.5);
      const absPen = round2(Math.min(2.0, ausenciasReiteradas * 0.25), 0, 2.0);

      atuacaoBreakdown.push({
        label: 'Base do pilar Atuação',
        detail: 'Piso inicial para senador(a) em exercício.',
        impact: baseAtu,
        status: 'neutral',
      });
      atuacaoBreakdown.push({
        label: `Votações nominais em plenário (${periodTag})`,
        detail: isMultiYear
          ? `${rawVotes} votações nominais em ${periodTag} (média de ${effVotes}/ano ${monthsNote}).`
          : `${rawVotes} votações nominais registradas no Senado.`,
        impact: votesPts,
        status: votesPts >= 1.5 ? 'positive' : 'neutral',
      });
      atuacaoBreakdown.push({
        label: `Relatorias efetivas em comissões e plenário (${periodTag})`,
        detail: `${rawRel} relatorias conduzidas${
          isMultiYear ? ` (média de ${effRel.toFixed(1).replace('.', ',')}/ano)` : ''
        }${
          leaderRelEquiv > 0
            ? ` + crédito equivalente de liderança (${orientacoes} orientações)`
            : ''
        }.`,
        impact: relPts,
        status: relPts >= 1.5 ? 'positive' : 'neutral',
      });
      if (abstPen > 0) {
        atuacaoBreakdown.push({
          label: 'Desconto por abstenções',
          detail: `${rawAbst} abstenção(ões) em votações nominais.`,
          impact: -abstPen,
          status: 'penalty',
        });
      }
      if (absPen > 0) {
        atuacaoBreakdown.push({
          label: 'Penalidade por ausências reiteradas',
          detail: `${ausenciasReiteradas} faixa(s) abaixo do piso de 95 votações nominais.`,
          impact: -absPen,
          status: 'penalty',
        });
      }
      if (shortMandate) {
        const preCap = sumBreakdown(atuacaoBreakdown);
        if (preCap > 4.8) {
          atuacaoBreakdown.push({
            label: 'Teto conservador (mandato < 90 dias)',
            detail: `Limitado a 4,80 por período ativo inferior a 90 dias (${activeDays} dias).`,
            impact: round2(4.8 - preCap, -10, 0),
            status: 'missing',
          });
        }
      }
    }

    if (missingSet.has('producao')) {
      producaoBreakdown.push({
        label: 'Dados de produção indisponíveis após retentativas',
        detail: 'Aplicado teto conservador (4,50).',
        impact: 4.5,
        status: 'missing',
      });
    } else {
      const rawRel = Math.max(0, input.relatorias2025 ?? 0);
      const rawAut = Math.max(0, input.autorias2025 ?? 0);
      const normRel = isMultiYear
        ? rawRel / activeYears
        : (rawRel / activeMonths) * 12;
      const normAut = isMultiYear
        ? rawAut / activeYears
        : (rawAut / activeMonths) * 12;

      const baseProd = 1.6;
      const relPts = round2(Math.min(Math.sqrt(normRel) * 0.58, 3.6), 0, 3.6);
      const autPts = round2(Math.min(Math.sqrt(normAut) * 0.3, 3.8), 0, 3.8);

      producaoBreakdown.push({
        label: 'Base do pilar Produção',
        detail: 'Piso inicial para produção legislativa no Senado.',
        impact: baseProd,
        status: 'neutral',
      });
      producaoBreakdown.push({
        label: `Relatorias legislativas (${periodTag})`,
        detail: isMultiYear
          ? `${rawRel} relatorias registradas em ${periodTag} (média de ${normRel.toFixed(1).replace('.', ',')}/ano).`
          : `${rawRel} relatorias registradas em ${periodTag}.`,
        impact: relPts,
        status: relPts >= 1.5 ? 'positive' : 'neutral',
      });
      producaoBreakdown.push({
        label: `Autorias e proposições (${periodTag})`,
        detail: isMultiYear
          ? `${rawAut} matérias de autoria registradas em ${periodTag} (média de ${normAut.toFixed(1).replace('.', ',')}/ano).`
          : `${rawAut} matérias de autoria registradas em ${periodTag}.`,
        impact: autPts,
        status: autPts >= 1.5 ? 'positive' : 'neutral',
      });
      if (shortMandate) {
        const preCap = sumBreakdown(producaoBreakdown);
        if (preCap > 4.8) {
          producaoBreakdown.push({
            label: 'Teto conservador (mandato < 90 dias)',
            detail: `Limitado a 4,80 por período ativo inferior a 90 dias (${activeDays} dias).`,
            impact: round2(4.8 - preCap, -10, 0),
            status: 'missing',
          });
        }
      }
    }
  }

  const atuacao = sumBreakdown(atuacaoBreakdown);
  const producao = sumBreakdown(producaoBreakdown);

  // --- 4. TRANSPARÊNCIA E MANDATO (20%) — 100% APIs ABERTAS (UNIFICADO PARA TODOS OS 594) ---
  let transparenciaBreakdown: PillarBreakdownItem[] = [];
  let transparenciaStatus: PillarAvailability = 'available';
  let transparenciaScore: number | null = null;
  const glosaTotal = Math.max(0, input.glosaTotal ?? 0);
  const glosaQtd = Math.max(0, input.glosaQtd ?? 0);
  const spendBasisForGlosa = isMultiYear
    ? input.gastoAnual * activeYears
    : input.gastoAnual;
  const { glosaPct, penalty: glosaPenalty } = calculateGlosaPenalty(
    glosaTotal,
    spendBasisForGlosa
  );
  const emendasData =
    input.emendasCgu && input.emendasCgu.total > 0 ? input.emendasCgu : null;
  const emendasEval = emendasData
    ? calculateEmendasTransparencyImpact(emendasData.total, emendasData.pixPct)
    : null;
  let emendasPixPct: number | null = emendasData ? emendasData.pixPct : null;
  const emendasRastreaveisPct: number | null = emendasEval
    ? emendasEval.rastreaveisPct
    : null;

  {
    const trEvaluative: PillarBreakdownItem[] = [];
    const docPct = input.docComprovacaoPct;
    const topPct = input.topSupplierPct;
    const topName = input.topSupplierName;

    if (input.casa === 'camara' && input.camaraGlosasAvailable) {
      trEvaluative.push({
        label: `Glosas administrativas na CEAP ${periodTag} (% sobre o gasto)`,
        detail: `Total gasto: ${formatBrlInline(Math.round(spendBasisForGlosa))} | Valor glosado: ${formatBrlInline(glosaTotal)} (${glosaQtd} ocorrência(s) = ${glosaPct.toFixed(2).replace('.', ',')}% do total). ${
          glosaPenalty === 0
            ? 'Dentro da faixa de tolerância para micro-glosas (≤ 0,5% do gasto) — sem desconto.'
            : 'Penalidade proporcional ao percentual glosado acima de 0,5%.'
        }`,
        impact: glosaPenalty > 0 ? -glosaPenalty : 0.4,
        status: glosaPenalty > 0 ? 'penalty' : 'positive',
      });
    }

    if (docPct !== undefined) {
      const docFmt = docPct.toFixed(1).replace('.', ',');
      const docImpact =
        input.gastoAnual <= 0
          ? 0
          : docPct >= 95
            ? input.casa === 'senado'
              ? 0.8
              : 0.4
            : docPct >= 85
              ? 0.2
              : -round2(Math.min(1.5, ((85 - docPct) / 25) * 1.5), 0, 1.5);
      trEvaluative.push({
        label:
          input.casa === 'senado'
            ? `Qualidade documental na CEAPS ${periodTag} (CPF/CNPJ e comprovantes)`
            : `Qualidade documental na CEAP ${periodTag} (CNPJ e NF-e publicada)`,
        detail:
          input.gastoAnual <= 0
            ? 'Sem despesas registradas na cota no período — neutro.'
            : `${docFmt}% das despesas possuem identificação fiscal (CPF/CNPJ ou documento eletrônico) na API oficial.`,
        impact: docImpact,
        status:
          docImpact > 0 ? 'positive' : docImpact < 0 ? 'penalty' : 'neutral',
      });
    }

    if (topPct !== undefined) {
      const topFmt = topPct.toFixed(1).replace('.', ',');
      const supplierLabel = topName ? ` (${topName})` : '';
      let concImpact = 0;
      let concStatus: PillarBreakdownItem['status'] = 'neutral';
      if (input.gastoAnual > 0) {
        if (topPct <= 20) {
          concImpact = 0.7;
          concStatus = 'positive';
        } else if (topPct > 35) {
          concImpact = -round2(Math.min(2.5, (topPct - 35) * 0.08), 0, 2.5);
          concStatus = 'penalty';
        }
      }
      trEvaluative.push({
        label: 'Diversificação de fornecedores na cota (maior CNPJ)',
        detail:
          input.gastoAnual <= 0
            ? 'Sem despesas registradas na cota no período — neutro.'
            : `Maior fornecedor concentrou ${topFmt}% da cota anual${supplierLabel}. ${
                topPct <= 20
                  ? 'Boa diversificação (≤ 20% em um único fornecedor).'
                  : topPct > 35
                    ? 'Penalidade progressiva por concentração acima de 35% em fornecedor único.'
                    : 'Concentração dentro da faixa regular (20%–35%).'
              }`,
        impact: concImpact,
        status: concStatus,
      });
    }

    if (emendasData && emendasEval) {
      const pixFmt = emendasData.pixPct.toFixed(1).replace('.', ',');
      const rastFmt = emendasEval.rastreaveisPct.toFixed(1).replace('.', ',');
      const emendasTotalAvg = isMultiYear
        ? Math.round(emendasData.total / activeYears)
        : emendasData.total;
      trEvaluative.push({
        label: `Emendas Parlamentares ${periodTag} (Portal da Transparência / CGU)`,
        detail: `Total empenhado/pago: ${formatBrlInline(emendasData.total)}${
          isMultiYear ? ` (média ${formatBrlInline(emendasTotalAvg)}/ano)` : ''
        } | Transferência Especial (Emendas Pix): ${formatBrlInline(emendasData.pixValor)} (${pixFmt}%) · Finalidade definida/rastreáveis: ${rastFmt}%. ${
          emendasData.pixPct > 50
            ? 'Desconto gradual por concentração acima de 50% em Emendas Pix (menor rastreabilidade final).'
            : emendasData.pixPct < 50
              ? 'Bonificação por priorizar emendas com finalidade definida e beneficiário rastreável.'
              : 'Equilíbrio entre Emendas Pix e emendas com finalidade definida.'
        }`,
        impact: emendasEval.impact,
        status: emendasEval.status,
        sourceUrl: CGU_EMENDAS_SOURCE_URL,
        sourceLabel: 'Portal da Transparência / CGU',
      });
    } else {
      trEvaluative.push({
        label: `Emendas Parlamentares ${periodTag} (Portal da Transparência / CGU)`,
        detail: `Sem emendas individuais empenhadas em ${periodTag} na base pública da CGU — neutro.`,
        impact: 0,
        status: 'neutral',
        sourceUrl: CGU_EMENDAS_SOURCE_URL,
        sourceLabel: 'Portal da Transparência / CGU',
      });
    }

    if (input.casa === 'senado' && input.senadoEscritorioData?.checked) {
      const { quantidade, cidades } = input.senadoEscritorioData;
      trEvaluative.push({
        label: 'Escritórios de apoio parlamentar (API Administrativa do Senado)',
        detail:
          quantidade > 0
            ? `${quantidade} escritório(s) de apoio publicado(s) com transparência${cidades.length > 0 ? ` (${cidades.slice(0, 2).join(', ')})` : ''}.`
            : 'Sem escritório de apoio estadual registrado na API Administrativa do Senado.',
        impact: 0.4,
        status: 'positive',
        sourceUrl: SENADO_ESCRITORIOS_SOURCE_URL,
        sourceLabel: 'API Administrativa do Senado',
      });
    } else if (input.casa === 'camara' && input.camaraGabineteAberto) {
      trEvaluative.push({
        label: 'Abertura de dados de gabinete (Dados Abertos da Câmara)',
        detail:
          'Estrutura de gabinete e quadro público de pessoal publicados na base aberta da Câmara.',
        impact: 0.3,
        status: 'positive',
        sourceUrl: CAMARA_FUNCIONARIOS_SOURCE_URL,
        sourceLabel: 'Dados Abertos da Câmara',
      });
    }

    const hasRealTrData = trEvaluative.some((item) => item.status !== 'missing');
    if (hasRealTrData) {
      transparenciaBreakdown = [
        {
          label: 'Base: prestação de contas ativa na API oficial',
          detail: `Cadastro público e despesas publicados nos Dados Abertos ${
            input.casa === 'camara' ? 'da Câmara' : 'do Senado'
          }.`,
          impact: 5.0,
          status: 'neutral',
        },
        ...trEvaluative,
      ];
      transparenciaStatus = 'available';
      transparenciaScore = sumBreakdown(transparenciaBreakdown);
    } else {
      transparenciaBreakdown = trEvaluative;
      transparenciaStatus = 'unavailable';
      transparenciaScore = null;
      emendasPixPct = null;
    }
  }

  // --- 5. USO DE MORDOMIAS E EXCESSOS (5%) — APENAS EXCESSOS OBJETIVOS (UNIFICADO) ---
  let privilegiosBreakdown: PillarBreakdownItem[] = [];
  let privilegiosStatus: PillarAvailability = 'available';
  let privilegiosScore: number | null = null;

  {
    const privEvaluative: PillarBreakdownItem[] = [];

    // a) Fretamento de aeronaves e embarcações (jatinhos / táxi aéreo): penalidade severa (-4,00 a -6,00)
    const rawAeroVal = Math.max(0, input.aeronavesEmbarcacoesValor ?? 0);
    const aeroVal = isMultiYear ? rawAeroVal / activeYears : rawAeroVal;
    if (aeroVal > 0) {
      const aeroPen = round2(
        Math.min(6.0, 4.0 + (aeroVal / 60000) * 2.0),
        4.0,
        6.0
      );
      privEvaluative.push({
        label: 'Fretamento de aeronaves e embarcações (táxi aéreo)',
        detail: isMultiYear
          ? `${formatBrlInline(Math.round(rawAeroVal))} acumulados em ${periodTag} (média ${formatBrlInline(Math.round(aeroVal))}/ano) pagos pela cota parlamentar em fretamento aéreo/náutico. Penalidade severa proporcional ao uso/valor.`
          : `${formatBrlInline(aeroVal)} pagos pela cota parlamentar em fretamento aéreo/náutico. Penalidade severa proporcional ao uso/valor.`,
        impact: -aeroPen,
        status: 'penalty',
      });
    } else {
      privEvaluative.push({
        label: 'Fretamento de aeronaves e embarcações (táxi aéreo)',
        detail: `Nenhum gasto com fretamento de aeronaves ou embarcações registrado na cota em ${periodTag}.`,
        impact: 0,
        status: 'positive',
      });
    }

    // b) Locação de veículos de alto valor / concentração excessiva sobre a cota: até -2,50
    const rawLocVal = Math.max(0, input.locacaoVeiculosValor ?? 0);
    const locVal = isMultiYear ? rawLocVal / activeYears : rawLocVal;
    const locPct = input.gastoAnual > 0 ? (locVal / input.gastoAnual) * 100 : 0;
    const locRefCeiling = Math.max(1, Math.round(120000 * activeFraction));
    if (locPct > 25 || locVal > locRefCeiling) {
      const locPen = round2(
        Math.min(
          2.5,
          Math.max(
            (locPct - 25) * 0.12,
            ((locVal - locRefCeiling) / 60000) * 1.25
          )
        ),
        0.3,
        2.5
      );
      privEvaluative.push({
        label: 'Locação de veículos acima do teto de anomalia',
        detail: `${formatBrlInline(Math.round(locVal))}/ano (${locPct.toFixed(1).replace('.', ',')}% da cota anual${
          isMultiYear ? `; ${formatBrlInline(Math.round(rawLocVal))} em ${periodTag}` : ''
        }) — acima do limite de referência (25% da cota ou ${formatBrlInline(locRefCeiling)}/ano).`,
        impact: -locPen,
        status: 'penalty',
      });
    } else {
      privEvaluative.push({
        label: `Locação de veículos (Cota ${periodTag})`,
        detail:
          locVal > 0
            ? `${formatBrlInline(Math.round(locVal))}/ano (${locPct.toFixed(1).replace('.', ',')}% da cota) — dentro da faixa regular (≤ 25% e ≤ ${formatBrlInline(locRefCeiling)}/ano).`
            : `Nenhum gasto registrado com locação de veículos na cota em ${periodTag}.`,
        impact: 0,
        status: locVal === 0 ? 'positive' : 'neutral',
      });
    }

    // c) Aposentadoria especial parlamentar (Senado Federal — API Administrativa)
    if (input.casa === 'senado' && input.senadoAposentadoriaData?.checked) {
      const { aposentadoEspecial, tipo } = input.senadoAposentadoriaData;
      privEvaluative.push({
        label: 'Aposentadoria especial parlamentar (Senado Federal)',
        detail: aposentadoEspecial
          ? `Registro localizado na folha de aposentados/IPC do Senado (${tipo ?? 'IPC/PSSC'}).`
          : 'Sem registro na folha oficial de aposentados/IPC do Senado (adm.senado.gov.br).',
        impact: aposentadoEspecial ? -2.5 : 0,
        status: aposentadoEspecial ? 'penalty' : 'positive',
        sourceUrl: SENADO_APOSENTADOS_SOURCE_URL,
        sourceLabel: 'API Administrativa do Senado',
      });
    }

    const hasRealPrivData = privEvaluative.some(
      (item) => item.status !== 'missing'
    );
    if (hasRealPrivData) {
      privilegiosBreakdown = [
        {
          label: 'Nota base — ausência de excessos objetivos',
          detail:
            'Parte de 10,00 e desconta apenas excessos auditáveis em APIs abertas (fretamento aéreo/náutico, concentração anômala em locação de veículos e aposentadoria especial no Senado). Consultorias e viagens são avaliadas exclusivamente em Eficiência de Gastos.',
          impact: 10.0,
          status: 'neutral',
        },
        ...privEvaluative,
      ];
      privilegiosStatus = 'available';
      privilegiosScore = sumBreakdown(privilegiosBreakdown);
    } else {
      privilegiosBreakdown = privEvaluative;
      privilegiosStatus = 'unavailable';
      privilegiosScore = null;
    }
  }

  // Regra global de indisponibilidade para os demais pilares (Atuação, Produção, Gastos)
  const atuacaoUnavailable = missingSet.has('atuacao');
  const producaoUnavailable = missingSet.has('producao');
  const gastosUnavailable = missingSet.has('eficienciaGastos');

  if (shortMandate && !isPresident) {
    if (!partialPillars.includes('atuacao')) partialPillars.push('atuacao');
    if (!partialPillars.includes('producao')) partialPillars.push('producao');
  }

  const pillarStatuses: PillarStatuses = {
    atuacao: atuacaoUnavailable ? 'unavailable' : 'available',
    producao: producaoUnavailable ? 'unavailable' : 'available',
    eficienciaGastos: gastosUnavailable ? 'unavailable' : 'available',
    transparencia: transparenciaStatus,
    privilegios: privilegiosStatus,
  };

  const pillars: PillarScores = {
    atuacao: atuacaoUnavailable ? null : atuacao,
    producao: producaoUnavailable ? null : producao,
    eficienciaGastos: gastosUnavailable ? null : eficienciaGastos,
    transparencia: transparenciaScore,
    privilegios: privilegiosScore,
  };

  const pillarBreakdowns: PillarBreakdowns = {
    atuacao: atuacaoBreakdown,
    producao: producaoBreakdown,
    eficienciaGastos: gastosBreakdown,
    transparencia: transparenciaBreakdown,
    privilegios: privilegiosBreakdown,
  };

  const availablePillarsCount = ALL_PILLAR_KEYS.filter(
    (k) => pillarStatuses[k] === 'available' && pillars[k] !== null
  ).length;
  const pillarCoveragePct = Math.round(
    (availablePillarsCount / ALL_PILLAR_KEYS.length) * 100
  );

  // Regra híbrida (B + A) para pilares indisponíveis (Seção 3.2):
  // - < 4/5 pilares (< 80%): exclui do ranking comparativo principal
  // - 4/5 pilares (80%): mantém redistribuição proporcional e marca explicitamente como Parcial
  let finalIsPartialData = isPartialData;
  if (!excludedFromRanking && availablePillarsCount < 4) {
    excludedFromRanking = true;
    exclusionReason = 'COBERTURA_INSUFICIENTE';
    finalIsPartialData = true;
    partialReasons.push(
      `Cobertura de dados insuficiente (${availablePillarsCount}/5 pilares · ${pillarCoveragePct}%)`
    );
  } else if (!excludedFromRanking && availablePillarsCount === 4) {
    finalIsPartialData = true;
    partialReasons.push(
      `Nota parcial (${availablePillarsCount}/5 pilares · ${pillarCoveragePct}% de cobertura — peso redistribuído)`
    );
  }

  const pillarEffectiveWeights = computeEffectivePillarWeights(
    pillars,
    pillarStatuses
  );
  const baseObjectiveScore = calculateBaseObjectiveScore(
    pillars,
    pillarStatuses
  );
  const objectiveScore = calculateObjectiveScore(
    pillars,
    input.integrityFactor,
    pillarStatuses
  );

  return {
    pillars,
    pillarStatuses,
    pillarEffectiveWeights,
    pillarBreakdowns,
    baseObjectiveScore,
    objectiveScore,
    canHighlight: !excludedFromRanking && input.integrityFactor === 1.0,
    ausenciasReiteradas,
    activeDays,
    proportionalMedian,
    glosaPct,
    emendasPixPct,
    emendasRastreaveisPct,
    excludedFromRanking,
    exclusionReason,
    isPartialData: finalIsPartialData,
    partialReason:
      partialReasons.length > 0 ? partialReasons.join('; ') : undefined,
    partialPillars,
    availablePillarsCount,
    pillarCoveragePct,
  };
}

export function formatUpdatedAtPtBr(isoString?: string): string {
  if (!isoString) return 'data indisponível';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'data indisponível';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

export interface DistributionStats {
  count: number;
  media: number;
  mediana: number;
  p25: number;
  p75: number;
  acimaDe8Count: number;
  acimaDe8Pct: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function calculateDistributionStats(scores: number[]): DistributionStats {
  const valid = scores
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  const count = valid.length;
  if (count === 0) {
    return {
      count: 0,
      media: 0,
      mediana: 0,
      p25: 0,
      p75: 0,
      acimaDe8Count: 0,
      acimaDe8Pct: 0,
    };
  }

  const sum = valid.reduce((acc, v) => acc + v, 0);
  const acimaDe8Count = valid.filter((v) => v >= 8).length;

  return {
    count,
    media: Math.round((sum / count) * 100) / 100,
    mediana: Math.round(percentile(valid, 0.5) * 100) / 100,
    p25: Math.round(percentile(valid, 0.25) * 100) / 100,
    p75: Math.round(percentile(valid, 0.75) * 100) / 100,
    acimaDe8Count,
    acimaDe8Pct: Math.round((acimaDe8Count / count) * 1000) / 10,
  };
}

export interface IdeologicalMatchBreakdown {
  totalPct: number;
  axisMatchPct: number;
  votesMatchPct: number | null;
  evaluableBills: number;
  eligibleBillsCount: number;
  totalVotesCast: number;
  abstencoesCount: number;
  obstrucoesCount: number;
  ausenciasCount: number;
  voteWeight: number;
  coverageLevel: 'alta' | 'media' | 'baixa' | 'sem-votos';
}

export function countEligibleKeyBillsForHouse(
  keyBills: KeyBill[] | undefined,
  casa?: HouseType
): number {
  if (!keyBills || keyBills.length === 0) return 0;
  if (!casa) return keyBills.length;
  const hasHouseMetadata = keyBills.some(
    (b) => Boolean(b.camaraVotacaoId) || b.senadoVotacaoCodigo !== undefined
  );
  if (!hasHouseMetadata) return keyBills.length;
  if (casa === 'camara') {
    return keyBills.filter((b) => Boolean(b.camaraVotacaoId)).length;
  }
  return keyBills.filter((b) => b.senadoVotacaoCodigo !== undefined).length;
}

/**
 * Calibra o vetor ideológico individual de 8 eixos (-3 a +3) combinando a
 * linha de base da bancada partidária com os votos nominais reais do parlamentar
 * nos Projetos-Chave de cada eixo (45% base partidária + 55% sinal dos votos reais).
 * Garante que parlamentares do mesmo partido se diferenciem por critério objetivo
 * quando votam de forma distinta em plenário.
 */
export function computeIndividualIdeologyFromVotes(
  partyBaseline: IdeologyProfile,
  votes: ParliamentarianVote[],
  keyBills: KeyBill[]
): IdeologyProfile {
  const billById = new Map(keyBills.map((b) => [b.id, b]));
  const signalsByAxis: Partial<Record<IdeologyAxis, number[]>> = {};

  for (const v of votes) {
    if (v.voto !== 'SIM' && v.voto !== 'NAO') continue;
    const bill = billById.get(v.billId);
    if (!bill) continue;
    const signal = (v.voto === 'SIM' ? bill.direcaoSim : -bill.direcaoSim) * 2.5;
    const arr = signalsByAxis[bill.eixo] ?? [];
    arr.push(signal);
    signalsByAxis[bill.eixo] = arr;
  }

  const result: IdeologyProfile = { ...partyBaseline };
  for (const axis of IDEOLOGY_AXES) {
    const signals = signalsByAxis[axis];
    if (!signals || signals.length === 0) continue;
    const avgSignal =
      signals.reduce((sum, s) => sum + s, 0) / signals.length;
    const blended = clamp(
      0.45 * partyBaseline[axis] + 0.55 * avgSignal,
      AXIS_MIN,
      AXIS_MAX
    );
    result[axis] = Math.round(blended * 10) / 10;
  }

  return result;
}

/**
 * Calcula a decomposição completa do Match Ideológico (0% a 100%):
 * - Afinidade nos 8 eixos (-3 a +3) por distância L1 normalizada.
 * - Votos nominais nos Projetos-Chave (SIM/NÃO/ABSTENÇÃO) comparados à
 *   preferência do leitor no eixo correspondente.
 * Quando há votos avaliáveis, combina os dois componentes com peso progressivo
 * até 50% votos nos Projetos-Chave + 50% afinidade nos 8 eixos (≥ 4 projetos).
 * Totalmente independente da Nota Objetiva.
 */
export function calculateIdeologicalMatchBreakdown(
  user: IdeologyProfile,
  parliamentarian: IdeologyProfile,
  votes?: ParliamentarianVote[],
  keyBills?: KeyBill[],
  userBillPositions?: UserBillPositions,
  casa?: HouseType
): IdeologicalMatchBreakdown {
  const dist = IDEOLOGY_AXES.reduce(
    (sum, axis) => sum + Math.abs(user[axis] - parliamentarian[axis]),
    0
  );
  const axisMatchRaw = clamp(
    (1 - dist / MAX_TOTAL_IDEOLOGY_DISTANCE) * 100,
    0,
    100
  );
  const axisMatchPct = Math.round(axisMatchRaw);
  const eligibleBillsCount = countEligibleKeyBillsForHouse(keyBills, casa);

  if (!votes || votes.length === 0 || !keyBills || keyBills.length === 0) {
    return {
      totalPct: axisMatchPct,
      axisMatchPct,
      votesMatchPct: null,
      evaluableBills: 0,
      eligibleBillsCount,
      totalVotesCast: 0,
      abstencoesCount: 0,
      obstrucoesCount: 0,
      ausenciasCount: 0,
      voteWeight: 0,
      coverageLevel: 'sem-votos',
    };
  }

  const eligibleBills =
    casa &&
    keyBills.some(
      (b) => Boolean(b.camaraVotacaoId) || b.senadoVotacaoCodigo !== undefined
    )
      ? keyBills.filter((b) =>
          casa === 'camara'
            ? Boolean(b.camaraVotacaoId)
            : b.senadoVotacaoCodigo !== undefined
        )
      : keyBills;

  const billById = new Map(eligibleBills.map((b) => [b.id, b]));
  let evaluableBills = 0;
  let alignedScore = 0;
  let totalVotesCast = 0;
  let abstencoesCount = 0;
  let obstrucoesCount = 0;
  let ausenciasCount = 0;

  for (const v of votes) {
    const bill = billById.get(v.billId);
    if (!bill) continue;
    if (v.voto === 'AUSENTE') {
      ausenciasCount += 1;
      continue;
    }
    if (v.voto === 'ABSTENCAO') {
      abstencoesCount += 1;
      continue;
    }
    if (v.voto === 'OBSTRUCAO') {
      obstrucoesCount += 1;
      continue;
    }

    // Apenas SIM e NÃO são votos posicionados efetivamente
    totalVotesCast += 1;
    const expected = getUserExpectedVote(user, bill, userBillPositions);
    if (expected === 'NEUTRO') continue;

    evaluableBills += 1;
    if (v.voto === expected) {
      alignedScore += 1;
    }
  }

  const coverageRatio =
    eligibleBillsCount > 0 ? totalVotesCast / eligibleBillsCount : 0;
  const coverageLevel: IdeologicalMatchBreakdown['coverageLevel'] =
    totalVotesCast === 0
      ? 'sem-votos'
      : coverageRatio >= 0.65
        ? 'alta'
        : coverageRatio >= 0.35
          ? 'media'
          : 'baixa';

  if (evaluableBills === 0 || eligibleBillsCount === 0) {
    return {
      totalPct: axisMatchPct,
      axisMatchPct,
      votesMatchPct: null,
      evaluableBills: 0,
      eligibleBillsCount,
      totalVotesCast,
      abstencoesCount,
      obstrucoesCount,
      ausenciasCount,
      voteWeight: 0,
      coverageLevel,
    };
  }

  const votesMatchRaw = (alignedScore / evaluableBills) * 100;
  const voteWeight = clamp(0.5 * (evaluableBills / eligibleBillsCount), 0, 0.5);
  const totalPct = Math.round(
    clamp((1 - voteWeight) * axisMatchRaw + voteWeight * votesMatchRaw, 0, 100)
  );

  return {
    totalPct,
    axisMatchPct,
    votesMatchPct: Math.round(votesMatchRaw),
    evaluableBills,
    eligibleBillsCount,
    totalVotesCast,
    abstencoesCount,
    obstrucoesCount,
    ausenciasCount,
    voteWeight,
    coverageLevel,
  };
}

/**
 * Match Ideológico (0% a 100%) híbrido: combina afinidade nos 8 eixos (-3 a +3)
 * com os votos nominais reais nos Projetos-Chave (peso proporcional w = 0,50 × votos/elegíveis, teto 50%).
 * Posições explícitas do leitor nos projetos-chave têm precedência sobre a inferência por eixo.
 * Totalmente independente da Nota Objetiva.
 */
export function calculateIdeologicalMatch(
  user: IdeologyProfile,
  parliamentarian: IdeologyProfile,
  votes?: ParliamentarianVote[],
  keyBills?: KeyBill[],
  userBillPositions?: UserBillPositions,
  casa?: HouseType
): number {
  return calculateIdeologicalMatchBreakdown(
    user,
    parliamentarian,
    votes,
    keyBills,
    userBillPositions,
    casa
  ).totalPct;
}

export function calculateAxisMatch(userVal: number, parlVal: number): number {
  return Math.round(clamp((1 - Math.abs(userVal - parlVal) / (AXIS_MAX - AXIS_MIN)) * 100, 0, 100));
}

function profilesEqual(a: IdeologyProfile, b: IdeologyProfile): boolean {
  return IDEOLOGY_AXES.every((axis) => a[axis] === b[axis]);
}

export function detectPreset(profile: IdeologyProfile): IdeologyPresetKey {
  // Primeiro checa os 5 presets simples (exceto se quisermos priorizar o nome exato do avançado para centro)
  for (const adv of ADVANCED_IDEOLOGY_PROFILES) {
    if (profilesEqual(profile, adv.profile)) {
      return adv.key;
    }
  }
  for (const simple of SIMPLE_IDEOLOGY_PRESETS) {
    if (profilesEqual(profile, simple.profile)) {
      return simple.key;
    }
  }
  return 'personalizado';
}

export function detectSimplePreset(
  profile: IdeologyProfile
): SimpleIdeologyPresetKey | null {
  for (const simple of SIMPLE_IDEOLOGY_PRESETS) {
    if (profilesEqual(profile, simple.profile)) {
      return simple.key;
    }
  }
  return null;
}

export function getPresetLabel(preset: IdeologyPresetKey): string {
  const adv = ADVANCED_IDEOLOGY_PROFILES.find((item) => item.key === preset);
  if (adv) return adv.label;
  const simple = SIMPLE_IDEOLOGY_PRESETS.find((item) => item.key === preset);
  if (simple) return simple.label;
  return 'Personalizado';
}

export function getUserExpectedVote(
  user: IdeologyProfile,
  bill: KeyBill,
  userBillPositions?: UserBillPositions
): 'SIM' | 'NAO' | 'NEUTRO' {
  const explicit = userBillPositions?.[bill.id];
  if (explicit === 'SIM' || explicit === 'NAO') return explicit;
  const axisVal = user[bill.eixo];
  if (axisVal === 0) return 'NEUTRO';
  return Math.sign(axisVal) === bill.direcaoSim ? 'SIM' : 'NAO';
}

export function evaluateVoteAlignment(
  user: IdeologyProfile,
  bill: KeyBill,
  voto: VotePosition,
  userBillPositions?: UserBillPositions
): 'alinhado' | 'divergente' | 'neutro' {
  const expected = getUserExpectedVote(user, bill, userBillPositions);
  if (
    expected === 'NEUTRO' ||
    voto === 'ABSTENCAO' ||
    voto === 'OBSTRUCAO' ||
    voto === 'AUSENTE'
  ) {
    return 'neutro';
  }
  return voto === expected ? 'alinhado' : 'divergente';
}

export function formatScore(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatScorePrecise(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

export function formatAxisValue(value: number): string {
  if (value > 0) return `+${value}`;
  return `${value}`;
}

export function describeAxisPosition(axis: IdeologyAxis, value: number): string {
  const meta = AXIS_METADATA[axis];
  if (value <= -3) return `${meta.leftLabel} (extremo)`;
  if (value === -2) return `${meta.leftLabel} (forte)`;
  if (value === -1) return `${meta.leftLabel} (moderado)`;
  if (value === 0) return 'Centro / Equilíbrio';
  if (value === 1) return `${meta.rightLabel} (moderado)`;
  if (value === 2) return `${meta.rightLabel} (forte)`;
  return `${meta.rightLabel} (extremo)`;
}

export function getVoteLabel(vote: VotePosition | 'NEUTRO'): string {
  switch (vote) {
    case 'SIM':
      return 'Sim';
    case 'NAO':
      return 'Não';
    case 'ABSTENCAO':
      return 'Abstenção';
    case 'OBSTRUCAO':
      return 'Obstrução';
    case 'AUSENTE':
      return 'Ausente';
    case 'NEUTRO':
      return 'Indiferente';
  }
}

export function getHouseLabel(house: 'camara' | 'senado'): string {
  return house === 'camara' ? 'Câmara' : 'Senado';
}

export type AwardTier = 'diamante' | 'ouro' | 'prata' | 'bronze';

/**
 * Selos de premiação para parlamentares elegíveis e sem condenação enquadrada:
 * - Selo Diamante: nota >= 8,50
 * - Selo Ouro: nota de 8,00 até 8,49
 * - Selo Prata: nota de 7,50 até 7,99
 * - Selo Bronze: nota de 7,00 até 7,49
 */
export function getAwardTier(
  score: number,
  excludedFromRanking = false,
  integrityFactor = 1.0
): AwardTier | null {
  if (excludedFromRanking || integrityFactor < 1.0) {
    return null;
  }
  const rounded = round2(score);
  if (rounded >= 8.5) return 'diamante';
  if (rounded >= 8.0) return 'ouro';
  if (rounded >= 7.5) return 'prata';
  if (rounded >= 7.0) return 'bronze';
  return null;
}

export interface CatalogSummary {
  totalRegistered: number;
  activeInLegislature: number;
  activeCamara: number;
  activeSenado: number;
  eligibleForRanking: number;
  excludedActive: number;
  incomingNextLeg: number;
  fullCoverageCount: number;
  partialCoverageCount: number;
  insufficientCoverageCount: number;
}

/**
 * Resume e padroniza os totais do catálogo para que Home, Ranking, Perfil
 * e Comparador diferenciem sempre cadastrados, em exercício, elegíveis,
 * novos eleitos e cobertura dos dados.
 */
export function computeCatalogSummary(
  items: Parliamentarian[]
): CatalogSummary {
  let incomingNextLeg = 0;
  let activeCamara = 0;
  let activeSenado = 0;
  let eligibleForRanking = 0;
  let excludedActive = 0;
  let fullCoverageCount = 0;
  let partialCoverageCount = 0;
  let insufficientCoverageCount = 0;

  for (const p of items) {
    const isIncoming = p.id.startsWith('tse2026-');
    if (isIncoming) {
      incomingNextLeg++;
      continue;
    }

    if (p.casa === 'camara') activeCamara++;
    else activeSenado++;

    if (p.exclusionReason === 'COBERTURA_INSUFICIENTE') {
      insufficientCoverageCount++;
    }

    if (p.excludedFromRanking) {
      excludedActive++;
    } else {
      eligibleForRanking++;
      const avail = p.availablePillarsCount ?? 5;
      if (avail >= 5) fullCoverageCount++;
      else partialCoverageCount++;
    }
  }

  return {
    totalRegistered: items.length,
    activeInLegislature: activeCamara + activeSenado,
    activeCamara,
    activeSenado,
    eligibleForRanking,
    excludedActive,
    incomingNextLeg,
    fullCoverageCount,
    partialCoverageCount,
    insufficientCoverageCount,
  };
}

export interface AnnualNormalizationBenchmarks {
  /** Multiplicador intra-ano para eventos (Câmara) */
  eventScale?: number;
  /** Multiplicador intra-ano para votações nominais */
  voteScale?: number;
  /** Multiplicador intra-ano para proposições (Câmara) */
  prodScale?: number;
  /** Multiplicador intra-ano para relatorias (Senado) */
  relScale?: number;
  /** Multiplicador intra-ano para autorias (Senado) */
  autScale?: number;
}

export interface AnnualScoringInput
  extends Omit<UnifiedScoringInput, 'periodYears' | 'periodLabel'> {
  year: number;
  benchmarks?: AnnualNormalizationBenchmarks;
  leaveReason?: string;
}

function clampAnnualScale(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return 1;
  return Math.max(0.55, Math.min(2.5, value));
}

/**
 * Calcula a Nota Anual compacta (`YearlyScoreRecord`) de um parlamentar em um
 * único ano civil (2023, 2024, 2025 ou 2026) usando exatamente a fórmula v2.0
 * (0,25A + 0,25P + 0,25E + 0,20T + 0,05M, sem multiplicador judicial).
 *
 * Aplica normalização intra-ano por Casa (`benchmarks`) para evitar que anos
 * eleitorais ou em fechamento penalizem artificialmente todos os parlamentares.
 */
export function computeAnnualParliamentarianScore(
  input: AnnualScoringInput
): import('@/types/parliament').YearlyScoreRecord {
  const { year, benchmarks, leaveReason, ...rest } = input;
  const isClosingYear = year === 2026;
  const daysInYear = year % 4 === 0 ? 366 : 365;
  const activeMonths = Math.max(0, Math.min(12, rest.activeMonths ?? 0));
  const activeDaysInYear =
    rest.activeDays !== undefined && rest.activeDays >= 0
      ? Math.min(daysInYear, Math.round(rest.activeDays))
      : Math.round(activeMonths * 30.4375);

  const isPresident = isHousePresident(rest.institutionalRole);
  const shortMandate = activeDaysInYear < MIN_MANDATE_DAYS_COMPLETE;
  const isPartialYear = !shortMandate && activeDaysInYear < 300;

  // Nota: computeUnifiedParliamentarianScores já aplica normalização proporcional
  // (pro-rata) sobre eventos, votações, proposições, relatorias, autorias
  // (via activeDays / 30.4375 -> * 12) e sobre a mediana estadual de gastos
  // (via activeDays / 365) quando 90 <= activeDays < 330.
  // Aqui aplicamos apenas os fatores de escala intra-ano por Casa (benchmarks).
  const eventScale = clampAnnualScale(benchmarks?.eventScale);
  const voteScale = clampAnnualScale(benchmarks?.voteScale);
  const prodScale = clampAnnualScale(benchmarks?.prodScale);
  const relScale = clampAnnualScale(benchmarks?.relScale);
  const autScale = clampAnnualScale(benchmarks?.autScale);

  const effectiveMonthsForScoring = shortMandate
    ? activeMonths
    : Math.max(3, Math.round((activeDaysInYear / daysInYear) * 12));

  const scaledInput: UnifiedScoringInput = {
    ...rest,
    periodYears: 1,
    periodLabel: String(year),
    activeDays: activeDaysInYear,
    activeMonths: effectiveMonthsForScoring,
    orientacoesBancada2025: rest.orientacoesBancada2025,
    eventos2025:
      rest.eventos2025 !== undefined
        ? Math.round(rest.eventos2025 * eventScale)
        : undefined,
    votacoes2025:
      rest.votacoes2025 !== undefined
        ? Math.round(rest.votacoes2025 * voteScale)
        : undefined,
    abstencoes2025: rest.abstencoes2025,
    proposicoes2025:
      rest.proposicoes2025 !== undefined
        ? Math.round(rest.proposicoes2025 * prodScale)
        : undefined,
    relatorias2025:
      rest.relatorias2025 !== undefined
        ? Math.round(rest.relatorias2025 * relScale)
        : undefined,
    autorias2025:
      rest.autorias2025 !== undefined
        ? Math.round(rest.autorias2025 * autScale)
        : undefined,
  };

  const result = computeUnifiedParliamentarianScores(scaledInput);
  const coverageCount = result.availablePillarsCount;

  let eligible = true;
  let reason: string | undefined;

  if (isPresident) {
    eligible = false;
    reason = 'Cargo institucional (Presidência da Casa)';
  } else if (shortMandate) {
    eligible = false;
    reason = leaveReason
      ? `Afastamento / Licença (${leaveReason} — menos de 90 dias de exercício no ano)`
      : 'Afastamento / Licença (menos de 90 dias de exercício no ano)';
  } else if (coverageCount < 4) {
    eligible = false;
    reason = 'Cobertura insuficiente (< 4/5 pilares)';
  }

  return {
    year,
    eligible,
    score: eligible ? result.objectiveScore : null,
    pillars: {
      atuacao: result.pillars.atuacao,
      producao: result.pillars.producao,
      gastos: result.pillars.eficienciaGastos,
      transparencia: result.pillars.transparencia,
      mordomias: result.pillars.privilegios,
    },
    coverageCount,
    isPartial: eligible && coverageCount === 4,
    isClosingYear,
    activeDaysInYear,
    ...(leaveReason ? { leaveReason } : {}),
    ...(eligible && isPartialYear ? { isPartialYear: true } : {}),
    ...(reason ? { reason } : {}),
  };
}
