import {
  METHODOLOGY_UPDATED_AT,
  METHODOLOGY_VERSION,
} from '@/data/methodologyChangelog';
import { getAwardTier } from '@/lib/scoring';
import type { IntegrityFactor, Parliamentarian } from '@/types/parliament';

export interface ExportFieldDoc {
  campo: string;
  tipo: string;
  descricao: string;
}

export const EXPORT_FIELD_DICTIONARY: ReadonlyArray<ExportFieldDoc> = [
  { campo: 'nome', tipo: 'texto', descricao: 'Nome parlamentar oficial exibido na Câmara ou no Senado.' },
  { campo: 'casa', tipo: 'texto', descricao: 'Casa legislativa (Câmara dos Deputados ou Senado Federal).' },
  { campo: 'partido', tipo: 'texto', descricao: 'Sigla partidária atualizada conforme as APIs oficiais.' },
  { campo: 'uf', tipo: 'texto', descricao: 'Unidade da Federação representada pelo parlamentar.' },
  { campo: 'nota_objetiva', tipo: 'número (0–10)', descricao: 'Nota técnica de desempenho calculada pelos 5 pilares (sem multiplicador judicial).' },
  { campo: 'selo', tipo: 'texto', descricao: 'Selo Diamante (≥ 8,50), Ouro (8,00–8,49), Prata (7,50–7,99) ou Bronze (7,00–7,49); bloqueado se houver condenação colegiada ou definitiva.' },
  { campo: 'integridade', tipo: 'texto', descricao: 'Situação de integridade pública em fonte oficial (Sem condenação enquadrada, 2.ª instância ou Trânsito em julgado).' },
  { campo: 'presenca', tipo: 'número (0–10)', descricao: 'Pilar Atuação em Plenário e Comissões (peso base 25%).' },
  { campo: 'producao', tipo: 'número (0–10)', descricao: 'Pilar Produção e Fiscalização Técnica (peso base 25%).' },
  { campo: 'gastos', tipo: 'número (0–10)', descricao: 'Pilar Eficiência de Gastos frente à mediana estadual (peso base 25%).' },
  { campo: 'transparencia', tipo: 'número (0–10)', descricao: 'Pilar Transparência e Mandato (peso base 20%).' },
  { campo: 'mordomias', tipo: 'número (0–10)', descricao: 'Pilar Uso de Mordomias e Excessos (peso base 5%).' },
  { campo: 'legislatura', tipo: 'inteiro', descricao: 'Número da legislatura de referência (ex.: 57 para 2023–2026).' },
  { campo: 'fidelidade_partido_pct', tipo: 'número (0–100) | vazio', descricao: 'Percentual de aderência do voto nominal à orientação formal da própria bancada/partido ou federação (excluindo Liberado e sem orientação; indisponível no Senado).' },
  { campo: 'fidelidade_partido_votacoes', tipo: 'inteiro', descricao: 'Quantidade de votações avaliáveis com orientação formal da bancada utilizadas no cálculo.' },
  { campo: 'alinhamento_governo_pct', tipo: 'número (0–100) | vazio', descricao: 'Percentual de aderência do voto nominal à orientação formal do Governo (excluindo Liberado e sem orientação; indisponível no Senado).' },
  { campo: 'alinhamento_governo_votacoes', tipo: 'inteiro', descricao: 'Quantidade de votações avaliáveis com orientação formal do Governo utilizadas no cálculo.' },
  { campo: 'cobertura_pilares', tipo: 'inteiro (0–5)', descricao: 'Quantidade de pilares com dados oficiais disponíveis (JSON).' },
  { campo: 'excluido_do_ranking', tipo: 'booleano', descricao: 'Indica se o parlamentar está fora do ranking comparativo principal (JSON).' },
  { campo: 'motivo_exclusao', tipo: 'texto | null', descricao: 'Justificativa objetiva da exclusão (cargo institucional, licença, período ou cobertura insuficiente).' },
];

export const OFFICIAL_EXPORT_SOURCES = [
  'https://dadosabertos.camara.leg.br',
  'https://legis.senado.leg.br/dadosabertos',
  'https://adm.senado.gov.br/adm-dadosabertos',
  'https://portaldatransparencia.gov.br',
  'https://dadosabertos.tse.jus.br',
] as const;

function formatAwardTier(
  tier: 'diamante' | 'ouro' | 'prata' | 'bronze' | null
): string {
  if (tier === 'diamante') return 'Selo Diamante';
  if (tier === 'ouro') return 'Selo Ouro';
  if (tier === 'prata') return 'Selo Prata';
  if (tier === 'bronze') return 'Selo Bronze';
  return 'Sem selo';
}

const CSV_HEADERS = [
  'nome',
  'casa',
  'partido',
  'uf',
  'nota_objetiva',
  'selo',
  'integridade',
  'presenca',
  'producao',
  'gastos',
  'transparencia',
  'mordomias',
  'legislatura',
  'fidelidade_partido_pct',
  'fidelidade_partido_votacoes',
  'alinhamento_governo_pct',
  'alinhamento_governo_votacoes',
] as const;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatIntegrityText(factor: IntegrityFactor): string {
  if (factor === 0.5) return 'Trânsito em julgado';
  if (factor === 0.75) return '2.ª instância';
  return 'Sem condenação enquadrada';
}

function formatNumberOrEmpty(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '';
  return val.toFixed(2);
}

