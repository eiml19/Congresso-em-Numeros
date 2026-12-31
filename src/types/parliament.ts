export type HouseType = 'camara' | 'senado';

/**
 * Multiplicadores de integridade:
 * - 1.0: Ficha limpa
 * - 0.75: Condenação em 2.ª instância / órgão colegiado
 * - 0.5: Condenação definitiva (trânsito em julgado)
 */
export type IntegrityFactor = 1.0 | 0.75 | 0.5;

export type InstitutionalRole =
  | 'PRESIDENTE_CAMARA'
  | 'PRESIDENTE_SENADO'
  | 'LIDER_GOVERNO'
  | 'LIDER_OPOSICAO'
  | 'LIDER_MAIORIA'
  | 'LIDER_MINORIA'
  | null;

export type ExclusionReason =
  | 'CARGO_INSTITUCIONAL'
  | 'LICENCIADO_EXECUTIVO'
  | 'PERIODO_INSUFICIENTE'
  | 'COBERTURA_INSUFICIENTE'
  | 'MANDATO_ENCERRADO'
  | null;

export type MandateTransitionStatus =
  | 'REELEITO'
  | 'ELEITO_SENADOR'
  | 'ELEITO_DEPUTADO'
  | 'NOVO_MANDATO'
  | 'MANDATO_EM_CURSO'
  | 'NAO_CONTINUA'
  | null;

export type GenderType = 'M' | 'F';

export type PoliticalSpectrum =
  | 'esquerda-radical'
  | 'esquerda'
  | 'centro-esquerda'
  | 'centro'
  | 'centro-direita'
  | 'direita'
  | 'direita-radical';

/**
 * 8 eixos ideológicos (-3 a +3, passo 1).
 */
export type IdeologyAxis =
  | 'economia'
  | 'tributacao'
  | 'trabalho'
  | 'costumes'
  | 'liberdades'
  | 'meioAmbiente'
  | 'seguranca'
  | 'soberania';

export type IdeologyProfile = Record<IdeologyAxis, number>;

export type SimpleIdeologyPresetKey =
  | 'esquerda-radical'
  | 'esquerda'
  | 'centro'
  | 'direita'
  | 'direita-radical';

export type AdvancedIdeologyPresetKey =
  | 'esquerda-radical-socialista'
  | 'esquerda-ambientalista'
  | 'esquerda-trabalhista'
  | 'social-democracia'
  | 'centro-progressista'
  | 'centro-pragmatico'
  | 'centro-liberal'
  | 'centro-direita-moderado'
  | 'direita-liberal'
  | 'libertarianismo'
  | 'direita-conservadora'
  | 'direita-populista';

export type IdeologyPresetKey =
  | SimpleIdeologyPresetKey
  | AdvancedIdeologyPresetKey
  | 'personalizado';

export type PillarKey =
  | 'atuacao'
  | 'producao'
  | 'eficienciaGastos'
  | 'transparencia'
  | 'privilegios';

export type PillarAvailability = 'available' | 'unavailable';

/** Each active pillar score ranges from 0 to 10; unavailable pillars are null. */
export type PillarScores = Record<PillarKey, number | null>;

export type PillarStatuses = Record<PillarKey, PillarAvailability>;

export type PillarEffectiveWeights = Record<PillarKey, number>;

export interface SpendingCategory {
  categoria: string;
  valor: number;
  altoRisco?: boolean;
}

export type PillarBreakdownStatus = 'positive' | 'neutral' | 'penalty' | 'missing';

export interface PillarBreakdownItem {
  label: string;
  detail: string;
  impact: number;
  status: PillarBreakdownStatus;
  sourceUrl?: string;
  sourceLabel?: string;
}

export type PillarBreakdowns = Record<PillarKey, PillarBreakdownItem[]>;

export interface AdministrativeCompliance {
  glosasValor: number;
  glosasQtd: number;
  glosasPct?: number;
  glosasDisponivel: boolean;
  docComprovacaoPct?: number;
  topSupplierPct?: number;
  topSupplierName?: string;
  pendenciasTcu: boolean;
  tcuMonitorado: boolean;
  emendasTotal?: number;
  emendasPixValor?: number;
  emendasPixPct?: number;
  emendasFonte?: string;
  emendasConformidadeResumo: string;
  dadoParcial: boolean;
}

export interface PillarDetails {
  atuacao: {
    presencaPlenarioPct: number;
    presencaComissoesPct: number;
    faltasJustificadasGenericas: number;
    ausenciasReiteradas?: number;
    abstencoes: number;
    dadoParcial?: boolean;
    resumo: string;
  };
  producao: {
    relatorias: number;
    projetosAprovados: number;
    requerimentosFiscalizacao: number;
    dadoParcial?: boolean;
    resumo: string;
    camaraBreakdown?: {
      projetosLegislativos: number;
      requerimentos: number;
      outrosTipos: number;
      autoriaPrincipal: number;
      coautoria: number;
      transformadasEmNorma: number;
      aprovadas: number;
      arquivadasOuRejeitadas: number;
      relatoriasOficiais: number;
    };
  };
  eficienciaGastos: {
    gastoAnual: number;
    gastoTotalMandato?: number;
    mesesAtivos?: number;
    anosReferencia?: number[];
    medianaEstado: number;
    tetoEstado: number;
    percentualAltoRisco: number;
    divulgacaoPct?: number;
    dadoParcial?: boolean;
    categorias: SpendingCategory[];
    resumo: string;
  };
  transparencia: {
    prestacaoContasEmDia: boolean;
    emendasRastreaveisPct: number | null;
    dadosGabineteAbertos: boolean;
    conformidadeAdministrativa: AdministrativeCompliance;
    dadoParcial?: boolean;
    resumo: string;
  };
  privilegios: {
    auxilioMoradia: boolean;
    auxilioMoradiaValor?: number;
    segurancaPrivadaValor?: number;
    imovelFuncional?: boolean;
    moradiaAuditada?: boolean;
    passaporteDiplomaticoFamiliares: boolean;
    auxilioMudancaReeleicao: boolean;
    aposentadoriaEspecial: boolean;
    dadoParcial?: boolean;
    resumo: string;
  };
}

export interface OfficialParliamentarianDetails {
  nomeCivil?: string;
  escolaridade?: string;
  naturalidade?: string;
  dataNascimento?: string;
  gabinete?: {
    sala?: string;
    predio?: string;
    andar?: string;
    telefone?: string;
    email?: string;
  };
  redesSociais?: string[];
  comissoesAtivas?: { nome: string; cargo: string }[];
  totalFrentes?: number;
  totalEventos2025?: number;
  totalDiscursos2025?: number;
  proposicoesRecentes?: {
    siglaTipo: string;
    numero: string;
    ano: number;
    ementa: string;
  }[];
  votacoesReaisRecentes?: {
    data: string;
    materia: string;
    apelido?: string;
    ementa?: string;
    descricao: string;
    voto: string;
    resultado?: string;
    materiaUrl?: string;
  }[];
  ideologyNote?: string;
}

export type ParliamentarianDataSource =
  | 'official-live'
  | 'curated-enriched'
  | 'illustrative';

export type VotePosition =
  | 'SIM'
  | 'NAO'
  | 'ABSTENCAO'
  | 'OBSTRUCAO'
  | 'AUSENTE';

export type FormalOrientationValue = 'SIM' | 'NAO' | 'OBSTRUCAO' | 'LIBERADO';

export interface FormalAlignmentMetric {
  alignmentPct: number | null;
  totalEvaluatedVotes: number;
  alignedVotes: number;
  divergentVotes: number;
  abstencoes: number;
  obstrucoes: number;
  ausencias: number;
  lowCoverage: boolean;
}

export interface ParliamentarianVoteAlignment {
  partyAlignment: FormalAlignmentMetric | null;
  govAlignment: FormalAlignmentMetric | null;
  yearsIncluded: number[];
  source: string;
  availableInHouse: boolean;
}

export interface KeyBillFormalOrientation {
  camaraVotacaoId?: string;
  govOrientation: FormalOrientationValue | null;
  partyOrientations: Record<string, FormalOrientationValue>;
  senadoAvailable: boolean;
}

export type GovAlignmentBand =
  | 'todos'
  | 'alto'
  | 'medio'
  | 'baixo'
  | 'indisponivel';

export type UserBillPosition = 'SIM' | 'NAO';
export type UserBillPositions = Record<string, UserBillPosition>;

export interface KeyBill {
  id: string;
  codigo: string;
  titulo: string;
  eixo: IdeologyAxis;
  data: string;
  resumo: string;
  /** Justificativa objetiva de inclusão da matéria no painel de Projetos-Chave. */
  selectionRationale?: string;
  direcaoSim: -1 | 1;
  camaraVotacaoId?: string;
  senadoVotacaoCodigo?: number;
}

export interface OngoingProceeding {
  title: string;
  courtOrBody: string;
  caseNumber: string;
  status: string;
  sourceUrl: string;
  verifiedAt: string;
}

export interface YearlyMandatePoint {
  year: number;
  gasto: number;
  mesesAtivos: number;
  emExercicio: boolean;
  presencaPct: number | null;
  participacoes: number;
  activeDaysInYear?: number;
  leaveReason?: string;
  isPartialYear?: boolean;
}