function formatPctOrEmpty(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '';
  return val.toFixed(1);
}

export function buildParliamentariansCsv(
  items: Parliamentarian[],
  options?: { ignoreConvictions?: boolean }
): string {
  const ignoreConvictions = Boolean(options?.ignoreConvictions);
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const p of items) {
    const score = p.excludedFromRanking
      ? null
      : ignoreConvictions
        ? p.baseObjectiveScore
        : p.objectiveScore;
    const tier = getAwardTier(
      p.objectiveScore,
      Boolean(p.excludedFromRanking),
      p.integrityFactor
    );
    const selo = formatAwardTier(tier);

    const row = [
      p.nome,
      p.casa === 'camara' ? 'Câmara dos Deputados' : 'Senado Federal',
      p.partido,
      p.uf,
      formatNumberOrEmpty(score),
      selo,
      formatIntegrityText(p.integrityFactor),
      formatNumberOrEmpty(p.pillars.atuacao),
      formatNumberOrEmpty(p.pillars.producao),
      formatNumberOrEmpty(p.pillars.eficienciaGastos),
      formatNumberOrEmpty(p.pillars.transparencia),
      formatNumberOrEmpty(p.pillars.privilegios),
      String(p.legislatura ?? 57),
      formatPctOrEmpty(p.voteAlignment?.partyAlignment?.alignmentPct),
      p.voteAlignment?.partyAlignment
        ? String(p.voteAlignment.partyAlignment.totalEvaluatedVotes)
        : '',
      formatPctOrEmpty(p.voteAlignment?.govAlignment?.alignmentPct),
      p.voteAlignment?.govAlignment
        ? String(p.voteAlignment.govAlignment.totalEvaluatedVotes)
        : '',
    ];

    lines.push(row.map(escapeCsvCell).join(','));
  }

  // UTF-8 BOM para abertura correta com acentos no Microsoft Excel
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildParliamentariansExportJson(
  items: Parliamentarian[],
  options?: {
    ignoreConvictions?: boolean;
    updatedAt?: string | null;
    periodLabel?: string;
  }
): string {
  const ignoreConvictions = Boolean(options?.ignoreConvictions);
  const records = items.map((p) => {
    const tier = getAwardTier(
      p.objectiveScore,
      Boolean(p.excludedFromRanking),
      p.integrityFactor
    );
    const availableCount = p.availablePillarsCount ?? 5;
    return {
      id: p.id,
      nome: p.nome,
      casa: p.casa,
      partido: p.partido,
      uf: p.uf,
      nota_objetiva: p.excludedFromRanking
        ? null
        : ignoreConvictions
          ? p.baseObjectiveScore
          : p.objectiveScore,
      selo: tier ? formatAwardTier(tier) : null,
      integridade: formatIntegrityText(p.integrityFactor),
      fator_integridade: p.integrityFactor,
      presenca: p.pillars.atuacao,
      producao: p.pillars.producao,
      gastos: p.pillars.eficienciaGastos,
      transparencia: p.pillars.transparencia,
      mordomias: p.pillars.privilegios,
      cobertura_pilares: availableCount,
      cobertura_pct: p.pillarCoveragePct ?? Math.round((availableCount / 5) * 100),
      legislatura: p.legislatura ?? 57,
      fidelidade_partido_pct:
        p.voteAlignment?.partyAlignment?.alignmentPct ?? null,
      fidelidade_partido_votacoes:
        p.voteAlignment?.partyAlignment?.totalEvaluatedVotes ?? null,
      alinhamento_governo_pct:
        p.voteAlignment?.govAlignment?.alignmentPct ?? null,
      alinhamento_governo_votacoes:
        p.voteAlignment?.govAlignment?.totalEvaluatedVotes ?? null,
      excluido_do_ranking: Boolean(p.excludedFromRanking),
      motivo_exclusao: p.exclusionReason ?? null,
    };
  });

  return JSON.stringify(
    {
      fonte: 'Congresso em Números (dados abertos da Câmara, Senado e CGU)',
      versao_metodologia: METHODOLOGY_VERSION,
      metodologia_atualizada_em: METHODOLOGY_UPDATED_AT,
      periodo: options?.periodLabel ?? 'Mandato 2023–2026 (57.ª Legislatura)',
      atualizado_em: options?.updatedAt ?? null,
      fontes_oficiais: OFFICIAL_EXPORT_SOURCES,
      dicionario_campos: EXPORT_FIELD_DICTIONARY,
      total_registros: records.length,
      registros: records,
    },
    null,
    2
  );
}

function triggerBrowserDownload(
  content: string,
  mimeType: string,
  filename: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadParliamentariansCsv(
  items: Parliamentarian[],
  filename = 'congresso-em-numeros.csv',
  options?: { ignoreConvictions?: boolean }
) {
  const csv = buildParliamentariansCsv(items, options);
  triggerBrowserDownload(csv, 'text/csv;charset=utf-8;', filename);
}

export function downloadParliamentariansJson(
  items: Parliamentarian[],
  filename = 'congresso-em-numeros.json',
  options?: {
    ignoreConvictions?: boolean;
    updatedAt?: string | null;
    periodLabel?: string;
  }
) {
  const json = buildParliamentariansExportJson(items, options);
  triggerBrowserDownload(json, 'application/json;charset=utf-8;', filename);
}