export interface YearlyScorePillars {
  atuacao: number | null;
  producao: number | null;
  gastos: number | null;
  transparencia: number | null;
  mordomias: number | null;
}

export interface YearlyScoreRecord {
  year: number;
  eligible: boolean;
  score: number | null;
  pillars: YearlyScorePillars;
  coverageCount: number;
  isPartial: boolean;
  isClosingYear: boolean;
  activeDaysInYear?: number;
  leaveReason?: string;
  isPartialYear?: boolean;
  reason?: string;
}

export interface ParliamentarianVote {
  billId: string;
  voto: VotePosition;
}

export interface ParliamentarianRaw {
  id: string;
  officialId?: number;
  nome: string;
  casa: HouseType;
  cargo: string;
  partido: string;
  uf: string;
  sexo?: GenderType;
  dataNascimento?: string;
  idade?: number;
  votosEleicao?: number;
  votosEstimados?: boolean;
  mandatos: number;
  comissaoPrincipal: string;
  biografiaCurta: string;
  avatarUrl?: string;
  email?: string;
  dataSource: ParliamentarianDataSource;
  lastSyncedAt?: string;
  isIllustrative?: boolean;
  integrityFactor: IntegrityFactor;
  integritySummary: string;
  integrityTribunal?: string;
  integrityProcess?: string;
  integritySource?: string;
  ongoingProceedings?: OngoingProceeding[];
  pillars: PillarScores;
  pillarStatuses?: PillarStatuses;
  pillarEffectiveWeights?: PillarEffectiveWeights;
  pillarBreakdowns?: PillarBreakdowns;
  pillarDetails: PillarDetails;
  institutionalRole?: InstitutionalRole;
  excludedFromRanking?: boolean;
  exclusionReason?: ExclusionReason;
  situacao?: string;
  activeDays?: number;
  activeMonths?: number;
  legislatura?: number;
  mandateStatus2027?: MandateTransitionStatus;
  isHistorical?: boolean;
  orientacoesBancada2025?: number;
  isPartialData?: boolean;
  partialReason?: string;
  mandateDaysInPeriod?: number;
  partialPillars?: PillarKey[];
  availablePillarsCount?: number;
  pillarCoveragePct?: number;
  officialDetails?: OfficialParliamentarianDetails;
  yearlyHistory?: YearlyMandatePoint[];
  yearlyScores?: YearlyScoreRecord[];
  ideology: IdeologyProfile;
  votes: ParliamentarianVote[];
  voteAlignment?: ParliamentarianVoteAlignment;
}

export interface Parliamentarian extends ParliamentarianRaw {
  baseObjectiveScore: number;
  objectiveScore: number;
  canHighlight: boolean;
}

export interface CongressCatalogMeta {
  camaraCount: number;
  senadoCount: number;
  curatedCount: number;
  penalizedCount: number;
  ceapsLoaded: boolean;
  yearlyHouseAverages?: {
    camara: Record<number, number>;
    senado: Record<number, number>;
  };
  liveConnected: boolean;
  syncedAt: string;
  spendingYear: number;
  yearsIncluded?: number[];
  periodLabel?: string;
  legislaturaAtual?: number;
  availableLegislatures?: (57 | 58)[];
  archivedCount?: number;
  keyBillOrientations?: Record<string, KeyBillFormalOrientation>;
  orientationsCoverage?: {
    camaraRollCallsWithOrientation: number;
    camaraRollCallsWithoutOrientation: number;
    camaraDeputiesWithPartyAlignment: number;
    camaraDeputiesWithGovAlignment: number;
    senadoAvailable: boolean;
  };
}

export type SortOption =
  | 'objective-desc'
  | 'objective-asc'
  | 'match-desc'
  | 'match-asc'
  | 'party-alignment-desc'
  | 'gov-alignment-desc'
  | 'gov-alignment-asc'
  | 'atuacao-desc'
  | 'producao-desc'
  | 'gastos-desc'
  | 'transparencia-desc'
  | 'mordomias-desc'
  | 'age-desc'
  | 'age-asc'
  | 'votes-desc'
  | 'name-asc';

export type IntegrityFilterOption = 'todos' | 'ficha-limpa' | 'condenacoes';

export interface ParliamentFilterParams {
  casa?: HouseType | 'todas';
  uf?: string;
  partido?: string;
  search?: string;
  sexo?: GenderType | 'todos';
  espectro?: PoliticalSpectrum | 'todos';
  integridade?: IntegrityFilterOption;
  minPillar?: PillarKey | 'todos';
  minPillarScore?: number;
  govAlignmentBand?: GovAlignmentBand;
  showExcluded?: boolean;
}
